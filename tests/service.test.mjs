import test from 'node:test';
import assert from 'node:assert/strict';
import { createNerClient } from '../dist/service.js';

test('cliente envia CSV como lista JSON para a rota de lote', async () => {
  const ner = createNerClient({ fetchImpl: async (url, options) => {
    assert.equal(url, '/api/entities/batch');
    assert.deepEqual(JSON.parse(options.body), { texts: ['nome', 'Ana'] });
    return Response.json({ entities: [] });
  } });
  assert.deepEqual(await ner('nome\nAna\n', { texts: ['nome', 'Ana'] }), []);
});

test('erro HTML da hospedagem vira uma mensagem útil, sem expor o corpo', async () => {
  const ner = createNerClient({ fetchImpl: async () => new Response('<html>internal trace</html>', { status: 503, headers: { 'content-type': 'text/html' } }) });
  await assert.rejects(ner('texto'), (e) => e.message.includes('indisponível') && !e.message.includes('internal trace'));
});

test('resposta incompleta não é aceita como análise sem detecções', async () => {
  const ner = createNerClient({ fetchImpl: async () => Response.json({}) });
  await assert.rejects(ner('texto'), /incompleta/);
});

test('cancelamento do usuário aborta a requisição em andamento', async () => {
  const controller = new AbortController();
  const ner = createNerClient({ signal: controller.signal, fetchImpl: async (_, options) => new Promise((resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
    controller.abort();
  }) });
  await assert.rejects(ner('texto'), { name: 'AbortError' });
});
