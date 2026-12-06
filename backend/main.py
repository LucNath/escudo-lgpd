"""NER service for local use and HTTPS hosting; document contents are never logged."""
import os
import json
from contextlib import asynccontextmanager
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware

ROOT = Path(__file__).resolve().parents[1]
MAX_BYTES = 2 * 1024 * 1024
MAX_CHARS = 150_000
MAX_UNITS = 50_000
APP_VERSION = "0.8.0"
MODEL = "pt_core_news_sm"
MODEL_LOCK = Lock()


def deployment_hosts():
    """Trust only configured hosts and domains supplied by the hosting platform."""
    hosts = {"localhost", "127.0.0.1", "testserver"}
    values = os.getenv("ESCUDO_ALLOWED_HOSTS", "").split(",")
    values += [os.getenv(key, "") for key in (
        "VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL",
        "RENDER_EXTERNAL_HOSTNAME",
    )]
    for value in values:
        value = value.strip().lower()
        if not value:
            continue
        parsed = urlsplit(value if "://" in value else f"https://{value}")
        if parsed.hostname and not parsed.username and not parsed.password:
            hosts.add(parsed.hostname)
    return sorted(hosts)


def same_origin(origin, host):
    """Allow HTTPS on the same host behind a TLS proxy, without trusting forwarded headers."""
    try:
        parsed = urlsplit(origin)
        local = host.split(":", 1)[0].lower() in {"localhost", "127.0.0.1", "testserver"}
        return (parsed.scheme in ({"http", "https"} if local else {"https"})
                and parsed.netloc.lower() == host.lower()
                and not parsed.username and not parsed.password
                and not parsed.path and not parsed.query and not parsed.fragment)
    except ValueError:
        return False


@asynccontextmanager
async def lifespan(app):
    app.state.nlp = None
    try:
        import spacy
        app.state.nlp = spacy.load(MODEL, disable=["parser", "lemmatizer", "attribute_ruler", "morphologizer"])
        app.state.nlp.max_length = MAX_CHARS + 1
    except (ImportError, OSError):
        pass
    yield
    app.state.nlp = None


app = FastAPI(title="Escudo LGPD — Análise de entidades", lifespan=lifespan, docs_url=None, redoc_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=deployment_hosts())


@app.middleware("http")
async def security_headers(request: Request, call_next):
    # No cross-origin access. TLS may terminate at the hosting platform before ASGI.
    origin = request.headers.get("origin")
    if request.url.path.startswith("/api/") and origin and not same_origin(origin, request.headers.get("host", "")):
        return JSONResponse({"detail": "Origem não autorizada."}, status_code=403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
    return response


@app.get("/api/health")
async def health():
    nlp = app.state.nlp
    return {"version": APP_VERSION, "batch_entities": True, "ner_available": nlp is not None, "model": MODEL if nlp else None,
            "model_version": nlp.meta.get("version") if nlp else None,
            "max_chars": MAX_CHARS, "max_bytes": MAX_BYTES, "max_units": MAX_UNITS}


def entities_batch(texts, nlp):
    # Each CSV cell is a distinct document. Context must never cross cell boundaries.
    tasks = []
    base = 0
    for text in texts:
        if text.strip():
            tasks.append((text, base))
        base += len(text.encode("utf-16-le")) // 2 + 1
    result = []
    with MODEL_LOCK, nlp.memory_zone():
        for doc, base in nlp.pipe(tasks, as_tuples=True, batch_size=32):
            offsets = [0]
            for char in doc.text:
                offsets.append(offsets[-1] + (2 if ord(char) > 0xFFFF else 1))
            result.extend({"start": base + offsets[e.start_char], "end": base + offsets[e.end_char],
                           "type": "PESSOA" if e.label_ == "PER" else "LOCALIDADE", "source": "spacy",
                           "validation": "contextual"}
                          for e in doc.ents if e.label_ in {"PER", "LOC"})
    return result


async def limited_body(request):
    try:
        if int(request.headers.get("content-length", "0")) > MAX_BYTES:
            raise HTTPException(413, "Requisição acima do limite de 2 MiB.")
    except ValueError:
        raise HTTPException(400, "Tamanho inválido.")
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_BYTES:
            raise HTTPException(413, "Requisição acima do limite de 2 MiB.")
        data.extend(chunk)
    return data


async def process_texts(texts):
    if sum(len(t) for t in texts) > MAX_CHARS:
        raise HTTPException(413, "Limite de 150 mil caracteres por análise híbrida.")
    try:
        result = await run_in_threadpool(entities_batch, texts, app.state.nlp)
    except Exception:
        raise HTTPException(500, "Não foi possível concluir a análise de entidades.")
    return {"entities": result, "model": MODEL, "model_version": app.state.nlp.meta.get("version")}


@app.post("/api/entities")
async def recognize(request: Request):
    if app.state.nlp is None:
        raise HTTPException(503, "Modelo de português indisponível no servidor.")
    if request.headers.get("content-type", "").split(";")[0] != "text/plain":
        raise HTTPException(415, "Envie texto UTF-8 com Content-Type text/plain.")
    data = await limited_body(request)
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(400, "O texto deve estar em UTF-8.")
    return await process_texts([text])


@app.post("/api/entities/batch")
async def recognize_batch(request: Request):
    if app.state.nlp is None:
        raise HTTPException(503, "Modelo de português indisponível no servidor.")
    if request.headers.get("content-type", "").split(";")[0] != "application/json":
        raise HTTPException(415, "Envie um objeto JSON com a lista texts.")
    data = await limited_body(request)
    try:
        payload = json.loads(data.decode("utf-8"))
    except (ValueError, UnicodeError, RecursionError):
        raise HTTPException(400, "JSON inválido. Nenhum conteúdo foi processado.")
    texts = payload.get("texts") if isinstance(payload, dict) else None
    if not isinstance(texts, list) or any(not isinstance(t, str) for t in texts):
        raise HTTPException(400, "O campo texts deve ser uma lista de textos.")
    if len(texts) > MAX_UNITS:
        raise HTTPException(413, "Limite de 50 mil células por análise.")
    # Reject unpaired surrogates without leaking the original input in error responses.
    try:
        for text in texts:
            text.encode("utf-16-le")
    except UnicodeError:
        raise HTTPException(400, "O conteúdo contém caracteres inválidos.")
    return await process_texts(texts)


app.mount("/", StaticFiles(directory=ROOT / "dist", html=True), name="frontend")
