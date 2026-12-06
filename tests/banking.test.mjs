import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeDocument, applyReview, findingKey, reportForDownload } from '../dist/core.js';

test('perfil bancário não chama IA e preserva valores e identificadores fora dos campos reconhecidos', async () => {
  const text = [
    'Agência: 0012-X; Conta corrente: 001.234-5.',
    'Ag.0001-0/Cc.000002-0',
    'CVC2: 0000',
    'Valor: R$ 152,50',
    'Conta: 152,50',
    'Protocolo: 2048',
    'Referência: 00000000-0000-4000-8000-000000000000',
    'A conta 2025 foi revisada.',
    'Agência:\n1234',
  ].join('\n');
  const general = await analyzeDocument(text);
  const banking = await analyzeDocument(text, {
    profile: 'banking',
    mode: 'hybrid',
    ner: () => assert.fail('O perfil bancário não deve enviar nenhum trecho para a IA'),
  });
  assert.equal(general.protectedText, text);
  assert.equal(banking.report.mode, 'rules');
  assert.equal(banking.report.profile, 'banking');
  assert.deepEqual(banking.report.by_type, { AGENCIA: 2, CONTA: 2, CVV: 1 });
  assert.equal(banking.protectedText, text
    .replaceAll(/0012-X|0001-0/g, '[MASCARADO:AGENCIA]')
    .replaceAll(/001\.234-5|000002-0/g, '[MASCARADO:CONTA]')
    .replace('CVC2: 0000', 'CVC2: [MASCARADO:CVV]'));
  assert.ok(banking.findings.every(({ risk }) => risk === 'alta'));
});

test('cinco formatos de chave Pix são protegidos pelo contexto, inclusive CNPJ com a opção geral desativada', async () => {
  const keys = [
    ['CPF', '000.000.000-00'],
    ['CNPJ', '12.ABC.345/01DE-35'],
    ['e-mail', 'teste@example.com'],
    ['celular', '+55 (11) 90000-0000'],
    ['aleatória', '00000000-0000-4000-8000-000000000000'],
  ];
  const text = keys.map(([kind, key]) => `Chave Pix (${kind}): ${key}`).join('\n');
  const result = await analyzeDocument(text, { profile: 'banking', protectCNPJ: false });
  assert.deepEqual(result.report.by_type, { CHAVE_PIX: keys.length });
  assert.equal(result.protectedText, keys.map(([kind]) => `Chave Pix (${kind}): [MASCARADO:CHAVE_PIX]`).join('\n'));
  const report = JSON.stringify(reportForDownload(result));
  for (const [, key] of keys) assert.equal(report.includes(key), false);
});

test('CSV bancário reconhece cabeçalhos e mantém os dados fora deles e o fluxo de revisão', async () => {
  const csv = [
    'Código da Agência;contaCorrente;chave_pix_evp;cvv;valor;protocolo',
    '0001;000123-4;00000000-0000-4000-8000-000000000000;000;125,90;2048',
    ';;;;90,00;2049',
  ].join('\n');
  const analysis = await analyzeDocument(csv, { profile: 'banking', format: 'csv' });
  const reviewed = applyReview(analysis, { excluded: new Set([findingKey(analysis.findings[1])]) });
  assert.deepEqual(analysis.findings.map((f) => [f.type, f.row, f.column]), [
    ['AGENCIA', 2, 1], ['CONTA', 2, 2], ['CHAVE_PIX', 2, 3], ['CVV', 2, 4],
  ]);
  assert.equal(analysis.protectedText, [
    'Código da Agência;contaCorrente;chave_pix_evp;cvv;valor;protocolo',
    '[MASCARADO:AGENCIA];[MASCARADO:CONTA];[MASCARADO:CHAVE_PIX];[MASCARADO:CVV];125,90;2048',
    ';;;;90,00;2049',
  ].join('\r\n'));
  assert.equal(reviewed.protectedText, analysis.protectedText.replace('[MASCARADO:CONTA]', '000123-4'));
  assert.equal(reviewed.report.review.unprotected_detections, 1);
  const report = reportForDownload(reviewed);
  assert.equal(report.profile, 'banking');
  assert.equal(JSON.stringify(report).includes('000123-4'), false);
});
