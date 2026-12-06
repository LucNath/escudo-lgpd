// Shared browser/Node engine: no document persistence or external services.
import { BANKING_TYPES, detectBankingFields } from './banking.js';

export const MAX_BYTES = 2 * 1024 * 1024;
export const APP_VERSION = '0.8.0';
export const MAX_HYBRID_CHARS = 150_000;
export const TYPES = {
  CPF: 'CPF', CNPJ: 'CNPJ', EMAIL: 'E-mail', TELEFONE: 'Telefone', CARTAO: 'Cartão',
  PESSOA: 'Nome de pessoa', ENDERECO: 'Endereço', LOCALIDADE: 'Localidade',
  ...BANKING_TYPES,
  MANUAL: 'Trecho adicional', COLUNA: 'Proteção por coluna',
};
const digits = (s) => s.replace(/\D/g, '');
export function validCPF(value) {
  const n = digits(value);
  if (!/^\d{11}$/.test(n) || /^(\d)\1+$/.test(n)) return false;
  return [9, 10].every((len) => {
    const sum = [...n.slice(0, len)].reduce((a, c, i) => a + Number(c) * (len + 1 - i), 0);
    return (sum * 10 % 11 % 10) === Number(n[len]);
  });
}
export function validCNPJ(value) {
  const n = value.replace(/[.\/\-\s]/g, '').toUpperCase();
  if (!/^[A-Z\d]{12}\d{2}$/.test(n) || /^(\d)\1+$/.test(n)) return false;
  const check = (part) => {
    let weight = part.length - 7, sum = 0;
    for (const c of part) { sum += (c.charCodeAt(0) - 48) * weight; weight = weight === 2 ? 9 : weight - 1; }
    return sum % 11 < 2 ? 0 : 11 - sum % 11;
  };
  return check(n.slice(0, 12)) === Number(n[12]) && check(n.slice(0, 13)) === Number(n[13]);
}
export function validLuhn(value) {
  const n = digits(value);
  if (n.length < 13 || n.length > 19 || /^(\d)\1+$/.test(n)) return false;
  let sum = 0;
  for (let i = n.length - 1, p = 0; i >= 0; i--, p++) {
    let v = Number(n[i]); if (p % 2) { v *= 2; if (v > 9) v -= 9; } sum += v;
  }
  return sum % 10 === 0;
}
const highPriorityTypes = new Set(['CPF', 'CARTAO', ...Object.keys(BANKING_TYPES)]);
const risk = (type) => highPriorityTypes.has(type) ? 'alta' : type === 'CNPJ' ? 'adicional' : 'moderada';
const priority = {
  COLUNA: 12, MANUAL: 11, AGENCIA: 10, CONTA: 10, CHAVE_PIX: 10, CVV: 10,
  ENDERECO: 9, EMAIL: 8, CNPJ: 8, CPF: 7, CARTAO: 6, TELEFONE: 5, PESSOA: 3, LOCALIDADE: 2,
};

export function resolveOverlaps(candidates) {
  const sorted = [...candidates].map((c) => ({ ...c })).sort((a, b) => a.start - b.start || b.end - a.end);
  const accepted = [];
  for (const c of sorted) {
    const last = accepted.at(-1);
    if (last && c.start < last.end) {
      const start = last.start, end = Math.max(last.end, c.end);
      const riskOrder = { adicional: 0, moderada: 1, alta: 2 };
      const higherRisk = (riskOrder[c.risk] || 0) > (riskOrder[last.risk] || 0) ? c.risk : last.risk;
      if (priority[c.type] > priority[last.type]) Object.assign(last, c);
      // Union overlapping detections so no suffix of a recognized entity remains visible.
      last.start = start; last.end = end; last.risk = higherRisk;
    } else accepted.push(c);
  }
  return accepted;
}

export function detect(text, { protectCNPJ = true, extra = [], hint = '', profile = 'general' } = {}) {
  const found = [];
  const add = (start, end, type, validation = 'formato', source = 'regras') => {
    found.push({ start, end, type, validation, source, risk: risk(type) });
  };
  const scan = (pattern, type, validate) => {
    for (const m of text.matchAll(pattern)) {
      const ok = validate ? validate(m[0]) : true;
      const prefix = `${hint} ${text.slice(Math.max(0, m.index - 32), m.index)}`;
      const contextual = type === 'CPF' ? /\bcpf\b/i.test(prefix) : type === 'CNPJ' ? /\bcnpj\b/i.test(prefix) : /cart[aã]o|cr[eé]dito|\bpan\b/i.test(prefix);
      if (ok || contextual) add(m.index, m.index + m[0].length, type, validate ? (ok ? 'válido' : 'inválido; protegido pelo contexto') : 'formato');
    }
  };
  // Include punctuation in the left boundary and bound each part: long dotted text must stay linear.
  scan(/(?<![\p{L}\p{N}.!#$%&'*+/=?^_`{|}~@-])[\p{L}\d.!#$%&'*+/=?^_`{|}~-]{1,320}@[\p{L}\d](?:[\p{L}\d.-]{0,251}[\p{L}\d])?\.[\p{L}]{2,63}(?![\p{L}\p{N}_@-])/gu, 'EMAIL');
  if (protectCNPJ) scan(/(?<![A-Za-z\d])[A-Za-z\d]{2}\.?[A-Za-z\d]{3}\.?[A-Za-z\d]{3}\/?[A-Za-z\d]{4}-?\d{2}(?![A-Za-z\d])/g, 'CNPJ', validCNPJ);
  scan(/(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g, 'CPF', validCPF);
  scan(/(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g, 'CARTAO', validLuhn);
  for (const m of text.matchAll(/(?<!\d)(?:\+?55[ .-]?)?(?:\([1-9]\d\)[ .-]?|[1-9]\d[ .-]?)(?:9[ .-]?)?\d{4}[ .-]?\d{4}(?!\d)/g)) {
    const prefix = `${hint} ${text.slice(Math.max(0, m.index - 25), m.index)}`;
    if (/[()+ .-]/.test(m[0]) || /tel|celular|contato|whats/i.test(prefix)) add(m.index, m.index + m[0].length, 'TELEFONE');
  }
  // Experimental postal rule: requires a street prefix and a house number, never claims complete address coverage.
  for (const m of text.matchAll(/\b(?:Rua|R\.|Avenida|Av\.|Travessa|Alameda|Estrada|Praça)\s+[\p{L}\d .'-]{2,70}?,\s*(?:n[ºo°.]?\s*)?\d+[A-Za-z]?(?:\s*[-,]\s*(?:ap(?:to)?\.?|bloco|casa|sala)\s*[\p{L}\d-]+)?/giu)) add(m.index, m.index + m[0].length, 'ENDERECO', 'regra experimental');
  if (profile === 'banking') {
    for (const field of detectBankingFields(text, hint)) {
      add(field.start, field.end, field.type, 'formato e contexto bancário');
    }
  }
  for (const e of extra) {
    if (['PESSOA', 'LOCALIDADE'].includes(e.type) && Number.isInteger(e.start) && Number.isInteger(e.end) && e.start >= 0 && e.end <= text.length && e.end > e.start) add(e.start, e.end, e.type, 'contextual', 'spacy');
  }
  return resolveOverlaps(found);
}

export function mask(text, findings) {
  let cursor = 0, output = '';
  for (const f of findings) {
    const marker = f.type === 'COLUNA' ? '[CELULA_MASCARADA]' : `[MASCARADO:${f.type}]`;
    output += text.slice(cursor, f.start) + marker;
    cursor = f.end;
  }
  return output + text.slice(cursor);
}

export function parseCSV(text) {
  text = text.replace(/^\uFEFF/, '');
  const counts = [[',', 0], [';', 0], ['\t', 0]];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { if (inQuotes && text[i + 1] === '"') i++; else inQuotes = !inQuotes; }
    else if (!inQuotes) {
      if (c === '\n' || c === '\r') break;
      const entry = counts.find(([d]) => d === c); if (entry) entry[1]++;
    }
  }
  const delimiter = counts.sort((a, b) => b[1] - a[1])[0][0];
  const rows = [], row = []; let value = '', quoted = false, closed = false, cells = 0;
  const cell = () => {
    if (++cells > 50_000) throw new Error('Limite de 50 mil células por CSV.');
    row.push(value); value = ''; closed = false;
  };
  const line = () => {
    if (rows.length >= 10_000) throw new Error('Limite de 10 mil linhas por CSV.');
    cell(); rows.push(row.splice(0));
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { value += '"'; i++; }
      else if (c === '"') { quoted = false; closed = true; }
      else value += c;
    } else if (c === '"') {
      if (value || closed) throw new Error('CSV inválido: aspas fora do início da célula.');
      quoted = true;
    } else if (c === delimiter) cell();
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; line(); }
    else { if (closed) throw new Error('CSV inválido: conteúdo após o fechamento das aspas.'); value += c; }
  }
  if (quoted) throw new Error('CSV inválido: aspas sem fechamento.');
  if (value || row.length || closed) line();
  if (rows.length && rows.some((r) => r.length !== rows[0].length)) throw new Error('CSV inválido: linhas com quantidades diferentes de colunas.');
  return { rows, delimiter };
}

export function neutralizeCSVFormula(value) {
  return /^[\s\u0000-\u001f]*[=+\-@]/.test(value) ? "'" + value : value;
}

export function serializeCSV(rows, delimiter) {
  return rows.map((r) => r.map((v) => {
    // Neutralize formulas when opening the downloaded CSV in spreadsheet software.
    const safe = neutralizeCSVFormula(v);
    const singleEmptyCell = r.length === 1 && safe === '';
    return singleEmptyCell || /["\r\n]/.test(safe) || safe.includes(delimiter) ? `"${safe.replaceAll('"', '""')}"` : safe;
  }).join(delimiter)).join('\r\n');
}

export function makeUnits(text, format) {
  if (format !== 'csv') return { units: [{ text, hint: '', row: null, column: null }], csv: null };
  const csv = parseCSV(text);
  // Headers are scanned too. Column headers only act as hints, never as ground truth.
  const units = csv.rows.flatMap((row, ri) => row.map((value, ci) => ({ text: value, hint: ri ? csv.rows[0][ci] : '', row: ri + 1, column: ci + 1 })));
  return { units, csv };
}

export async function analyzeDocument(text, { format = 'txt', mode = 'rules', profile = 'general', protectCNPJ = true, ner } = {}) {
  if (new TextEncoder().encode(text).length > MAX_BYTES) throw new Error('O conteúdo ultrapassa o limite de 2 MiB.');
  const start = performance.now();
  const { units, csv } = makeUnits(text, format);
  const banking = profile === 'banking';
  const analysisMode = banking ? 'rules' : mode;
  const boundaries = [];
  let extra = [];
  if (analysisMode === 'hybrid') {
    if (!ner) throw new Error('O modo híbrido precisa do servidor Python local.');
    if (units.reduce((n, u) => n + [...u.text].length, 0) > MAX_HYBRID_CHARS) throw new Error('O modo híbrido aceita até 150 mil caracteres. Reduza o conteúdo ou escolha Regras e validação.');
    // One request, with boundaries mapped back to cells. Never allow an entity to cross a cell boundary.
    let joined = '';
    for (const unit of units) {
      boundaries.push({ start: joined.length, end: joined.length + unit.text.length });
      joined += unit.text + '\n';
    }
    extra = await ner(csv ? joined : text, { texts: csv ? units.map((u) => u.text) : null });
  }
  const extraByUnit = units.map(() => []);
  let boundaryIndex = 0;
  for (const e of [...extra].sort((a, b) => a.start - b.start)) {
    while (boundaryIndex < boundaries.length && boundaries[boundaryIndex].end <= e.start) boundaryIndex++;
    const b = boundaries[boundaryIndex];
    if (b && e.start >= b.start && e.end <= b.end) extraByUnit[boundaryIndex].push({ ...e, start: e.start - b.start, end: e.end - b.start });
  }
  const totals = {}, validations = {}, findings = [], maskedRows = csv?.rows.map((r) => [...r]);
  let protectedText = '';
  units.forEach((u, i) => {
    const local = detect(u.text, { protectCNPJ, hint: u.hint, profile, extra: extraByUnit[i] });
    for (const f of local) {
      totals[f.type] = (totals[f.type] || 0) + 1;
      validations[f.validation] = (validations[f.validation] || 0) + 1;
      findings.push({ ...f, unit: i, row: u.row, column: u.column });
    }
    const output = mask(u.text, local);
    if (maskedRows) maskedRows[u.row - 1][u.column - 1] = output; else protectedText = output;
  });
  if (maskedRows) protectedText = serializeCSV(maskedRows, csv.delimiter);
  return { protectedText, units, findings, delimiter: csv?.delimiter ?? null, report: {
    schema_version: 2, app_version: APP_VERSION, mode: analysisMode, profile: banking ? 'banking' : 'general',
    total: findings.length, by_type: totals, by_validation: validations,
    duration_ms: Number((performance.now() - start).toFixed(3)), format, rows: csv?.rows.length ?? null,
    risk_policy: banking
      ? 'Prioridade alta para CPF, cartão, agência, conta, chave Pix e código de segurança. CNPJ isolado é proteção adicional.'
      : 'Triagem heurística por tipo: CPF/cartão alta; demais moderada; CNPJ proteção adicional. Não é classificação jurídica.',
    limitations: ['Detecção automática pode omitir dados e gerar falsos alertas.', 'Mascaramento não garante anonimização ou conformidade integral com a LGPD.', 'Endereços usam regra experimental; localidades não equivalem a endereços completos.'],
  } };
}

export const findingKey = (f) => `${f.unit}:${f.start}:${f.end}:${f.type}`;

export function applyReview(analysis, { excluded = new Set(), manualTerms = [], protectedColumns = new Set() } = {}) {
  const terms = [...new Set(manualTerms.map((t) => String(t).trim()).filter(Boolean))];
  if (terms.length > 25 || terms.some((t) => t.length > 256)) throw new Error('Use até 25 trechos adicionais, com no máximo 256 caracteres cada.');
  const columnCount = analysis.delimiter && analysis.report.rows ? analysis.units.length / analysis.report.rows : 0;
  const selectedColumns = [...protectedColumns].sort((a, b) => a - b);
  if (selectedColumns.some((column) => !Number.isInteger(column) || column < 1 || column > columnCount)) {
    throw new Error('Selecione colunas existentes na planilha.');
  }
  const byUnit = analysis.units.map(() => []);
  for (const f of analysis.findings) if (!excluded.has(findingKey(f))) byUnit[f.unit].push({ ...f });
  let manualCount = 0, columnOccurrences = 0;
  analysis.units.forEach((u, unit) => {
    if (u.row > 1 && u.text && protectedColumns.has(u.column)) {
      columnOccurrences++;
      byUnit[unit].push({ start: 0, end: u.text.length, unit, row: u.row, column: u.column,
        type: 'COLUNA', source: 'revisão manual', validation: 'coluna selecionada', risk: 'moderada' });
    }
    for (const term of terms) {
      let start = u.text.indexOf(term);
      while (start !== -1) {
        if (++manualCount > 10_000) throw new Error('O trecho adicional aparece muitas vezes. Escolha um trecho mais específico.');
        byUnit[unit].push({ start, end: start + term.length, unit, row: u.row, column: u.column,
          type: 'MANUAL', source: 'revisão manual', validation: 'marcado pelo usuário', risk: 'moderada' });
        start = u.text.indexOf(term, start + 1);
      }
    }
  });
  const findings = [], byType = {}, byValidation = {};
  const rows = analysis.delimiter ? Array.from({ length: analysis.report.rows }, () => []) : null;
  let protectedText = '';
  analysis.units.forEach((u, unit) => {
    const local = resolveOverlaps(byUnit[unit]);
    findings.push(...local);
    for (const f of local) { byType[f.type] = (byType[f.type] || 0) + 1; byValidation[f.validation] = (byValidation[f.validation] || 0) + 1; }
    const value = mask(u.text, local);
    if (rows) rows[u.row - 1][u.column - 1] = value; else protectedText = value;
    byUnit[unit] = local;
  });
  if (rows) protectedText = serializeCSV(rows, analysis.delimiter);
  const cursors = analysis.units.map(() => 0);
  let kept = 0;
  for (const f of analysis.findings) {
    const local = byUnit[f.unit];
    while (cursors[f.unit] < local.length && local[cursors[f.unit]].end <= f.start) cursors[f.unit]++;
    const covering = local[cursors[f.unit]];
    if (!covering || covering.start > f.start || covering.end < f.end) kept++;
  }
  return { ...analysis, protectedText, findings, report: { ...analysis.report,
    total: findings.length, by_type: byType, by_validation: byValidation,
    review: { detected_total: analysis.findings.length, unprotected_detections: kept,
      excluded_total: analysis.findings.filter((f) => excluded.has(findingKey(f))).length,
      manual_terms: terms.length, manual_occurrences: manualCount,
      ...(rows ? { protected_columns: selectedColumns, column_occurrences: columnOccurrences } : {}) },
  } };
}

export function reportForDownload(result) {
  return { ...result.report, occurrences: result.findings.map(({ type, validation, source, risk, row, column }) => ({ type, validation, source, risk, row, column })) };
}
