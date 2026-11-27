// Budget planner: a monthly limit for every spending category, progress against it, the plan check
// (income − budgets − planned savings) and tools to add categories or set limits from past spending.
import { changeState, getState, removeRecord, updateRecord, view } from '../core/store.js';
import { categorySpending, monthSummary, plannedSavings, sharesOf, totalBudget, typicalMonth } from '../core/budget-math.js';
import { currentMonth, daysInMonth, formatMoney, formatPercent, formatWholeMoney, monthName, parseMoney, todayISO } from '../core/money.js';
import { ICON_NAMES, categoryBadge, escapeHtml, icon, openFormDialog, progressBar, showToast } from '../core/ui.js';

// The 50/30/20 guide: half of income on needs, 30% on wants, 20% to savings and debt.
const GUIDE = [
  { id: 'need', name: 'Needs', guide: 50, color: 'var(--good)' },
  { id: 'want', name: 'Wants', guide: 30, color: 'var(--accent)' },
  { id: 'future', name: 'Savings & debt', guide: 20, color: 'var(--teal)' },
];

/** How the month's income split between needs, wants and savings & debt, against the guide. */
function fiftyThirtyTwentyHtml(rows, summary) {
  const totals = { need: 0, want: 0, future: summary.saved };
  for (const r of rows) totals[r.category.group || 'want'] += r.spent;
  const amounts = GUIDE.map((g) => totals[g.id]);
  const shares = sharesOf([...amounts, Math.max(0, summary.left)]);
  if (!summary.income) return '';
  return `<section class="card"><header><h2>The 50/30/20 check</h2><small>share of ${formatMoney(summary.income)} income · guide: 50% needs, 30% wants, 20% savings & debt</small></header>
    <div class="split-bar" role="img" aria-label="${GUIDE.map((g, i) => `${g.name} ${shares[i]}%`).join(', ')}, not spent ${shares[3]}%">${GUIDE.map((g, i) => `<span style="width:${shares[i]}%;background:${g.color}"></span>`).join('')}</div>
    <ul class="pointers plain">${GUIDE.map((g, i) => `<li><i style="background:${g.color}"></i><b>${g.name} ${shares[i]}%</b> · ${formatMoney(amounts[i])} · guide ${g.guide}%</li>`).join('')}<li><i style="background:var(--line)"></i><b>Not spent ${shares[3]}%</b> · ${formatMoney(Math.max(0, summary.left))}</li></ul></section>`;
}

const categoryFields = [
  { name: 'name', label: 'Category name' },
  { name: 'limit', label: 'Monthly limit', type: 'money', min: 0 },
  { name: 'group', label: 'Counts as', type: 'select', options: GUIDE.map((g) => ({ value: g.id, label: g.name })) },
  { name: 'color', label: 'Colour', type: 'color' },
  { name: 'icon', label: 'Icon', type: 'select', options: ICON_NAMES.map((n) => ({ value: n, label: n[0].toUpperCase() + n.slice(1) })) },
];

function editCategory(category) {
  openFormDialog({
    title: category ? `Edit ${category.name}` : 'Add a spending category',
    fields: categoryFields,
    values: category || { color: '#6b8f71', icon: 'dot', limit: 10000, group: 'want' },
    onSubmit(values) {
      if (!values.name) return 'Give the category a name.';
      if (isNaN(values.limit) || values.limit < 0) return 'Enter a limit of 0 or more.';
      if (category) updateRecord('categories', category.id, values);
      else changeState((s) => s.categories.splice(s.categories.findIndex((c) => c.kind === 'saving'), 0, { id: 'c-' + Date.now().toString(36), kind: 'expense', ...values }));
      showToast(category ? 'Category updated.' : `${values.name} added to the budget.`);
    },
  });
}

function deleteCategory(category) {
  if (getState().transactions.some((t) => t.cat === category.id)) return showToast(`${category.name} still has transactions — move or delete them first.`);
  showToast(`${category.name} removed.`, removeRecord('categories', category.id));
}

/** Set every limit to the three-month average for its category, rounded up to the next $10. */
function setLimitsFromAverage() {
  const before = getState().categories.map((c) => c.limit);
  const typical = typicalMonth(getState());
  changeState((s) => s.categories.forEach((c) => c.kind === 'expense' && (c.limit = Math.ceil((typical.byCategory[c.id] || 0) / 1000) * 1000)));
  showToast('Limits set from your three-month average.', () => changeState((s) => s.categories.forEach((c, i) => (c.limit = before[i]))));
}

export function renderBudgetPlanner(el) {
  const state = getState();
  const month = view.month;
  const summary = monthSummary(state, month);
  const rows = categorySpending(state, month);
  const budget = totalBudget(state);
  const remaining = budget - summary.spending;
  const savings = plannedSavings(state);
  const unassigned = summary.income - budget - savings;
  const daysLeft = month === currentMonth() ? daysInMonth(month) - +todayISO().slice(8, 10) : 0;
  const overCount = rows.filter((r) => r.limit > 0 && r.spent > r.limit).length;

  const figure = (label, value, note, tone = '') => `<article class="kpi ${tone}"><h2>${label}</h2><p class="figure">${value}</p><p class="note">${note}</p></article>`;
  const list = rows
    .map((r) => {
      const c = r.category;
      return `<li class="plan-row">
        <span>${categoryBadge(c)} <b>${escapeHtml(c.name)}</b></span>
        <span class="wide">${progressBar(r.used, c.name, c.color)}<small>${formatMoney(r.spent)} spent · ${r.limit ? formatPercent(r.used) + ' used' : 'no limit set'}</small></span>
        <span class="num hide-sm ${r.remaining < 0 ? 'over-text' : ''}">${formatPercent(r.used)}</span>
        <span class="money-input"><label for="limit-${c.id}" class="skip">Monthly limit for ${escapeHtml(c.name)}</label><span aria-hidden="true">$</span><input class="limit-input" id="limit-${c.id}" data-limit="${c.id}" type="number" inputmode="decimal" min="0" step="10" value="${r.limit / 100}"></span>
        <span class="num hide-sm ${r.remaining < 0 ? 'over-text' : 'good-text'}">${r.remaining < 0 ? formatWholeMoney(-r.remaining) + ' over' : formatWholeMoney(r.remaining) + ' left'}</span>
        <button type="button" class="icon-btn" data-edit="${c.id}" aria-label="Edit ${escapeHtml(c.name)}">${icon('edit', 18)}</button>
      </li>`;
    })
    .join('');

  el.innerHTML = `
    <section class="kpis" aria-label="Budget for ${monthName(month)}">
      ${figure('Budgeted', formatWholeMoney(budget), `across ${rows.length} categories`)}
      ${figure('Spent', formatWholeMoney(summary.spending), `${formatPercent(budget ? summary.spending / budget : 0)} of the budget`)}
      ${figure(remaining < 0 ? 'Over budget' : 'Remaining', formatWholeMoney(Math.abs(remaining)), daysLeft ? `${formatWholeMoney(Math.max(0, remaining) / daysLeft)} a day for ${daysLeft} days` : monthName(month), remaining < 0 ? 'bad' : 'hero')}
      ${figure('Not yet assigned', formatWholeMoney(unassigned), `income − budgets − savings`, unassigned < 0 ? 'bad' : '')}
    </section>
    <ul class="pointers">
      <li>Plan check for ${monthName(month)}: <b>${formatWholeMoney(summary.income)}</b> income − <b>${formatWholeMoney(budget)}</b> budgets − <b>${formatWholeMoney(savings)}</b> <a href="#/goals">savings goals</a> = <b>${formatWholeMoney(unassigned)}</b> ${unassigned < 0 ? 'short' : 'unassigned'}.</li>
      <li>${overCount ? `${overCount} categor${overCount === 1 ? 'y is' : 'ies are'} over the limit.` : 'No category is over its limit.'}</li>
    </ul>
    ${fiftyThirtyTwentyHtml(rows, summary)}
    <section class="card">
      <header><h2>Limits by category</h2>
        <span class="actions"><button type="button" class="btn small" id="limits-from-average">Use 3-month average</button><button type="button" class="btn small primary" id="add-category">${icon('plus', 16)} Add category</button></span></header>
      <div class="plan-row plan-head hide-sm" aria-hidden="true"><span>Category</span><span>Spent this month</span><span class="num">Used</span><span>Monthly limit</span><span class="num">Left</span><span></span></div>
      <ul>${list}</ul>
      <p class="foot">Change a limit and press Tab or Enter: every page updates at once. Limits repeat each month.</p>
    </section>`;

  el.querySelector('#add-category').onclick = () => editCategory(null);
  el.querySelector('#limits-from-average').onclick = setLimitsFromAverage;
  el.onchange = (event) => {
    const id = event.target.dataset.limit;
    if (!id) return;
    const limit = parseMoney(event.target.value);
    if (isNaN(limit) || limit < 0) return showToast('Enter a limit of 0 or more.');
    updateRecord('categories', id, { limit });
  };
  el.onclick = (event) => {
    const button = event.target.closest('[data-edit]');
    if (!button) return;
    const category = state.categories.find((c) => c.id === button.dataset.edit);
    openCategoryMenu(category);
  };
}

/** Edit dialog with a Delete choice for categories that are no longer needed. */
function openCategoryMenu(category) {
  editCategory(category);
  const actions = document.querySelector('#form-dialog .actions');
  actions.insertAdjacentHTML('afterbegin', `<button type="button" class="btn ghost" id="delete-category" style="margin-right:auto">${icon('trash', 16)} Delete</button>`);
  actions.querySelector('#delete-category').onclick = () => {
    document.getElementById('form-dialog').close();
    deleteCategory(category);
  };
}
