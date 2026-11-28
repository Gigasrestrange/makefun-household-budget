// Reports: spending by category month by month, income against spending, top payees, and the
// household's data in and out as CSV (export transactions, export the report, import a file).
import { changeState, getState, newId, resetToSampleHousehold } from '../core/store.js';
import { categoryOf, expenseCategories, latestMonth, monthlyTrend } from '../core/budget-math.js';
import { formatAxisMoney, formatDate, formatMoney, formatPercent, formatWholeMoney, shortMonth, shortMonthYear, todayISO } from '../core/money.js';
import { axisChart } from '../core/charts.js';
import { readTransactionsCsv, toCsv, transactionsToCsv } from '../core/csv.js';
import { categoryBadge, confirmAction, downloadTextFile, escapeHtml, icon, showToast } from '../core/ui.js';

let monthsShown = 6;
const dollars = (cents) => (cents / 100).toFixed(2);

/** The report as rows of cells: one row per category, then totals. Used for the table and the CSV. */
function reportRows(state, months) {
  const rows = expenseCategories(state).map((c) => ({ label: c.name, category: c, values: months.map((m) => m.byCategory[c.id] || 0) }));
  return rows.filter((r) => r.values.some(Boolean)).sort((a, b) => sum(b.values) - sum(a.values));
}
const sum = (values) => values.reduce((a, b) => a + b, 0);

function reportCsv(state, months) {
  const line = (label, values) => [label, ...values.map(dollars), dollars(sum(values)), dollars(Math.round(sum(values) / values.length))];
  return toCsv([
    ['Category', ...months.map((m) => m.month), 'Total', 'Monthly average'],
    ...reportRows(state, months).map((r) => line(r.label, r.values)),
    line('Total spending', months.map((m) => m.spending)),
    line('Income', months.map((m) => m.income)),
    line('Moved to savings goals', months.map((m) => m.saved)),
    line('Left over', months.map((m) => m.left)),
  ]);
}

/** Add the transactions read from a CSV file, with Undo. */
function importCsv(text) {
  const state = getState();
  const read = readTransactionsCsv(state, text);
  if (!read.transactions.length) return showToast(read.problems[0] || (read.skipped ? `Nothing new: all ${read.skipped} rows are already in Larder.` : 'No transactions found in that file.'), null, 'dot');
  const added = read.transactions.map((t) => ({ id: newId('t'), ...t }));
  const ids = new Set(added.map((t) => t.id));
  const categoryIds = new Set(read.newCategories.map((c) => c.id));
  changeState((s) => {
    s.categories.push(...read.newCategories);
    s.transactions.push(...added);
    s.transactions.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  });
  const notes = [`Imported ${added.length} transaction${added.length === 1 ? '' : 's'}`];
  if (read.skipped) notes.push(`${read.skipped} already here`);
  if (read.problems.length) notes.push(`${read.problems.length} row${read.problems.length === 1 ? '' : 's'} could not be read`);
  if (read.newCategories.length) notes.push(`new categor${read.newCategories.length === 1 ? 'y' : 'ies'}: ${read.newCategories.map((c) => c.name).join(', ')}`);
  showToast(notes.join(' · ') + '.', () =>
    changeState((s) => {
      s.transactions = s.transactions.filter((t) => !ids.has(t.id));
      s.categories = s.categories.filter((c) => !categoryIds.has(c.id));
    }),
  );
}

export function renderReports(el) {
  const state = getState();
  // The period ends with the latest month that has entries, whatever today's date is.
  const lastMonth = latestMonth(state);
  const lastEntry = state.transactions.find((t) => t.date.startsWith(lastMonth));
  const months = monthlyTrend(state, lastMonth, monthsShown);
  const rows = reportRows(state, months);
  const totals = { income: sum(months.map((m) => m.income)), spending: sum(months.map((m) => m.spending)), saved: sum(months.map((m) => m.saved)) };
  const kept = totals.income - totals.spending;
  const peak = Math.max(1, ...rows.flatMap((r) => r.values));
  const figure = (label, value, note, tone = '') => `<article class="kpi ${tone}"><h2>${label}</h2><p class="figure">${value}</p><p class="note">${note}</p></article>`;
  const cells = (values, heat) => values.map((v) => `<td class="num"${heat ? ` style="background:color-mix(in srgb, var(--accent) ${Math.round((v / peak) * 38)}%, transparent)"` : ''}>${formatMoney(v)}</td>`).join('') + `<td class="num"><b>${formatMoney(sum(values))}</b></td><td class="num">${formatMoney(Math.round(sum(values) / values.length))}</td>`;

  const payees = {};
  const first = months[0].month;
  for (const t of state.transactions) {
    if (t.date.slice(0, 7) < first || categoryOf(state, t.cat).kind !== 'expense') continue;
    const p = payees[t.payee] || (payees[t.payee] = { payee: t.payee, cat: t.cat, total: 0, count: 0 });
    p.total += t.amount;
    p.count++;
  }
  const topPayees = Object.values(payees).sort((a, b) => b.total - a.total).slice(0, 8);

  el.innerHTML = `
    <section class="card"><div class="toolbar">
      <div class="field"><label for="report-range">Period</label><select id="report-range">${[3, 6, 12].map((n) => `<option value="${n}"${n === monthsShown ? ' selected' : ''}>Last ${n} months</option>`).join('')}</select></div>
      <span class="grow"></span>
      <button type="button" class="btn" id="export-transactions">${icon('download', 16)} Export transactions</button>
      <button type="button" class="btn" id="export-report">${icon('download', 16)} Export report</button>
      <input type="file" id="import-file" accept=".csv,text/csv" class="sr"><label class="btn primary" for="import-file">${icon('upload', 16)} Import CSV</label>
    </div>
    <p class="foot">Import reads a header row with <b>date, payee, amount</b> and optionally <b>category, type, note</b>; rows already in Larder are skipped. <button type="button" class="link" id="csv-template">Download a template</button> · <button type="button" class="link" id="print-report">Print this report</button> · <button type="button" class="link" id="reset-sample">Reset to the sample household</button></p></section>
    <section class="kpis" aria-label="The period in figures">
      ${figure('Income', formatWholeMoney(totals.income), `${shortMonthYear(first)} – ${shortMonthYear(lastMonth)}`)}
      ${figure('Spending', formatWholeMoney(totals.spending), `${formatWholeMoney(totals.spending / monthsShown)} a month on average`)}
      ${figure('Kept', formatWholeMoney(kept), `${formatWholeMoney(totals.saved)} of it moved to goals`, 'hero')}
      ${figure('Savings rate', formatPercent(totals.income ? kept / totals.income : 0), 'income not spent, whole period')}
    </section>
    <div class="grid split">
      <section class="card"><header><h2>Income against spending</h2></header>${axisChart({
        title: `Income and spending, last ${monthsShown} months`,
        labels: months.map((m) => shortMonth(m.month)),
        tipLabels: months.map((m) => shortMonthYear(m.month)),
        series: [
          { name: 'Income', color: 'var(--good)', values: months.map((m) => m.income), latest: formatWholeMoney(months[monthsShown - 1].income) },
          { name: 'Spending', color: 'var(--accent)', values: months.map((m) => m.spending), latest: formatWholeMoney(months[monthsShown - 1].spending) },
          { name: 'Kept', color: 'var(--ink)', type: 'line', values: months.map((m) => m.income - m.spending) },
        ],
        formatValue: formatWholeMoney,
        formatAxis: formatAxisMoney,
        yLabel: 'US dollars',
        height: 300,
      })}</section>
      <section class="card"><header><h2>Where it went most</h2></header><div class="table-wrap"><table class="table"><thead><tr><th>Payee</th><th class="num">Times</th><th class="num">Total</th></tr></thead><tbody>
        ${topPayees.map((p) => `<tr><td>${categoryBadge(categoryOf(state, p.cat))} ${escapeHtml(p.payee)}</td><td class="num">${p.count}</td><td class="num">${formatMoney(p.total)}</td></tr>`).join('')}</tbody></table></div></section>
    </div>
    <section class="card"><header><h2>Spending by category, month by month</h2></header>
      <div class="table-wrap"><table class="table"><thead><tr><th>Category</th>${months.map((m) => `<th class="num">${shortMonth(m.month)}</th>`).join('')}<th class="num">Total</th><th class="num">Average</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td style="white-space:nowrap">${categoryBadge(r.category)} ${escapeHtml(r.label)}</td>${cells(r.values, true)}</tr>`).join('')}</tbody>
      <tfoot><tr><td>Total spending</td>${cells(months.map((m) => m.spending))}</tr><tr><td>Income</td>${cells(months.map((m) => m.income))}</tr><tr><td>Moved to savings goals</td>${cells(months.map((m) => m.saved))}</tr><tr><td>Left over</td>${cells(months.map((m) => m.left))}</tr></tfoot></table></div>
      <p class="foot">Left over = income − total spending − savings goals. Darker cells are the bigger months. ${lastEntry ? `${shortMonthYear(lastMonth)} runs to its latest entry, ${formatDate(lastEntry.date)}.` : ''}</p></section>`;

  const stamp = todayISO();
  el.querySelector('#report-range').onchange = (e) => ((monthsShown = +e.target.value), renderReports(el));
  el.querySelector('#export-transactions').onclick = () => {
    downloadTextFile(`larder-transactions-${stamp}.csv`, transactionsToCsv(state));
    showToast(`Exported ${state.transactions.length} transactions.`);
  };
  el.querySelector('#export-report').onclick = () => {
    downloadTextFile(`larder-report-${monthsShown}-months-${stamp}.csv`, reportCsv(state, months));
    showToast('Report exported.');
  };
  el.querySelector('#csv-template').onclick = () => downloadTextFile('larder-import-template.csv', toCsv([['date', 'payee', 'category', 'type', 'amount', 'note'], [stamp, 'Greenfield Market', 'Groceries', 'expense', '64.20', 'weekly shop'], [stamp, 'Weekend tutoring', 'Other income', 'income', '90.00', '']]));
  el.querySelector('#print-report').onclick = () => print();
  el.querySelector('#reset-sample').onclick = () =>
    confirmAction({
      title: 'Reset to the sample household?',
      text: `This replaces all ${state.transactions.length} transactions, your budgets, bills, goals and debts with the Marlowe family's sample books. You can undo it straight afterwards.`,
      confirmLabel: 'Reset to sample',
      async onConfirm() {
        const backup = structuredClone(state);
        await resetToSampleHousehold();
        showToast('Sample household restored.', () => changeState((s) => Object.assign(s, backup)));
      },
    });
  el.querySelector('#import-file').onchange = async (event) => {
    const file = event.target.files[0];
    if (file) importCsv(await file.text());
    event.target.value = '';
  };
}
