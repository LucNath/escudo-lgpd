import test from 'node:test';
import assert from 'node:assert/strict';
import { validCPF, validCNPJ, validLuhn, detect, mask, resolveOverlaps, parseCSV, serializeCSV, analyzeDocument, applyReview, findingKey, reportForDownload, MAX_HYBRID_CHARS } from '../dist/core.js';

test('CPF: verifica dígitos e rejeita repetições', () => {
  assert.equal(validCPF('529.982.247-25'), true);
  assert.equal(validCPF('52998224724'), false);
  assert.equal(validCPF('11111111111'), false);
});
test('CNPJ: formatos numérico e alfanumérico da Receita', () => {
  for (const value of ['11.222.333/0001-81', '12.ABC.345/01DE-35', '00.000.000/E08G-12']) assert.equal(validCNPJ(value), true, value);
  assert.equal(validCNPJ('12.ABC.345/01DE-34'), false);
});
test('Luhn: exemplos de teste e rejeição de sequências triviais', () => {
  assert.equal(validLuhn('4111 1111 1111 1111'), true);
  assert.equal(validLuhn('4111 1111 1111 1112'), false);
  assert.equal(validLuhn('0000000000000000'), false);
});
test('CPF inválido: contexto exige proteção, mesmo sem validade', () => {
  const input = 'CPF: 529.982.247-24';
  assert.equal(mask(input, detect(input)), 'CPF: [MASCARADO:CPF]');
  assert.match(detect(input)[0].validation, /inválido/);
  assert.equal(detect('Lote 52998224724').length, 0);
});
test('detecta tipos estruturados, endereço e CNPJ opcional', () => {
  const input = 'Email: ana@example.com\nTelefone: (11) 99999-1234\nCNPJ: 12.ABC.345/01DE-35\nCartão: 4111 1111 1111 1111\nRua das Flores, 123, apto 4';
  assert.deepEqual(detect(input).map((x) => x.type), ['EMAIL', 'TELEFONE', 'CNPJ', 'CARTAO', 'ENDERECO']);
  assert.equal(detect('12.ABC.345/01DE-35', { protectCNPJ: false }).length, 0);
});
test('sobreposição: união impede expor o final de uma entidade', () => {
  const found = resolveOverlaps([{ start: 0, end: 6, type: 'EMAIL' }, { start: 3, end: 10, type: 'PESSOA' }]);
  assert.equal(mask('abcdefghij seguro', found), '[MASCARADO:EMAIL] seguro');
});
test('CSV: preserva aspas, quebras e delimitadores dentro de células', () => {
  const input = '"nome;apelido",observacao\r\n"Ana, Bia","Linha 1\nLinha ""2"""';
  const parsed = parseCSV(input);
  assert.equal(parsed.delimiter, ',');
  assert.deepEqual(parseCSV(serializeCSV(parsed.rows, parsed.delimiter)), parsed);
});
test('CSV: ponto e vírgula, BOM, colunas vazias e validação de estrutura', () => {
  assert.deepEqual(parseCSV('\uFEFFcpf;email\r\n;ana@example.com\r\n').rows, [['cpf', 'email'], ['', 'ana@example.com']]);
  assert.throws(() => parseCSV('a,b\n1'), /colunas/);
  assert.throws(() => parseCSV('a,b\n"1,2'), /fechamento/);
});
test('CSV: neutraliza fórmulas na exportação', () => {
  const output = serializeCSV([['=1+1', ' +SUM(A1)', '@cmd', 'texto']], ';');
  assert.equal(output, "'=1+1;' +SUM(A1);'@cmd;texto");
});
test('CSV: limita estruturas com muitas linhas ou células', () => {
  assert.throws(() => parseCSV('a\n'.repeat(10001)), /10 mil linhas/);
  assert.throws(() => parseCSV(';'.repeat(50000)), /50 mil células/);
});
test('documento CSV usa cabeçalho como contexto e mantém número de células', async () => {
  const result = await analyzeDocument('cpf;email\n52998224724;ana@example.com', { format: 'csv' });
  assert.deepEqual(parseCSV(result.protectedText).rows, [['cpf', 'email'], ['[MASCARADO:CPF]', '[MASCARADO:EMAIL]']]);
  assert.equal(result.report.total, 2);
  assert.equal(JSON.stringify(result.report).includes('ana@example.com'), false);
});
test('mascaramento CSV conserva a última linha vazia em uma planilha de uma coluna', async () => {
  const result = await analyzeDocument('email\nana@example.com\n""', { format: 'csv' });
  assert.deepEqual(parseCSV(result.protectedText).rows, [['email'], ['[MASCARADO:EMAIL]'], ['']]);
});
test('híbrido mapeia offsets por célula e nunca cruza limites de CSV', async () => {
  const result = await analyzeDocument('nome;nota\nAna;ok', {
    format: 'csv', mode: 'hybrid', ner: async (text) => [{ start: text.indexOf('Ana'), end: text.indexOf('Ana') + 3, type: 'PESSOA' }],
  });
  assert.equal(result.protectedText, 'nome;nota\r\n[MASCARADO:PESSOA];ok');
});
test('limites: rejeita arquivo grande e híbrido sem serviço', async () => {
  await assert.rejects(analyzeDocument('x'.repeat(2 * 1024 * 1024 + 1)), /limite/);
  await assert.rejects(analyzeDocument('texto', { mode: 'hybrid' }), /servidor Python/);
});

test('busca de e-mail continua rápida em arquivos de pontuação repetida', () => {
  const start = performance.now();
  assert.equal(detect('.'.repeat(200_000)).length, 0);
  assert.ok(performance.now() - start < 2000, 'Busca deve terminar em tempo limitado, sem retrocesso quadrático.');
  assert.equal(detect('Contato: pessoa+tag@example.com.')[0].type, 'EMAIL');
});

test('CSV envia as células separadas ao provedor de entidades', async () => {
  let requested;
  const r = await analyzeDocument('nome\nMaria Oliveira\nPedro Santos', { format: 'csv', mode: 'hybrid', ner: async (text, options) => {
    requested = options.texts;
    const first = text.indexOf('Maria'), second = text.indexOf('Pedro');
    return [{ start: first, end: first + 14, type: 'PESSOA' }, { start: second, end: second + 12, type: 'PESSOA' }];
  } });
  assert.deepEqual(requested, ['nome', 'Maria Oliveira', 'Pedro Santos']);
  assert.equal(r.protectedText, 'nome\r\n[MASCARADO:PESSOA]\r\n[MASCARADO:PESSOA]');
});

test('híbrido limita caracteres antes de enviar e preserva o texto sem nova linha artificial', async () => {
  let calls = 0;
  await assert.rejects(analyzeDocument('a'.repeat(MAX_HYBRID_CHARS + 1), { mode: 'hybrid', ner: async () => { calls++; return []; } }), /150 mil/);
  assert.equal(calls, 0);
  await analyzeDocument('texto original', { mode: 'hybrid', ner: async (text) => { assert.equal(text, 'texto original'); return []; } });
});

test('revisão restaura apenas o trecho desmarcado e mantém o resultado original intacto', async () => {
  const initial = await analyzeDocument('CPF: 529.982.247-25; e-mail: ana@example.com');
  const excluded = new Set([findingKey(initial.findings[1])]);
  const r = applyReview(initial, { excluded });
  assert.ok(r.protectedText.includes('ana@example.com'));
  assert.ok(r.protectedText.includes('[MASCARADO:CPF]'));
  assert.equal(r.report.total, 1); assert.equal(r.report.review.unprotected_detections, 1);
  assert.equal(initial.report.total, 2);
  assert.equal(applyReview(initial).protectedText, initial.protectedText);
});

test('trechos adicionais cobrem todas as ocorrências exatas, com remoção reversível', async () => {
  const initial = await analyzeDocument('Maria Oliveira falou com Maria Oliveira.');
  const r = applyReview(initial, { manualTerms: ['Maria Oliveira'] });
  assert.equal(r.protectedText, '[MASCARADO:MANUAL] falou com [MASCARADO:MANUAL].');
  assert.equal(r.report.total, 2); assert.equal(r.report.review.manual_terms, 1);
  assert.equal(applyReview(initial).protectedText, initial.protectedText);
  const exported = JSON.stringify(reportForDownload(r));
  assert.equal(exported.includes('Maria Oliveira'), false);
  assert.equal(exported.includes('falou'), false);
});

test('revisão CSV preserva linhas, colunas e neutralização de fórmulas', async () => {
  const initial = await analyzeDocument('nome;cpf;nota\nAna;52998224725;=1+1', { format: 'csv' });
  const r = applyReview(initial, { manualTerms: ['Ana'] });
  assert.deepEqual(parseCSV(r.protectedText).rows, [['nome', 'cpf', 'nota'], ['[MASCARADO:MANUAL]', '[MASCARADO:CPF]', "'=1+1"]]);
  assert.equal(r.findings.find((f) => f.type === 'MANUAL').column, 1);
});

test('proteção de coluna usa a posição e mascara apenas as células preenchidas', async () => {
  const initial = await analyzeDocument('nome;nome;nota\nAna;Bruno;=1+1\nCarla;;10\n"Davi; Silva";"Bia\nTeste";20', { format: 'csv' });
  const result = applyReview(initial, { protectedColumns: new Set([2]) });
  assert.deepEqual(parseCSV(result.protectedText).rows, [
    ['nome', 'nome', 'nota'],
    ['Ana', '[CELULA_MASCARADA]', "'=1+1"],
    ['Carla', '', '10'],
    ['Davi; Silva', '[CELULA_MASCARADA]', '20'],
  ]);
  assert.deepEqual(result.report.review.protected_columns, [2]);
  assert.equal(result.report.review.column_occurrences, 2);
  assert.equal(result.report.by_type.COLUNA, 2);
  const report = JSON.stringify(reportForDownload(result));
  assert.equal(report.includes('Bruno'), false);
  assert.equal(report.includes('Bia'), false);
  assert.equal(applyReview(initial).protectedText, initial.protectedText);
  assert.throws(() => applyReview(initial, { protectedColumns: new Set([4]) }), /colunas existentes/);
});

test('remover a proteção da coluna restaura as escolhas por ocorrência', async () => {
  const initial = await analyzeDocument('cpf;nome\n52998224725;Maria Teste', { format: 'csv' });
  const excluded = new Set([findingKey(initial.findings[0])]);
  const options = { excluded, manualTerms: ['Maria Teste'] };
  const columns = new Set([1]);
  const protectedResult = applyReview(initial, { ...options, protectedColumns: columns });
  assert.equal(protectedResult.protectedText, 'cpf;nome\r\n[CELULA_MASCARADA];[MASCARADO:MANUAL]');
  assert.equal(protectedResult.report.review.unprotected_detections, 0);
  const undone = applyReview(initial, options);
  assert.equal(undone.protectedText, 'cpf;nome\r\n52998224725;[MASCARADO:MANUAL]');
  assert.equal(undone.report.review.unprotected_detections, 1);
  const merged = applyReview(initial, { protectedColumns: columns });
  assert.equal(merged.findings[0].risk, 'alta');
  assert.equal(merged.findings[0].type, 'COLUNA');
});

test('trecho manual que sobrepõe CPF conserva a prioridade alta e cobre a detecção desmarcada', async () => {
  const initial = await analyzeDocument('CPF: 529.982.247-25.');
  const r = applyReview(initial, { excluded: new Set([findingKey(initial.findings[0])]), manualTerms: ['CPF: 529.982.247-25'] });
  assert.equal(r.report.review.unprotected_detections, 0);
  const merged = applyReview(initial, { manualTerms: ['CPF: 529.982.247-25'] });
  assert.equal(merged.findings[0].risk, 'alta');
});

test('limita número de trechos manuais e correspondências excessivas', async () => {
  const initial = await analyzeDocument('x'.repeat(10002));
  assert.throws(() => applyReview(initial, { manualTerms: ['x'] }), /muitas vezes/);
  assert.throws(() => applyReview(initial, { manualTerms: Array.from({ length: 26 }, (_, i) => `termo${i}`) }), /25 trechos/);
});
