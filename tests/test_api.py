from fastapi.testclient import TestClient
from backend.main import app, MAX_BYTES, MAX_CHARS, deployment_hosts, same_origin


def test_real_model_and_utf16_offsets():
    with TestClient(app) as client:
        health = client.get('/api/health').json()
        assert health['model_version'], 'Instale pt_core_news_sm antes de validar o modo híbrido.'
        text = '😀 Maria Oliveira trabalha em Lisboa.'
        response = client.post('/api/entities', content=text.encode(), headers={'content-type': 'text/plain'})
        assert response.status_code == 200
        found = response.json()['entities']
        assert any(e['type'] == 'PESSOA' for e in found)
        utf16 = text.encode('utf-16-le')
        names = [utf16[e['start'] * 2:e['end'] * 2].decode('utf-16-le') for e in found if e['type'] == 'PESSOA']
        assert 'Maria Oliveira' in names
        assert 'Maria Oliveira' not in response.text
        assert response.headers['cache-control'] == 'no-store'


def test_cross_origin_rejected():
    with TestClient(app) as client:
        assert client.post('/api/entities', content=b'texto', headers={'origin': 'https://outro.example', 'content-type': 'text/plain'}).status_code == 403
        assert client.get('/api/health', headers={'host': 'evil.example'}).status_code == 400


def test_content_and_size_validation():
    with TestClient(app) as client:
        assert client.post('/api/entities', json={'text': 'texto'}).status_code == 415
        assert client.post('/api/entities', content=b'\xff', headers={'content-type': 'text/plain'}).status_code == 400
        assert client.post('/api/entities', content=b'x' * (MAX_BYTES + 1), headers={'content-type': 'text/plain'}).status_code == 413
        assert client.post('/api/entities', content=b'x' * (MAX_CHARS + 1), headers={'content-type': 'text/plain'}).status_code == 413


def test_model_missing_is_explicit():
    with TestClient(app) as client:
        app.state.nlp = None
        response = client.post('/api/entities', content=b'texto', headers={'content-type': 'text/plain'})
        assert response.status_code == 503


def test_static_page_and_engine():
    with TestClient(app) as client:
        assert 'Escudo LGPD' in client.get('/').text
        assert client.get('/core.js').status_code == 200
        assert client.get('/../backend/main.py').status_code == 404


def test_hosted_domains_are_explicit(monkeypatch):
    monkeypatch.setenv('ESCUDO_ALLOWED_HOSTS', 'escudo.example.org, https://demo.example.org')
    monkeypatch.setenv('VERCEL_URL', 'escudo-release.vercel.app')
    monkeypatch.setenv('VERCEL_PROJECT_PRODUCTION_URL', 'escudo.vercel.app')
    allowed = deployment_hosts()
    assert 'escudo.example.org' in allowed
    assert 'escudo-release.vercel.app' in allowed
    assert 'escudo.vercel.app' in allowed
    assert 'evil.example.org' not in allowed
    assert '*' not in allowed


def test_https_origin_behind_tls_proxy():
    assert same_origin('https://escudo.example.org', 'escudo.example.org')
    assert not same_origin('http://escudo.example.org', 'escudo.example.org')
    assert not same_origin('https://other.example.org', 'escudo.example.org')
    assert not same_origin('https://escudo.example.org.evil.org', 'escudo.example.org')
    with TestClient(app) as client:
        response = client.post('/api/entities', content=b'Maria Oliveira', headers={
            'content-type': 'text/plain', 'origin': 'https://testserver',
        })
        assert response.status_code == 200


def test_csv_cells_are_independent_real_model():
    texts = ['nome', 'Maria Oliveira', 'Pedro Santos', '']
    with TestClient(app) as client:
        response = client.post('/api/entities/batch', json={'texts': texts})
        assert response.status_code == 200
        spans = response.json()['entities']
        combined = '\n'.join(texts).encode('utf-16-le')
        values = [combined[e['start'] * 2:e['end'] * 2].decode('utf-16-le') for e in spans if e['type'] == 'PESSOA']
        assert 'Maria Oliveira' in values
        assert 'Pedro Santos' in values
        assert all('\n' not in value for value in values)
        assert 'Maria Oliveira' not in response.text
        assert client.get('/api/health').json()['version'] == '0.7.0'


def test_batch_input_is_validated_without_echoing_values():
    with TestClient(app) as client:
        assert client.post('/api/entities/batch', content=b'[]', headers={'content-type': 'text/plain'}).status_code == 415
        for payload in [{'texts': ['texto', 123]}, {'texts': 'texto'}, []]:
            response = client.post('/api/entities/batch', json=payload)
            assert response.status_code == 400
            assert '123' not in response.text
        assert client.post('/api/entities/batch', json={'texts': [''] * 50001}).status_code == 413
        assert client.post('/api/entities/batch', json={'texts': ['x' * (MAX_CHARS + 1)]}).status_code == 413
        assert client.post('/api/entities/batch', content=b'{', headers={'content-type': 'application/json'}).status_code == 400
