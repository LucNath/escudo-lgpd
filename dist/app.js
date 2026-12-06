import { analyzeDocument, applyReview, findingKey, reportForDownload, TYPES, MAX_BYTES } from './core.js';
import { createCSVPreview } from './csv-preview.js';
import { createNerClient } from './service.js';
const $ = (id) => document.getElementById(id);
const csvPreview = createCSVPreview($('csv-preview'), { onReviewCell: openCellReview, onChangeColumns: changeProtectedColumns });
const selectedProfile = () => $('profile-banking').checked ? 'banking' : 'general';
const example = 'Cadastro fictício para demonstração\n\nMaria Oliveira entrou em contato pelo e-mail maria@example.com.\nCPF: 529.982.247-25\nTelefone: (11) 99999-1234\nEndereço: Rua das Flores, 123, apto 4\nCNPJ: 12.ABC.345/01DE-35\nCartão de teste: 4111 1111 1111 1111\n\nEste documento usa dados de demonstração. Revise o resultado antes de compartilhar.';
const bankingExample = [
  'Registro bancário fictício para demonstração', '',
  'Agência: 0000-0',
  'Conta corrente: 000123-4',
  'Chave Pix (e-mail): pagamentos@example.com',
  'Chave Pix (aleatória): 00000000-0000-4000-8000-000000000000',
  'CVV: 000',
  'Valor: R$ 125,90',
  'Protocolo: 2048',
].join('\n');
const bankingCSVExample = [
  'nome_titular;agencia;conta_corrente;chave_pix;cvv;valor;protocolo',
  'Renata Exemplo;0000-0;000123-4;pagamentos@example.com;000;R$ 125,90;2048',
  'Paulo Amostra;0000-0;000124-2;00000000-0000-4000-8000-000000000000;001;R$ 250,00;2049',
].join('\n');
const methodNotes = {
  rules: 'CPF, CNPJ, contatos, cartões e regra experimental de endereço.',
  hybrid: 'Acrescenta nomes e localidades pelo modelo em português. Até 150 mil caracteres.',
};
let source = '', fileName = 'conteudo.txt', tab = 'file', result = null, revision = 0, busy = false;
let fileRevision = 0, readingFile = false, toastTimer;
let analysisResult = null, excluded = new Set(), manualTerms = [], reviewPage = 0, previewMode = 'protected', activeRequest = null;
let reviewUnit = null;
let protectedColumns = new Set();
const REVIEW_PAGE_SIZE = 40;
function error(message = '') { $('error').textContent = message; $('error').hidden = !message; }
function invalidate() {
  revision++; activeRequest?.abort(); result = null; analysisResult = null;
  excluded = new Set(); manualTerms = []; reviewPage = 0; previewMode = 'protected';
  reviewUnit = null;
  protectedColumns = new Set();
  csvPreview.reset();
  $('results').hidden = true;
  for (const id of ['preview', 'original-text', 'findings-list', 'review-list', 'manual-terms']) $(id).replaceChildren();
  $('text-original-pane').hidden = true;
  $('manual-term').value = ''; $('review-panel').open = false;
  error(); reviewError();
}
function reviewError(message = '') { $('review-error').textContent = message; $('review-error').hidden = !message; }
function toast(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2800);
}
function updateActions() {
  $('analyze').disabled = busy || (tab === 'file' && readingFile);
  $('analyze').textContent = busy ? 'Analisando conteúdo…' : 'Analisar e mascarar';
  $('analyze').setAttribute('aria-busy', String(busy));
  $('cancel').hidden = !busy;
  $('clear').hidden = busy;
  $('clear').disabled = !readingFile && !source && !$('text').value;
}
function showFileStatus(label = 'Arraste um arquivo ou selecione no computador', detail = 'TXT ou CSV em UTF-8 · até 2 MiB') {
  $('file-label').textContent = label;
  $('file-info').textContent = detail;
}
function setTab(value) {
  if (busy || value === tab) return;
  tab = value; invalidate();
  for (const t of ['file', 'text']) {
    const selected = t === tab;
    $(`tab-${t}`).tabIndex = selected ? 0 : -1;
    $(`tab-${t}`).setAttribute('aria-selected', String(selected));
    $(`${t}-panel`).hidden = !selected;
  }
  updateActions();
}
function demo() {
  if (busy) return;
  invalidate();
  fileRevision++;
  readingFile = false;
  const banking = selectedProfile() === 'banking';
  const textExample = banking ? bankingExample : example;
  source = banking ? bankingCSVExample : example;
  fileName = banking ? 'exemplo-bancario.csv' : 'exemplo-ficticio.txt';
  $('file').value = '';
  $('text').value = textExample;
  showFileStatus(fileName, 'Dados fictícios · pronto para analisar');
  $('char-count').textContent = `${textExample.length} caracteres`;
  updateActions();
}
async function readFile(file) {
  if (!file || busy) return;
  invalidate();
  source = '';
  fileName = 'conteudo.txt';
  const token = ++fileRevision;
  readingFile = true;
  showFileStatus(file.name, 'Lendo arquivo…');
  updateActions();
  try {
    if (!/\.(txt|csv)$/i.test(file.name)) throw new Error('Escolha um arquivo TXT ou CSV.');
    if (file.size > MAX_BYTES) throw new Error('O arquivo ultrapassa o limite de 2 MiB.');
    const content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    if (token !== fileRevision) return;
    if (!content.trim()) throw new Error('O arquivo está vazio.');
    source = content;
    fileName = file.name;
    showFileStatus(fileName, `${(file.size / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} KiB · pronto para analisar`);
  } catch (e) {
    if (token !== fileRevision) return;
    $('file').value = '';
    showFileStatus();
    error(e instanceof TypeError ? 'Não foi possível ler o arquivo. Exporte-o em UTF-8 e tente novamente.' : e.message);
  } finally {
    if (token === fileRevision) {
      readingFile = false;
      updateActions();
    }
  }
}
function renderOriginalText(preview) {
  let cursor = 0;
  for (const f of result.findings) {
    preview.append(document.createTextNode(result.input.slice(cursor, f.start)));
    const mark = document.createElement('mark');
    mark.textContent = result.input.slice(f.start, f.end);
    mark.title = `${TYPES[f.type]} · ${f.validation}`;
    preview.append(mark);
    cursor = f.end;
  }
  preview.append(document.createTextNode(result.input.slice(cursor)));
}

const previewNotes = {
  protected: 'Os marcadores indicam o tipo de dado mascarado na cópia.',
  original: 'Conteúdo original disponível somente durante esta sessão.',
  compare: 'Os destaques no original indicam os trechos mascarados.',
};

function showPreview(mode = 'protected') {
  if (!result) return;
  previewMode = mode;
  const comparing = mode === 'compare';
  const original = mode === 'original';
  const isCSV = result.report.format === 'csv';
  const preview = $('preview');
  const originalText = $('original-text');
  preview.replaceChildren();
  originalText.replaceChildren();
  $('text-preview').hidden = isCSV;
  $('text-original-pane').hidden = isCSV || !comparing;
  $('text-protected-title').hidden = isCSV || !comparing;
  $('text-preview').classList.toggle('is-comparing', comparing);
  $('results-body').classList.toggle('is-comparing', comparing);
  for (const view of Object.keys(previewNotes)) {
    $(`view-${view}`).setAttribute('aria-pressed', String(view === mode));
  }
  if (isCSV) {
    csvPreview.show(analysisResult, result, mode);
  } else {
    preview.setAttribute('aria-label', original ? 'Texto original' : 'Texto protegido');
    if (original) renderOriginalText(preview);
    else preview.textContent = result.protectedText;
    if (comparing) renderOriginalText(originalText);
  }
  $('preview-note').textContent = previewNotes[mode];
}
function render({ scroll = true } = {}) {
  const r = result.report;
  $('results').hidden = false;
  $('stat-total').textContent = r.total; $('stat-types').textContent = Object.keys(r.by_type).length;
  $('stat-risk').textContent = result.findings.filter((f) => f.risk === 'alta').length;
  $('stat-time').replaceChildren(document.createTextNode(r.duration_ms < 1 ? '<1' : String(Math.round(r.duration_ms))), Object.assign(document.createElement('small'), { textContent: 'ms' }));
  const kept = r.review?.unprotected_detections || 0;
  const method = r.profile === 'banking' ? 'Análise bancária no navegador' : r.mode === 'hybrid' ? 'Regras + IA em português' : 'Regras e validação';
  $('result-subtitle').textContent = method;
  $('findings-list').replaceChildren();
  for (const [type, count] of Object.entries(r.by_type)) {
    const row = document.createElement('div'); row.className = 'finding-row'; row.append(Object.assign(document.createElement('span'), { textContent: TYPES[type] }), Object.assign(document.createElement('b'), { textContent: String(count) })); $('findings-list').append(row);
  }
  if (!r.total) $('findings-list').textContent = analysisResult.findings.length ? 'As detecções foram desmarcadas na revisão.' : 'Nenhuma ocorrência encontrada. Você pode proteger um trecho adicional na revisão abaixo.';
  $('review-warning').hidden = !kept;
  $('review-warning').textContent = kept ? `${kept} ${kept === 1 ? 'ocorrência ficará visível' : 'ocorrências ficarão visíveis'} no arquivo por sua escolha. Confira antes de baixar.` : '';
  const detected = analysisResult.findings.length;
  $('review-count').textContent = `${detected} ocorrência${detected === 1 ? '' : 's'} para revisar`;
  showPreview(previewMode);
  if (scroll) {
    $('results-title').focus({ preventScroll: true });
    $('results').scrollIntoView({ block: 'start' });
  }
}

function updateReviewed({ exclusions = excluded, terms = manualTerms, columns = protectedColumns } = {}) {
  try {
    const reviewed = applyReview(analysisResult, { excluded: exclusions, manualTerms: terms, protectedColumns: columns });
    excluded = exclusions;
    manualTerms = terms;
    protectedColumns = columns;
    result = reviewed;
    reviewError();
    render({ scroll: false }); renderManualTerms(); return true;
  } catch (e) { reviewError(e.message); return false; }
}

function changeProtectedColumns(columns) {
  if (!analysisResult?.delimiter) return false;
  if (!updateReviewed({ columns })) {
    toast($('review-error').textContent);
    return false;
  }
  renderReviewList();
  return true;
}

function initializeReviewFilters() {
  const categories = [...new Set(analysisResult.findings.map((finding) => finding.type))];
  categories.sort((a, b) => TYPES[a].localeCompare(TYPES[b], 'pt-BR'));
  $('review-category').replaceChildren(new Option('Todas', ''), ...categories.map((type) => new Option(TYPES[type], type)));
  $('review-priority').value = '';
  $('review-filters').hidden = categories.length === 0;
}

function openCellReview(unit) {
  reviewUnit = unit;
  $('review-category').value = '';
  $('review-priority').value = '';
  reviewPage = 0;
  $('review-panel').open = true;
  renderReviewList();
  $('review-list').querySelector('input:not(:disabled), button')?.focus({ preventScroll: true });
  $('review-panel').scrollIntoView({ block: 'start' });
}

function renderReviewList() {
  const list = $('review-list'); list.replaceChildren();
  const all = analysisResult.findings;
  const category = $('review-category').value;
  const priority = $('review-priority').value;
  const cell = analysisResult.units[reviewUnit];
  const filtered = category || priority || cell;
  const entries = all.filter((f) => (!category || f.type === category)
    && (!priority || f.risk === priority) && (!cell || f.unit === reviewUnit));
  $('review-cell-filter').hidden = !cell;
  $('review-cell-label').textContent = cell ? `Linha ${cell.row} · coluna ${cell.column}` : '';
  $('review-match-count').hidden = !filtered;
  $('review-match-count').textContent = filtered ? `${entries.length} de ${all.length} ocorrências` : '';
  const pages = Math.max(1, Math.ceil(entries.length / REVIEW_PAGE_SIZE));
  reviewPage = Math.max(0, Math.min(reviewPage, pages - 1));
  const fragment = document.createDocumentFragment();
  entries.slice(reviewPage * REVIEW_PAGE_SIZE, (reviewPage + 1) * REVIEW_PAGE_SIZE).forEach((f, index) => {
    const key = findingKey(f), row = document.createElement('div'); row.className = 'review-item';
    const toggle = document.createElement('label'); toggle.className = 'review-toggle';
    const coveredByColumn = f.row > 1 && protectedColumns.has(f.column);
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = coveredByColumn || !excluded.has(key);
    checkbox.disabled = coveredByColumn;
    checkbox.dataset.finding = key; checkbox.setAttribute('aria-label', `Proteger ${TYPES[f.type]}, ocorrência ${reviewPage * REVIEW_PAGE_SIZE + index + 1}`);
    checkbox.onchange = () => {
      const next = new Set(excluded); if (checkbox.checked) next.delete(key); else next.add(key);
      if (!updateReviewed({ exclusions: next })) checkbox.checked = !checkbox.checked;
    };
    const content = document.createElement('span'); content.className = 'review-item-content';
    const meta = document.createElement('span'); meta.className = 'review-meta';
    meta.textContent = `${TYPES[f.type]} · ${f.validation}${f.row ? ` · linha ${f.row}, coluna ${f.column}` : ''}`;
    if (coveredByColumn) meta.textContent += ' · protegida pela coluna';
    const value = document.createElement('span'); value.className = 'review-value';
    const original = analysisResult.units[f.unit].text.slice(f.start, f.end);
    value.textContent = original.length > 100 ? `${original.slice(0, 100)}…` : original;
    content.append(meta, value);
    toggle.append(checkbox, content);
    row.append(toggle);
    if (f.row) {
      const locate = document.createElement('button');
      locate.type = 'button';
      locate.className = 'text-button';
      locate.textContent = 'Ver célula';
      locate.setAttribute('aria-label', `Ver linha ${f.row}, coluna ${f.column}`);
      locate.onclick = () => csvPreview.reveal(f.row, f.column);
      row.append(locate);
    }
    fragment.append(row);
  });
  if (!entries.length) fragment.append(document.createTextNode(all.length
    ? 'Nenhuma ocorrência corresponde aos filtros selecionados.'
    : 'Use o campo abaixo para proteger um trecho adicional.'));
  list.append(fragment); $('review-page').textContent = `Página ${reviewPage + 1} de ${pages}`;
  $('review-prev').disabled = reviewPage === 0; $('review-next').disabled = reviewPage === pages - 1;
  $('review-pagination').hidden = pages === 1;
}

function renderManualTerms() {
  $('manual-terms').replaceChildren();
  for (const term of manualTerms) {
    const chip = document.createElement('span'); chip.className = 'manual-chip';
    const value = document.createElement('span'); value.textContent = term;
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '×';
    remove.setAttribute('aria-label', `Remover trecho adicional: ${term}`);
    remove.onclick = () => updateReviewed({ terms: manualTerms.filter((t) => t !== term) });
    chip.append(value, remove); $('manual-terms').append(chip);
  }
}
async function analyze() {
  if ($('analyze').disabled) return;
  invalidate(); const token = revision;
  const input = tab === 'text' ? $('text').value : source;
  if (!input.trim()) { error('Adicione um arquivo, cole um texto ou use o exemplo fictício.'); return; }
  const controller = new AbortController(); activeRequest = controller;
  busy = true;
  updateActions();
  try {
    const profile = selectedProfile();
    const mode = profile === 'banking' ? 'rules' : $('mode').value;
    const ner = mode === 'hybrid' ? createNerClient({ signal: controller.signal }) : undefined;
    const format = tab === 'file' && /\.csv$/i.test(fileName) ? 'csv' : 'txt';
    await new Promise(requestAnimationFrame); controller.signal.throwIfAborted();
    const output = await analyzeDocument(input, { mode, profile, format, protectCNPJ: $('protect-cnpj').checked, ner });
    if (token !== revision || controller.signal.aborted) return;
    analysisResult = { ...output, input, fileName: tab === 'text' ? 'conteudo.txt' : fileName };
    result = applyReview(analysisResult);
    initializeReviewFilters();
    render();
    renderReviewList();
    renderManualTerms();
  } catch (e) { if (token === revision && !controller.signal.aborted) error(e.message || 'Não foi possível concluir a análise.'); }
  finally {
    busy = false;
    activeRequest = null;
    updateActions();
  }
}
function download(content, name, type) {
  const url = URL.createObjectURL(new Blob([content], { type })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function clear() {
  fileRevision++;
  readingFile = false;
  invalidate();
  source = '';
  fileName = 'conteudo.txt';
  $('file').value = '';
  $('text').value = '';
  $('char-count').textContent = '0 caracteres';
  showFileStatus();
  updateActions();
  $(tab === 'text' ? 'text' : 'file').focus({ preventScroll: true });
}
$('tab-file').onclick = () => setTab('file'); $('tab-text').onclick = () => setTab('text');
$('input-tabs').onkeydown = (event) => {
  if (busy) return;
  const opposite = tab === 'file' ? 'text' : 'file';
  const next = { ArrowLeft: opposite, ArrowRight: opposite, Home: 'file', End: 'text' }[event.key];
  if (!next) return;
  event.preventDefault();
  setTab(next);
  $(`tab-${next}`).focus();
};
$('file').onchange = (e) => readFile(e.target.files[0]);
$('text').oninput = () => {
  invalidate();
  $('char-count').textContent = `${$('text').value.length.toLocaleString('pt-BR')} caracteres`;
  updateActions();
};
$('example').onclick = demo; $('analyze').onclick = analyze; $('clear').onclick = clear;
$('cancel').onclick = () => { if (busy) { invalidate(); toast('Análise cancelada. Nenhum novo resultado foi aplicado.'); } };
$('review-prev').onclick = () => { reviewPage--; renderReviewList(); };
$('review-next').onclick = () => { reviewPage++; renderReviewList(); };
$('review-filter-fields').onchange = () => { reviewPage = 0; renderReviewList(); };
$('review-clear-cell').onclick = () => {
  reviewUnit = null;
  reviewPage = 0;
  renderReviewList();
  $('review-category').focus({ preventScroll: true });
};
$('review-restore').onclick = () => { if (updateReviewed({ exclusions: new Set() })) renderReviewList(); };
$('manual-form').onsubmit = (event) => {
  event.preventDefault(); if (!analysisResult) return;
  const term = $('manual-term').value.trim();
  if (!term) { reviewError('Digite o trecho que deseja proteger.'); return; }
  if (manualTerms.includes(term)) { reviewError('Esse trecho já foi adicionado.'); return; }
  if (!analysisResult.units.some((u) => u.text.includes(term))) { reviewError('Nenhuma correspondência exata foi encontrada. Confira maiúsculas, acentos e espaços.'); return; }
  if (updateReviewed({ terms: [...manualTerms, term] })) { $('manual-term').value = ''; toast('Trecho adicional protegido em todas as correspondências exatas.'); }
};
for (const view of Object.keys(previewNotes)) {
  $(`view-${view}`).onclick = () => showPreview(view);
}
function updateAnalysisControls() {
  const mode = $('mode').value;
  const banking = selectedProfile() === 'banking';
  const hybrid = !banking && mode === 'hybrid';
  $('analysis-title').textContent = banking ? 'Proteja dados bancários' : 'Proteja dados em documentos';
  $('analysis-intro').textContent = banking
    ? 'Mascare dados de contas e pagamentos em TXT e CSV. A análise acontece no navegador.'
    : 'Revise dados pessoais e bancários em textos e planilhas antes de compartilhar.';
  $('example').textContent = banking ? 'Usar exemplo bancário' : 'Usar exemplo fictício';
  $('coverage-title').textContent = banking ? 'Campos bancários' : 'Cobertura da análise';
  $('general-coverage').hidden = banking;
  $('banking-coverage').hidden = !banking;
  $('method-settings').hidden = banking;
  $('mode-note').textContent = methodNotes[mode];
  $('model-status-row').hidden = banking;
  $('cnpj-note').textContent = banking ? 'Aplica-se ao CNPJ fora do campo de chave Pix' : 'Política adicional para dados de empresas';
  $('privacy-caption').textContent = hybrid ? 'O texto é enviado ao servidor para análise em memória, sem armazenamento pela aplicação.' : 'O conteúdo fica na memória deste navegador.';
  $('analysis-location').textContent = hybrid ? 'Análise no servidor' : 'Processamento no navegador';
}
$('mode').onchange = () => {
  invalidate();
  updateAnalysisControls();
};
$('profile-picker').onchange = () => {
  // Returning to the general profile starts with local analysis.
  $('mode').value = 'rules';
  invalidate();
  updateAnalysisControls();
  const url = new URL(location.href);
  if (selectedProfile() === 'banking') url.searchParams.set('perfil', 'bancario');
  else url.searchParams.delete('perfil');
  history.replaceState(history.state, '', url);
};
$('protect-cnpj').onchange = invalidate;
$('copy').onclick = async () => { if (!result) return; try { await navigator.clipboard.writeText(result.protectedText); toast('Conteúdo protegido copiado.'); } catch { toast('Use o download para salvar o conteúdo.'); } };
$('download').onclick = () => {
  if (!result) return;
  const { format, profile } = result.report;
  const baseName = profile === 'banking' ? 'documento-bancario' : result.fileName.replace(/\.(txt|csv)$/i, '');
  const content = (format === 'csv' ? '\uFEFF' : '') + result.protectedText;
  download(content, `${baseName}-protegido.${format}`, 'text/plain;charset=utf-8');
};
$('download-report').onclick = () => { if (result) download(JSON.stringify(reportForDownload(result), null, 2), 'relatorio-escudo.json', 'application/json'); };
for (const event of ['dragenter', 'dragover']) $('dropzone').addEventListener(event, (e) => { e.preventDefault(); $('dropzone').classList.add('dragging'); });
for (const event of ['dragleave', 'drop']) $('dropzone').addEventListener(event, (e) => { e.preventDefault(); $('dropzone').classList.remove('dragging'); if (event === 'drop') readFile(e.dataTransfer.files[0]); });
const dialog = $('info-dialog');
$('close-dialog').onclick = () => dialog.close(); dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
$('nav-analyze').onclick = () => window.scrollTo({ top: 0 });
$('nav-how').onclick = () => { $('dialog-content').innerHTML = '<h2 id="dialog-title">Como funciona</h2><ol><li>Escolha Geral ou Bancário no topo e adicione um TXT, um CSV ou um texto. O perfil bancário reconhece campos como Agência, Conta, Chave Pix e CVV no navegador.</li><li>Analise e confira a prévia. No perfil geral, Regras + IA envia o texto ao servidor para identificar nomes e localidades. A aplicação não armazena os documentos.</li><li>Ajuste a proteção e baixe o arquivo protegido. O relatório JSON inclui contagens e categorias.</li></ol>'; dialog.showModal(); };
$('nav-project').onclick = () => { $('dialog-content').innerHTML = '<h2 id="dialog-title">Sobre o Escudo LGPD</h2><p>Projeto de Ciberproteção · Grupo G</p><p>Lucas Nathan de Moraes Gomes<br>Marcos Antonio Barata Gomes<br>Maria Clara Lopes Dantas</p><p>Protótipo acadêmico de apoio à revisão de privacidade. O mascaramento reduz a exposição dos trechos detectados.</p><p>Áreas relacionadas no CyBOK incluem Privacy &amp; Online Rights e Law &amp; Regulation.</p>'; dialog.showModal(); };
async function checkModel() {
  // Probe the same origin on local and hosted deployments; static-only copies keep rules available.
  $('retry-model').disabled = true; $('model-status').textContent = 'Verificando disponibilidade da IA…';
  try {
    const response = await fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(); const data = await response.json();
    if (data.model_version) {
      $('hybrid-option').disabled = false;
      // Do not change a method the user has already selected while health was loading.
      $('hybrid-option').textContent = 'Regras + IA em português';
      $('ner-coverage').textContent = 'Modelo em português disponível';
      $('model-status').textContent = 'IA em português disponível.'; $('retry-model').hidden = true;
    } else throw new Error();
  } catch {
    $('hybrid-option').disabled = true;
    $('model-status').textContent = 'A IA está indisponível no momento. O método de regras continua disponível.';
    $('retry-model').hidden = false;
  } finally { $('retry-model').disabled = false; }
}
$('retry-model').onclick = checkModel;
const initialProfile = new URL(location.href).searchParams.get('perfil') === 'bancario' ? 'banking' : 'general';
$('profile-' + initialProfile).checked = true;
updateAnalysisControls();
checkModel();
