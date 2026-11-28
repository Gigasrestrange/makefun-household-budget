// Savings goals: progress, monthly contribution, the projected month each goal is reached, a chart
// of the road ahead, and "add money", which records a transfer so the balance always adds up.
import { addRecord, getState, removeRecord, updateRecord } from '../core/store.js';
import { goalProgress, plannedSavings } from '../core/budget-math.js';
import { addMonths, currentMonth, formatAxisMoney, formatDuration, formatMoney, formatPercent, formatWholeMoney, shortMonth, shortMonthYear, todayISO } from '../core/money.js';
import { axisChart } from '../core/charts.js';
import { emptyState, escapeHtml, icon, openFormDialog, progressBar, showToast } from '../core/ui.js';

const GOAL_COLORS = ['#1f8a8a', '#d9582e', '#7a5c99', '#e0a526', '#2f7d5b', '#c94f6d'];

function openGoalForm(goal) {
  openFormDialog({
    title: goal ? `Edit ${goal.name}` : 'Start a savings goal',
    fields: [
      { name: 'name', label: 'What are you saving for?' },
      { name: 'note', label: 'Note (optional)', required: false },
      { name: 'target', label: 'Target amount', type: 'money' },
      { name: 'opening', label: 'Already saved before using Larder', type: 'money', min: 0 },
      { name: 'monthly', label: 'Planned contribution each month', type: 'money', min: 0 },
    ],
    values: goal || { opening: 0, monthly: 10000 },
    onSubmit(values) {
      if (!values.name) return 'Give the goal a name.';
      if (!(values.target > 0)) return 'Enter a target above zero.';
      if (isNaN(values.opening) || isNaN(values.monthly) || values.opening < 0 || values.monthly < 0) return 'Amounts cannot be negative.';
      if (goal) updateRecord('goals', goal.id, values);
      else addRecord('goals', values);
      showToast(goal ? 'Goal updated.' : `${values.name} started.`);
    },
  });
}

function openContributionForm(goal) {
  openFormDialog({
    title: `Add money to ${goal.name}`,
    submitLabel: 'Record transfer',
    fields: [
      { name: 'amount', label: 'Amount moved into this goal', type: 'money' },
      { name: 'date', label: 'Date', type: 'date' },
    ],
    values: { amount: goal.monthly || 5000, date: todayISO() },
    onSubmit(values) {
      if (!(values.amount > 0)) return 'Enter an amount above zero.';
      if (!values.date) return 'Pick a date.';
      const saved = addRecord('transactions', { ...values, payee: `Transfer to ${goal.name}`, cat: 'savings', goalId: goal.id });
      showToast(`${formatMoney(values.amount)} added to ${goal.name}.`, () => removeRecord('transactions', saved.id));
    },
  });
}

/** Balances of every goal over the next months at the planned contributions, capped at each target. */
function projectionChart(state, months) {
  const start = currentMonth();
  const labels = Array.from({ length: months + 1 }, (_, i) => addMonths(start, i));
  return axisChart({
    title: `Projected goal balances over the next ${months} months`,
    labels: labels.map((m, i) => (i % 12 === 0 || m.endsWith('-01') ? shortMonthYear(m) : shortMonth(m))),
    tipLabels: labels.map(shortMonthYear),
    series: state.goals.map((g, i) => {
      const saved = goalProgress(state, g).saved;
      return { name: g.name, color: GOAL_COLORS[i % GOAL_COLORS.length], type: 'line', values: labels.map((_, k) => Math.min(g.target, saved + g.monthly * k)) };
    }),
    formatValue: formatWholeMoney,
    formatAxis: formatAxisMoney,
    yLabel: 'Balance, US dollars',
    height: 260,
    wide: true,
  });
}

export function renderSavingsGoals(el) {
  const state = getState();
  const progress = state.goals.map((g) => goalProgress(state, g));
  const saved = progress.reduce((sum, p) => sum + p.saved, 0);
  const target = state.goals.reduce((sum, g) => sum + g.target, 0);
  const monthly = plannedSavings(state);
  const soonest = state.goals.map((g, i) => ({ g, p: progress[i] })).filter((x) => x.p.monthsLeft > 0 && x.p.reachedMonth).sort((a, b) => a.p.monthsLeft - b.p.monthsLeft)[0];
  const figure = (label, value, note, tone = '') => `<article class="kpi ${tone}"><h2>${label}</h2><p class="figure">${value}</p><p class="note">${note}</p></article>`;

  const cards = state.goals
    .map((g, i) => {
      const p = progress[i];
      const name = escapeHtml(g.name);
      const when = p.monthsLeft === 0 ? 'Reached — well done' : p.reachedMonth ? `Reached in <b>${shortMonthYear(p.reachedMonth)}</b> · ${formatDuration(p.monthsLeft)} at ${formatWholeMoney(g.monthly)} a month` : 'Set a monthly contribution to get a date';
      return `<section class="card goal"><header><h2>${name}</h2><span class="pill${p.monthsLeft === 0 ? ' paid' : ''}">${formatPercent(p.ratio)}</span></header>
        ${g.note ? `<small>${escapeHtml(g.note)}</small>` : ''}
        <p><span class="figure">${formatWholeMoney(p.saved)}</span> <small>of ${formatWholeMoney(g.target)} · ${formatWholeMoney(p.remaining)} to go</small></p>
        ${progressBar(p.ratio, g.name, GOAL_COLORS[i % GOAL_COLORS.length])}
        <p style="font-size:13.5px">${when}</p>
        <div class="actions" style="justify-content:flex-start"><button type="button" class="btn small primary" data-add="${g.id}" id="add-${g.id}">${icon('plus', 15)} Add money</button><button type="button" class="btn small" data-edit="${g.id}">${icon('edit', 15)} Edit</button><button type="button" class="btn small ghost" data-delete="${g.id}" aria-label="Delete ${name}">${icon('trash', 15)}</button></div>
      </section>`;
    })
    .join('');

  el.innerHTML = `
    <section class="kpis" aria-label="Savings in figures">
      ${figure('Saved so far', formatWholeMoney(saved), `across ${state.goals.length} goals`, 'hero')}
      ${figure('Still to save', formatWholeMoney(Math.max(0, target - saved)), `${formatPercent(target ? saved / target : 0)} of ${formatWholeMoney(target)}`)}
      ${figure('Planned each month', formatWholeMoney(monthly), 'moved on the 2nd, after payday')}
      ${figure('Next goal reached', soonest ? shortMonthYear(soonest.p.reachedMonth) : '—', soonest ? escapeHtml(soonest.g.name) : 'Add a goal with a monthly amount')}
    </section>
    <div class="grid halves">${cards || emptyState('goals', 'No savings goals yet.', 'Name what you are saving for and Larder works out when you get there.')}</div>
    <p><button type="button" class="btn primary" id="add-goal">${icon('plus', 16)} Start a new goal</button></p>
    ${state.goals.length ? `<section class="card"><header><h2>The road ahead — next 24 months</h2></header>${projectionChart(state, 24)}<p class="foot">Each line climbs by the goal's planned monthly contribution and flattens when the target is reached.</p></section>` : ''}`;

  el.querySelector('#add-goal').onclick = () => openGoalForm(null);
  el.onclick = (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const goal = state.goals.find((g) => g.id === (button.dataset.add || button.dataset.edit || button.dataset.delete));
    if (!goal) return;
    if (button.dataset.add) openContributionForm(goal);
    else if (button.dataset.edit) openGoalForm(goal);
    else showToast(`${goal.name} removed. Its past transfers stay in Transactions.`, removeRecord('goals', goal.id));
  };
}
