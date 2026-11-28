// Transactions: add, edit and delete; search; filter by category and month; sort by any column.
import { addRecord, getState, removeRecord, updateRecord } from '../core/store.js';
import { categoryOf, signedAmount } from '../core/budget-math.js';
import { formatDate, formatMoney, formatSignedMoney, shortMonthYear, todayISO } from '../core/money.js';
import { categoryBadge, emptyState, escapeHtml, icon, openFormDialog, showToast } from '../core/ui.js';

const PAGE_SIZE = 25;
const filters = { search: '', category: '', month: '', sort: 'date', descending: true, shown: PAGE_SIZE };
const COLUMNS = [
  ['date', 'Date', 'hide-sm'],
  ['payee', 'Payee', ''],
  ['category', 'Category', 'hide-sm'],
  ['amount', 'Amount', 'num'],
];

const categoryOptions = (state) => state.categories.map((c) => ({ value: c.id, label: c.name, group: { income: 'Income', expense: 'Spending', saving: 'Savings' }[c.kind] }));

/** The add/edit dialog. Whether money comes in or goes out follows from the category. */
export function openTransactionForm(transaction) {
  const state = getState();
  openFormDialog({
    title: transaction ? 'Edit transaction' : 'Add a transaction',
    submitLabel: transaction ? 'Save changes' : 'Add transaction',
    fields: [
      { name: 'date', label: 'Date', type: 'date' },
      { name: 'payee', label: 'Payee or description' },
      { name: 'cat', label: 'Category', type: 'select', options: categoryOptions(state) },
      { name: 'amount', label: 'Amount', type: 'money' },
      { name: 'note', label: 'Note (optional)', required: false },
    ],
    values: transaction || { date: todayISO(), cat: filters.category || 'groceries' },
    onSubmit(values) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date)) return 'Pick a date.';
      if (!values.payee) return 'Say who was paid, or who paid you.';
      if (!(values.amount > 0)) return 'Enter an amount above zero.';
      if (transaction) updateRecord('transactions', transaction.id, values);
      else addRecord('transactions', values);
      showToast(transaction ? 'Transaction updated.' : `${values.payee} added: ${formatMoney(values.amount)}.`);
    },
  });
}

function filteredTransactions(state) {
  const words = filters.search.toLowerCase().split(/\s+/).filter(Boolean);
  const list = state.transactions.filter((t) => {
    if (filters.category && t.cat !== filters.category) return false;
    if (filters.month && !t.date.startsWith(filters.month)) return false;
    const text = `${t.payee} ${t.note || ''} ${categoryOf(state, t.cat).name} ${formatMoney(t.amount)}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const key = {
    date: (t) => t.date,
    payee: (t) => t.payee.toLowerCase(),
    category: (t) => categoryOf(state, t.cat).name.toLowerCase(),
    amount: (t) => signedAmount(state, t),
  }[filters.sort];
  const direction = filters.descending ? -1 : 1;
  return list.sort((a, b) => (key(a) < key(b) ? -direction : key(a) > key(b) ? direction : a.date < b.date ? 1 : -1));
}

function drawList(el) {
  const state = getState();
  const list = filteredTransactions(state);
  let moneyIn = 0;
  let moneyOut = 0;
  for (const t of list) signedAmount(state, t) > 0 ? (moneyIn += t.amount) : (moneyOut += t.amount);
  const head = COLUMNS.map(([key, label, cls]) => {
    const active = filters.sort === key;
    return `<th class="${cls}" aria-sort="${active ? (filters.descending ? 'descending' : 'ascending') : 'none'}"><button type="button" data-sort="${key}" id="sort-${key}">${label} ${active ? (filters.descending ? '▼' : '▲') : '<span aria-hidden="true" style="opacity:.35">↕</span>'}</button></th>`;
  }).join('');
  const body = list
    .slice(0, filters.shown)
    .map((t) => {
      const c = categoryOf(state, t.cat);
      const income = c.kind === 'income';
      return `<tr><td class="hide-sm">${formatDate(t.date)}<small> ${t.date.slice(0, 4)}</small></td>
        <td><b>${escapeHtml(t.payee)}</b>${t.note ? `<small> · ${escapeHtml(t.note)}</small>` : ''}<small class="only-sm"><br>${formatDate(t.date)} · ${escapeHtml(c.name)}</small></td>
        <td class="hide-sm">${categoryBadge(c)} ${escapeHtml(c.name)}</td>
        <td class="num ${income ? 'in' : ''}">${income ? '+' : '−'}${formatMoney(t.amount)}</td>
        <td class="tools"><button type="button" class="icon-btn" style="display:inline-grid" data-edit="${t.id}" aria-label="Edit ${escapeHtml(t.payee)}, ${formatDate(t.date)}">${icon('edit', 17)}</button><button type="button" class="icon-btn" style="display:inline-grid" data-delete="${t.id}" aria-label="Delete ${escapeHtml(t.payee)}, ${formatDate(t.date)}">${icon('trash', 17)}</button></td></tr>`;
    })
    .join('');
  el.querySelector('#transaction-summary').innerHTML = `<li><b>${list.length}</b> transaction${list.length === 1 ? '' : 's'}</li><li>In <b class="in">${formatMoney(moneyIn)}</b></li><li>Out <b>${formatMoney(moneyOut)}</b></li><li>Net <b>${formatSignedMoney(moneyIn - moneyOut)}</b></li>`;
  el.querySelector('#transaction-list').innerHTML = list.length
    ? `<div class="table-wrap"><table class="table"><caption class="skip">Transactions matching the filters</caption><thead><tr>${head}<th><span class="skip">Actions</span></th></tr></thead><tbody>${body}</tbody></table></div>
       ${list.length > filters.shown ? `<p class="actions" style="justify-content:center;margin-top:10px"><button type="button" class="btn" id="show-more">Show ${Math.min(PAGE_SIZE, list.length - filters.shown)} more of ${list.length - filters.shown}</button></p>` : ''}`
    : emptyState('transactions', 'No transactions match these filters.', 'Clear the search and filters, or add the one you were looking for.', '<button type="button" class="btn small" id="empty-clear">Clear filters</button>');
}

export function renderTransactions(el, query) {
  const state = getState();
  if (query.has('cat') || query.has('month')) {
    filters.category = query.get('cat') || '';
    filters.month = query.get('month') || '';
    filters.search = '';
    filters.shown = PAGE_SIZE;
    query.delete('cat');
    query.delete('month');
  }
  const months = [...new Set(state.transactions.map((t) => t.date.slice(0, 7)))].sort().reverse();
  const option = (value, label, selected) => `<option value="${value}"${selected ? ' selected' : ''}>${escapeHtml(label)}</option>`;
  el.innerHTML = `
    <section class="card">
      <div class="toolbar">
        <div class="field grow"><label for="tx-search">Search</label><input id="tx-search" type="search" placeholder="Payee, note, category or amount" value="${escapeHtml(filters.search)}"></div>
        <div class="field"><label for="tx-category">Category</label><select id="tx-category">${option('', 'All categories', !filters.category)}${state.categories.map((c) => option(c.id, c.name, c.id === filters.category)).join('')}</select></div>
        <div class="field"><label for="tx-month">Month</label><select id="tx-month">${option('', 'All months', !filters.month)}${months.map((m) => option(m, shortMonthYear(m), m === filters.month)).join('')}</select></div>
        <button type="button" class="btn" id="tx-clear">Clear</button>
        <button type="button" class="btn primary" id="tx-add">${icon('plus', 16)} Add transaction</button>
      </div>
      <ul class="pointers" id="transaction-summary" style="margin-top:12px" aria-live="polite"></ul>
    </section>
    <section class="card" aria-label="Transaction list"><div id="transaction-list"></div></section>`;
  drawList(el);

  const refresh = () => {
    filters.shown = PAGE_SIZE;
    drawList(el);
  };
  el.querySelector('#tx-search').oninput = (e) => ((filters.search = e.target.value), refresh());
  el.querySelector('#tx-category').onchange = (e) => ((filters.category = e.target.value), refresh());
  el.querySelector('#tx-month').onchange = (e) => ((filters.month = e.target.value), refresh());
  el.querySelector('#tx-add').onclick = () => openTransactionForm(null);
  el.querySelector('#tx-clear').onclick = () => {
    Object.assign(filters, { search: '', category: '', month: '', sort: 'date', descending: true });
    renderTransactions(el, new URLSearchParams());
  };
  el.onclick = (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const { sort, edit } = button.dataset;
    if (sort) {
      filters.descending = filters.sort === sort ? !filters.descending : sort === 'date' || sort === 'amount';
      filters.sort = sort;
      drawList(el);
      el.querySelector('#sort-' + sort).focus();
    } else if (edit) openTransactionForm(state.transactions.find((t) => t.id === edit));
    else if (button.dataset.delete) {
      const t = state.transactions.find((x) => x.id === button.dataset.delete);
      showToast(`Deleted ${t.payee}, ${formatMoney(t.amount)}.`, removeRecord('transactions', t.id));
    } else if (button.id === 'empty-clear') el.querySelector('#tx-clear').click();
    else if (button.id === 'show-more') {
      filters.shown += PAGE_SIZE;
      drawList(el);
    }
  };
  if (query.has('new')) {
    query.delete('new');
    history.replaceState(null, '', '#/transactions');
    openTransactionForm(null);
  }
}
