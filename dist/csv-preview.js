import { mask, neutralizeCSVFormula } from './core.js';

const ROWS_PER_PAGE = 20;
const COLUMNS_PER_PAGE = 8;

export function createCSVPreview(root, { onReviewCell, onChangeColumns }) {
  const get = (id) => root.querySelector('#' + id);
  const scroller = get('csv-scroll');
  const originalScroller = get('csv-original-scroll');
  const table = get('csv-table');
  const originalTable = get('csv-original-table');
  const head = table.tHead;
  const wideScreen = window.matchMedia('(min-width: 721px)');
  let analysis = null, result = null, view = 'protected';
  let rowPage = 0, columnPage = 0;
  let detectedUnits = new Set(), protectedFindings = new Map();
  let selectedColumns = new Set();

  const columnCount = () => result.report.rows ? result.units.length / result.report.rows : 0;
  const unitIndex = (row, column) => (row - 1) * columnCount() + column - 1;

  function clearTable(destination) {
    destination.tHead.replaceChildren();
    destination.tBodies[0].replaceChildren();
  }

  function reset() {
    analysis = null;
    result = null;
    view = 'protected';
    rowPage = 0;
    columnPage = 0;
    detectedUnits.clear();
    protectedFindings.clear();
    selectedColumns.clear();
    clearTable(table);
    clearTable(originalTable);
    get('csv-original-pane').hidden = true;
    root.hidden = true;
  }

  function makeColumnToggle(column) {
    const label = document.createElement('label');
    label.className = 'csv-column-toggle';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.dataset.protectColumn = column;
    input.checked = selectedColumns.has(column);
    input.setAttribute('aria-label', 'Proteger coluna ' + column);
    input.onchange = () => {
      const next = new Set(selectedColumns);
      if (input.checked) next.add(column);
      else next.delete(column);
      if (onChangeColumns(next)) {
        head.querySelector(`input[data-protect-column="${column}"]`)?.focus({ preventScroll: true });
      } else {
        input.checked = selectedColumns.has(column);
      }
    };
    label.append(input, document.createTextNode('Proteger'));
    return label;
  }

  function makeCell(row, column, { original, columnToggles }) {
    const index = unitIndex(row, column);
    const unit = result.units[index];
    const findings = protectedFindings.get(index) || [];
    const cell = document.createElement(row === 1 ? 'th' : 'td');
    if (row === 1) cell.scope = 'col';
    if (findings.length) cell.classList.add('csv-cell-protected');
    const value = original ? unit.text : neutralizeCSVFormula(mask(unit.text, findings));
    const label = value || (row === 1 ? 'Coluna ' + column : '—');
    const canReview = detectedUnits.has(index);
    const content = document.createElement(canReview ? 'button' : 'span');
    content.className = 'csv-cell-value';
    content.textContent = label;
    if (canReview) {
      content.type = 'button';
      content.dataset.unit = index;
      content.onclick = () => onReviewCell(index);
      const description = document.createElement('span');
      description.className = 'sr-only';
      description.textContent = '. Revisar linha ' + row + ', coluna ' + column;
      content.append(description);
    }
    cell.append(content);
    if (row === 1) {
      cell.classList.toggle('csv-column-selected', selectedColumns.has(column));
      if (columnToggles) cell.append(makeColumnToggle(column));
    } else if (selectedColumns.has(column)) {
      cell.classList.add('csv-cell-column-mask');
    }
    return cell;
  }

  function renderTable(destination, { firstRow, lastRow, firstColumn, lastColumn }) {
    const options = { original: destination === originalTable || view === 'original', columnToggles: destination === table };
    const header = document.createElement('tr');
    const rowHeading = document.createElement('th');
    rowHeading.scope = 'col';
    rowHeading.className = 'csv-line-number';
    rowHeading.textContent = 'Linha 1';
    header.append(rowHeading);
    for (let column = firstColumn; column <= lastColumn; column++) header.append(makeCell(1, column, options));
    destination.tHead.replaceChildren(header);

    const fragment = document.createDocumentFragment();
    for (let row = firstRow; row <= lastRow; row++) {
      const line = document.createElement('tr');
      const number = document.createElement('th');
      number.scope = 'row';
      number.className = 'csv-line-number';
      number.textContent = String(row);
      line.append(number);
      for (let column = firstColumn; column <= lastColumn; column++) line.append(makeCell(row, column, options));
      fragment.append(line);
    }
    destination.tBodies[0].replaceChildren(fragment);
  }

  function alignRows() {
    if (view !== 'compare') return;
    const pairs = Array.from(originalTable.rows, (row, index) => [row, table.rows[index]]);
    for (const [left, right] of pairs) {
      left.style.height = '';
      right.style.height = '';
    }
    if (!wideScreen.matches) return;
    const heights = pairs.map(([left, right]) => Math.max(left.offsetHeight, right.offsetHeight));
    pairs.forEach(([left, right], index) => {
      left.style.height = right.style.height = heights[index] + 'px';
    });
  }

  function renderTables() {
    const rows = result.report.rows;
    const columns = columnCount();
    const firstRow = rowPage * ROWS_PER_PAGE + 2;
    const lastRow = Math.min(rows, firstRow + ROWS_PER_PAGE - 1);
    const firstColumn = columnPage * COLUMNS_PER_PAGE + 1;
    const lastColumn = Math.min(columns, firstColumn + COLUMNS_PER_PAGE - 1);
    const range = { firstRow, lastRow, firstColumn, lastColumn };
    renderTable(table, range);
    if (view === 'compare') {
      renderTable(originalTable, range);
      alignRows();
    }

    get('csv-row-pagination').hidden = rows <= ROWS_PER_PAGE + 1;
    get('csv-column-pagination').hidden = columns <= COLUMNS_PER_PAGE;
    get('csv-row-range').textContent = `Linhas ${firstRow}–${lastRow} de ${rows}`;
    get('csv-column-range').textContent = `Colunas ${firstColumn}–${lastColumn} de ${columns}`;
    get('csv-prev-rows').disabled = rowPage === 0;
    get('csv-next-rows').disabled = lastRow >= rows;
    get('csv-prev-columns').disabled = columnPage === 0;
    get('csv-next-columns').disabled = lastColumn >= columns;
  }

  function show(nextAnalysis, nextResult, nextView) {
    if (analysis !== nextAnalysis) {
      reset();
      analysis = nextAnalysis;
      detectedUnits = new Set(analysis.findings.map((finding) => finding.unit));
      scroller.scrollTop = 0;
      scroller.scrollLeft = 0;
    }
    if (result !== nextResult) {
      protectedFindings.clear();
      for (const finding of nextResult.findings) {
        if (!protectedFindings.has(finding.unit)) protectedFindings.set(finding.unit, []);
        protectedFindings.get(finding.unit).push(finding);
      }
      selectedColumns = new Set(nextResult.report.review.protected_columns);
    }
    const comparing = nextView === 'compare';
    const openingComparison = comparing && view !== 'compare';
    result = nextResult;
    view = nextView;
    root.hidden = false;
    get('csv-panes').classList.toggle('is-comparing', comparing);
    get('csv-original-pane').hidden = !comparing;
    get('csv-protected-title').hidden = !comparing;
    scroller.setAttribute('aria-label', view === 'original' ? 'Planilha original' : 'Planilha protegida');
    if (!comparing) clearTable(originalTable);
    get('csv-hint').hidden = detectedUnits.size === 0;
    const columns = selectedColumns.size;
    const cells = result.report.review.column_occurrences;
    get('csv-column-status').textContent = columns
      ? `${columns} ${columns === 1 ? 'coluna' : 'colunas'} · ${cells} ${cells === 1 ? 'célula protegida' : 'células protegidas'}`
      : '';
    get('csv-clear-columns').hidden = columns === 0;
    renderTables();
    if (openingComparison) {
      scroller.scrollTop = 0;
      originalScroller.scrollTop = 0;
      originalScroller.scrollLeft = scroller.scrollLeft;
    }
  }

  function syncScroll(source, target) {
    if (view !== 'compare') return;
    const left = Math.min(source.scrollLeft, target.scrollWidth - target.clientWidth);
    if (target.scrollLeft !== left) target.scrollLeft = left;
    if (wideScreen.matches) {
      const top = Math.min(source.scrollTop, target.scrollHeight - target.clientHeight);
      if (target.scrollTop !== top) target.scrollTop = top;
    }
  }
  scroller.addEventListener('scroll', () => syncScroll(scroller, originalScroller), { passive: true });
  originalScroller.addEventListener('scroll', () => syncScroll(originalScroller, scroller), { passive: true });
  window.addEventListener('resize', alignRows);

  get('csv-clear-columns').onclick = () => {
    if (onChangeColumns(new Set())) head.querySelector('input[data-protect-column]')?.focus({ preventScroll: true });
  };

  for (const [id, move] of [
    ['csv-prev-rows', () => { rowPage--; }],
    ['csv-next-rows', () => { rowPage++; }],
    ['csv-prev-columns', () => { columnPage--; scroller.scrollLeft = 0; originalScroller.scrollLeft = 0; }],
    ['csv-next-columns', () => { columnPage++; scroller.scrollLeft = 0; originalScroller.scrollLeft = 0; }],
  ]) {
    get(id).onclick = () => {
      move();
      renderTables();
      scroller.scrollTop = 0;
      originalScroller.scrollTop = 0;
    };
  }

  function reveal(row, column) {
    rowPage = Math.max(0, Math.floor((row - 2) / ROWS_PER_PAGE));
    columnPage = Math.floor((column - 1) / COLUMNS_PER_PAGE);
    renderTables();
    const button = table.querySelector(`button[data-unit="${unitIndex(row, column)}"]`);
    button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: 'center', inline: 'nearest' });
  }

  return { show, reset, reveal };
}
