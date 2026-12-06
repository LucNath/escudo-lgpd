import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeDocument, validCPF } from '../dist/core.js';
import { createNerClient } from '../dist/service.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = 'http://127.0.0.1:8000';
const healthResponse = await fetch(`${base}/api/health`);
if (!healthResponse.ok) throw new Error('Inicie o servidor local antes de avaliar.');
const health = await healthResponse.json();
if (!health.model_version) throw new Error('Instale o modelo pt_core_news_sm para comparar os dois métodos.');
const ner = createNerClient({ baseUrl: base });

// Synthetic ground truth is authored with each segment, independently of the detector.
function compose(parts, unit = 0) {
  let text = ''; const labels = [];
  for (const part of parts) {
    if (typeof part === 'string') text += part;
    else { const [type, value] = part; labels.push({ unit, start: text.length, end: text.length + value.length, type }); text += value; }
  }
  return { text, labels };
}
const corpus = [];
function add(category, parts) {
  const item = compose(parts);
  corpus.push({ id: `${category}-${corpus.length + 1}`, format: 'txt', category, text: item.text, labels: item.labels });
}
const names = ['Maria Oliveira', 'João Pereira', 'Ana Souza', 'Pedro Santos', 'Luiza Almeida'];
const addresses = ['Rua das Flores, 123', 'Avenida Central, 45, sala 2', 'Travessa da Paz, 8', 'Alameda dos Ipês, 91', 'Estrada do Sol, 700'];
const contexts = ['Dados de cadastro. ', 'Revisão de atendimento: ', 'Documento de teste.\n', 'Contato para entrega: ', '😀 Exemplo para conferência. '];
for (let i = 0; i < 5; i++) {
  add('cpf-valido', [contexts[i], 'CPF: ', ['CPF', i % 2 ? '52998224725' : '529.982.247-25'], '.']);
  add('cpf-invalido-com-contexto', [contexts[i], 'CPF: ', ['CPF', '529.982.247-24'], '.']);
  add('negativo-sem-contexto', ['Lote de teste ', String(i), ': 52998224724. Não há identificação de titular neste registro.']);
  add('email', [contexts[i], 'E-mail: ', ['EMAIL', `teste${i}@example.com`], '.']);
  add('telefone', [contexts[i], 'Telefone: ', ['TELEFONE', i % 2 ? '+55 (11) 99999-1234' : '(11) 99999-1234'], '.']);
  add('cnpj', [contexts[i], 'CNPJ: ', ['CNPJ', i % 2 ? '12.ABC.345/01DE-35' : '11.222.333/0001-81'], '.']);
  add('cartao', [contexts[i], 'Cartão de teste: ', ['CARTAO', '4111 1111 1111 1111'], '.']);
  add('endereco', [contexts[i], 'Entrega em ', ['ENDERECO', addresses[i]], '.']);
  add('pessoa', [['PESSOA', names[i]], ' solicitou a atualização do cadastro.']);
  const units = ['nome', 'cpf', 'email', names[i], '52998224724', `csv${i}@example.com`];
  corpus.push({ id: `csv-${i + 1}`, category: 'csv', format: 'csv', text: `nome;cpf;email\r\n${units.slice(3).join(';')}`, labels: units.flatMap((value, unit) => unit < 3 ? [] : [{ unit, start: 0, end: value.length, type: ['PESSOA', 'CPF', 'EMAIL'][unit - 3] }]) });
}
await fs.mkdir(path.join(root, 'evaluation'), { recursive: true });
await fs.writeFile(path.join(root, 'evaluation/corpus.json'), JSON.stringify({ synthetic: true, annotation: 'Explicit type and UTF-16 spans, authored independently from engine predictions.', documents: corpus }, null, 2));

await ner('Maria Oliveira solicitou atendimento.'); // Separate model startup/warmup from timing.
function metric(tp, fp, fn) {
  const precision = tp + fp ? tp / (tp + fp) : null;
  const recall = tp + fn ? tp / (tp + fn) : null;
  const f1 = 2 * tp + fp + fn ? 2 * tp / (2 * tp + fp + fn) : null;
  return { tp, fp, fn, precision, recall, f1 };
}
const key = (x) => `${x.unit}:${x.start}:${x.end}:${x.type}`;
const output = { generated_at: new Date().toISOString(), documents: corpus.length, txt: 45, csv: 5, model: `${health.model} ${health.model_version}`, protocol: 'Exact type and UTF-16 span within each unit; leftover counts fully covered reference spans independently of exact type matching.', limitations: ['Synthetic templates with repeated identifier examples.', 'No reserved real-world dataset; results do not establish generalization or statistical significance.', 'Runtime includes local request and uses millisecond rounding.'], modes: {} };
for (const mode of ['rules', 'hybrid']) {
  const counts = {}, cases = [], times = [];
  let leftover = 0;
  for (const item of corpus) {
    const r = await analyzeDocument(item.text, { format: item.format, mode, ner });
    const truth = new Set(item.labels.map(key)), predictions = new Set(r.findings.map(key));
    let tp = 0, fp = 0, fn = 0;
    for (const f of r.findings) {
      counts[f.type] ??= { tp: 0, fp: 0, fn: 0 };
      if (truth.has(key(f))) { counts[f.type].tp++; tp++; } else { counts[f.type].fp++; fp++; }
    }
    for (const label of item.labels) {
      counts[label.type] ??= { tp: 0, fp: 0, fn: 0 };
      if (!predictions.has(key(label))) { counts[label.type].fn++; fn++; }
    }
    const residual = item.labels.filter((label) => !r.findings.some((f) => f.unit === label.unit && f.start <= label.start && f.end >= label.end)).length;
    leftover += residual; times.push(r.report.duration_ms);
    cases.push({ id: item.id, tp, fp, fn, unprotected_reference_spans: residual, duration_ms: r.report.duration_ms });
  }
  const total = Object.values(counts).reduce((a, c) => ({ tp: a.tp + c.tp, fp: a.fp + c.fp, fn: a.fn + c.fn }), { tp: 0, fp: 0, fn: 0 });
  times.sort((a, b) => a - b);
  output.modes[mode] = {
    overall: metric(total.tp, total.fp, total.fn),
    by_type: Object.fromEntries(Object.entries(counts).map(([type, c]) => [type, metric(c.tp, c.fp, c.fn)])),
    unprotected_reference_spans: leftover, median_ms: (times[24] + times[25]) / 2, p95_ms: times[Math.ceil(times.length * .95) - 1],
    invalid_cpf_rejected_by_validator: corpus.filter((x) => /cpf-invalido|negativo-sem-contexto/.test(x.category)).filter(() => !validCPF('529.982.247-24')).length,
    documents: cases,
  };
}
await fs.writeFile(path.join(root, 'evaluation/results.json'), JSON.stringify(output, null, 2));
const pct = (v) => v === null ? '—' : `${(v * 100).toFixed(1)}%`;
const lines = ['# Resultados do piloto sintético', '', `Execução: ${output.generated_at}. Modelo: ${output.model}.`, '', '50 documentos: 45 TXT e 5 CSV. Anotações explícitas e independentes das predições do motor. Ambos os métodos usam as mesmas regras, validações e política de mascaramento; somente o método híbrido acrescenta o modelo.', '', '| Método | Precisão | Recall | F1 | Falsos alertas | Referências sem proteção integral | Mediana (ms) | P95 (ms) |', '| --- | --- | --- | --- | --- | --- | --- | --- |'];
for (const [mode, r] of Object.entries(output.modes)) lines.push(`| ${mode === 'rules' ? 'Regras + validação' : 'Regras + validação + spaCy'} | ${pct(r.overall.precision)} | ${pct(r.overall.recall)} | ${pct(r.overall.f1)} | ${r.overall.fp} | ${r.unprotected_reference_spans} | ${r.median_ms} | ${r.p95_ms} |`);
for (const [mode, r] of Object.entries(output.modes)) {
  lines.push('', `## Por categoria — ${mode}`, '', '| Tipo | Referências | TP | FP | FN | Precisão | Recall | F1 |', '| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const [type, m] of Object.entries(r.by_type)) lines.push(`| ${type} | ${m.tp + m.fn} | ${m.tp} | ${m.fp} | ${m.fn} | ${pct(m.precision)} | ${pct(m.recall)} | ${pct(m.f1)} |`);
  lines.push('', `CPFs inválidos rejeitados pelo verificador: ${r.invalid_cpf_rejected_by_validator}/10. O mascaramento contextual desses valores é medido separadamente e não depende de serem válidos.`);
}
const gain = (output.modes.hybrid.overall.recall - output.modes.rules.overall.recall) * 100;
const precisionDrop = (output.modes.rules.overall.precision - output.modes.hybrid.overall.precision) * 100;
lines.push('', '## Critério exploratório', '', `Ganho de recall: ${gain.toFixed(1)} pontos percentuais. Queda de precisão: ${precisionDrop.toFixed(1)} pontos percentuais. O critério proposto de ganho de pelo menos 10 pontos, com queda de precisão de no máximo 5 pontos, ${gain >= 10 && precisionDrop <= 5 ? 'foi atendido' : 'não foi atendido'} neste piloto. O resultado não substitui a futura avaliação reservada.`);
lines.push('', '## Interpretação e limites', '', `O ganho de recall global observado foi de ${gain.toFixed(1)} pontos percentuais. A contagem de referências sem proteção integral mede cobertura dos intervalos anotados, não uma garantia de ausência de dados pessoais.`, '', 'Os exemplos são sintéticos, pequenos e usam templates e identificadores repetidos. O corpus foi criado junto com o protótipo; não é um conjunto reservado. Resultados altos nas categorias estruturadas refletem essa simplicidade e não comprovam eficácia em produção, anonimização, conformidade com a LGPD ou redução de incidentes reais. Falsos negativos e falsos positivos estão registrados por documento no JSON. Uma avaliação futura deve incluir anotação humana independente, variedade de domínios, casos adversos e conjunto reservado.', '', 'Precisão sem predições é apresentada como não aplicável. Carregamento do modelo e uma chamada de aquecimento foram separados; as medições híbridas incluem HTTP local. O corpus, o código e os resultados ficam disponíveis para reprodução.');
await fs.writeFile(path.join(root, 'docs/resultados-piloto.md'), lines.join('\n'));
const paperPath = path.join(root, 'docs/trabalho-revisado.md');
const paper = await fs.readFile(paperPath, 'utf8');
const p = (v) => pct(v).replace('.', ',');
const rules = output.modes.rules, hybrid = output.modes.hybrid;
const paperResult = [
  '<!-- PILOT_START -->',
  `O piloto contém ${corpus.length} documentos sintéticos e ${rules.overall.tp + rules.overall.fn} intervalos anotados. O modelo utilizado é ${output.model}. Os resultados devem ser interpretados como observação inicial de desenvolvimento.`, '',
  '| Método | Precisão | Recall | F1 |', '| --- | --- | --- | --- |',
  `| Regras e validação | ${p(rules.overall.precision)} | ${p(rules.overall.recall)} | ${p(rules.overall.f1)} |`,
  `| Regras, validação e spaCy | ${p(hybrid.overall.precision)} | ${p(hybrid.overall.recall)} | ${p(hybrid.overall.f1)} |`, '',
  `O modo por regras teve ${rules.overall.fp} falsos alertas e ${rules.unprotected_reference_spans} referências sem proteção integral. O modo híbrido teve ${hybrid.overall.fp} falsos alertas e ${hybrid.unprotected_reference_spans} referências sem proteção integral. O ganho de recall foi de ${gain.toFixed(1).replace('.', ',')} pontos percentuais, com queda de precisão de ${precisionDrop.toFixed(1).replace('.', ',')} pontos percentuais. O critério combinado de melhoria ${gain >= 10 && precisionDrop <= 5 ? 'foi atendido' : 'não foi atendido'} neste piloto. A contagem de proteção se limita ao gabarito e não demonstra ausência de outros dados pessoais em arquivos reais. O conjunto usa templates e identificadores repetidos e não constitui uma avaliação reservada. Os resultados completos e o horário de execução estão nos arquivos do experimento.`,
  '<!-- PILOT_END -->',
].join('\n');
await fs.writeFile(paperPath, paper.replace(/<!-- PILOT_START -->[\s\S]*?<!-- PILOT_END -->/, paperResult));
console.log(JSON.stringify({ documents: output.documents, modes: Object.fromEntries(Object.entries(output.modes).map(([mode, r]) => [mode, { ...r.overall, leftover: r.unprotected_reference_spans }])) }, null, 2));
