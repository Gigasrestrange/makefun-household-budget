// Debt payoff planner: the household's debts, an extra monthly payment, snowball against avalanche
// against minimums only, the debt-free date, interest paid and a chart of the balance falling.
import { addRecord, changeState, getState, removeRecord, updateRecord } from '../core/store.js';
import { simulatePayoff } from '../core/debt-payoff-math.js';
import { addMonths, currentMonth, formatAxisMoney, formatDuration, formatMoney, formatWholeMoney, shortMonthYear } from '../core/money.js';
import { axisChart } from '../core/charts.js';
import { escapeHtml, icon, openFormDialog, showToast } from '../core/ui.js';

const STRATEGY = {
  snowball: { name: 'Snowball', blurb: 'Smallest balance first — quick wins keep you going.' },
  avalanche: { name: 'Avalanche', blurb: 'Highest interest rate first — the least interest paid.' },
};

function openDebtForm(debt) {
  openFormDialog({
    title: debt ? `Edit ${debt.name}` : 'Add a debt',
    fields: [
      { name: 'name', label: 'Name of the debt' },
      { name: 'balance', label: 'Balance owed today', type: 'money' },
      { name: 'apr', label: 'Interest rate (APR, % a year)', type: 'number', min: 0, max: 99, step: 0.1 },
      { name: 'min', label: 'Minimum payment each month', type: 'money' },
    ],
    values: debt || { apr: 9.9 },
    onSubmit(values) {
      if (!values.name) return 'Give the debt a name.';
      if (!(values.balance > 0) || !(values.min > 0)) return 'Balance and minimum payment must be above zero.';
      if (isNaN(values.apr) || values.apr < 0) return 'Enter the yearly interest rate, 0 or more.';
      if (values.min <= (values.balance * values.apr) / 1200) return 'That minimum does not cover the monthly interest, so the debt would never shrink.';
      if (debt) updateRecord('debts', debt.id, values);
      else addRecord('debts', values);
      showToast(debt ? 'Debt updated.' : `${values.name} added to the plan.`);
    },
  });
}

const monthsText = formatDuration;
const freeMonth = (plan) => shortMonthYear(addMonths(currentMonth(), plan.months));

export function renderDebtPayoff(el) {
  const state = getState();
  const { strategy, extra } = state.payoff;
  const debts = state.debts;
  const owed = debts.reduce((sum, d) => sum + d.balance, 0);
  const minimums = debts.reduce((sum, d) => sum + d.min, 0);
  const plans = { snowball: simulatePayoff(debts, 'snowball', extra), avalanche: simulatePayoff(debts, 'avalanche', extra), minimum: simulatePayoff(debts, 'minimum') };
  const chosen = plans[strategy];
  const other = strategy === 'snowball' ? 'avalanche' : 'snowball';
  const interestGap = plans[other].interest - chosen.interest;
  const figure = (label, value, note, tone = '') => `<article class="kpi ${tone}"><h2>${label}</h2><p class="figure">${value}</p><p class="note">${note}</p></article>`;

  const length = plans.minimum.months + 1;
  const months = Array.from({ length }, (_, i) => addMonths(currentMonth(), i));
  const line = (plan) => months.map((_, i) => plan.balances[i] ?? null);
  const chart = axisChart({
    title: 'Total debt remaining under each plan',
    labels: months.map((m) => (m.endsWith('-01') ? m.slice(0, 4) : '')),
    tipLabels: months.map(shortMonthYear),
    series: [
      { name: `Avalanche + ${formatWholeMoney(extra)}/mo`, color: 'var(--good)', type: 'line', values: line(plans.avalanche), endLabel: strategy === 'avalanche' ? `Debt-free ${freeMonth(chosen)}` : '' },
      { name: `Snowball + ${formatWholeMoney(extra)}/mo`, color: 'var(--accent)', type: 'line', values: line(plans.snowball), dashed: true, endLabel: strategy === 'snowball' ? `Debt-free ${freeMonth(chosen)}` : '' },
      { name: 'Minimum payments only', color: 'var(--muted)', type: 'line', values: line(plans.minimum), endLabel: `Minimums: ${freeMonth(plans.minimum)}` },
    ],
    formatValue: formatWholeMoney,
    formatAxis: formatAxisMoney,
    yLabel: 'Total owed, US dollars',
    height: 330,
    everyLabel: true,
  });
  const result = (key, label) => {
    const p = plans[key];
    return `<div class="result${key === strategy ? ' best' : ''}"><small>${label}</small><p class="figure">${freeMonth(p)}</p><small>${monthsText(p.months)} · ${formatWholeMoney(p.interest)} interest</small></div>`;
  };
  const rows = debts
    .map((d) => {
      const cleared = chosen.order.find((o) => o.id === d.id);
      const name = escapeHtml(d.name);
      return `<tr><td><b>${name}</b></td><td class="num">${formatMoney(d.balance)}</td><td class="num">${d.apr.toFixed(1)}%</td><td class="num hide-sm">${formatMoney(d.min)}</td><td class="hide-sm">${cleared ? shortMonthYear(addMonths(currentMonth(), cleared.month)) : '—'}</td>
        <td class="tools"><button type="button" class="icon-btn" style="display:inline-grid" data-edit="${d.id}" aria-label="Edit ${name}">${icon('edit', 17)}</button><button type="button" class="icon-btn" style="display:inline-grid" data-delete="${d.id}" aria-label="Delete ${name}">${icon('trash', 17)}</button></td></tr>`;
    })
    .join('');
  const order = chosen.order.map((o) => `<li><span class="grow"><b>${escapeHtml(o.name)}</b><small style="display:block">cleared ${shortMonthYear(addMonths(currentMonth(), o.month))} · month ${o.month}</small></span></li>`).join('');

  el.innerHTML = debts.length
    ? `<section class="kpis" aria-label="Debt in figures">
      ${figure('Total owed', formatWholeMoney(owed), `${debts.length} debts · ${formatWholeMoney(minimums)} minimums a month`)}
      ${figure('Debt-free', freeMonth(chosen), `${monthsText(chosen.months)} with ${STRATEGY[strategy].name.toLowerCase()}`, 'hero')}
      ${figure('Interest to pay', formatWholeMoney(chosen.interest), `${formatWholeMoney(plans.minimum.interest - chosen.interest)} less than minimums only`)}
      ${figure('Time saved', monthsText(Math.max(0, plans.minimum.months - chosen.months)), `sooner than ${freeMonth(plans.minimum)}`)}
    </section>
    <div class="grid split">
      <section class="card"><header><h2>Your plan</h2></header>
        <fieldset style="border:0;padding:0;margin:0 0 12px"><legend class="label" style="margin-bottom:6px">Payoff method</legend>
          <div class="seg">${Object.entries(STRATEGY).map(([key, s]) => `<label><input type="radio" name="strategy" id="strategy-${key}" value="${key}"${key === strategy ? ' checked' : ''}>${s.name}</label>`).join('')}</div>
          <p class="foot" style="margin-top:6px">${STRATEGY[strategy].blurb}</p></fieldset>
        <div class="field"><label for="extra-payment">Extra payment each month, on top of ${formatWholeMoney(minimums)} minimums</label>
          <div class="slider-row" style="grid-template-columns:minmax(0,1fr) 84px"><input type="range" id="extra-payment" min="0" max="1000" step="25" value="${extra / 100}"><output for="extra-payment" id="extra-output">${formatWholeMoney(extra)}</output></div></div>
        <div class="grid halves" style="gap:8px">${result('avalanche', 'Avalanche')}${result('snowball', 'Snowball')}</div>
        <p class="foot">${interestGap === 0 ? 'Both methods cost the same interest with these debts.' : interestGap > 0 ? `${STRATEGY[strategy].name} saves <b>${formatWholeMoney(interestGap)}</b> in interest against ${STRATEGY[other].name.toLowerCase()}.` : `${STRATEGY[other].name} would save <b>${formatWholeMoney(-interestGap)}</b> in interest.`} Minimums only: debt-free ${freeMonth(plans.minimum)}, ${formatWholeMoney(plans.minimum.interest)} interest.</p>
        <h3 style="margin:12px 0 8px">Order of attack</h3><ol class="steps">${order}</ol>
      </section>
      <section class="card"><header><h2>Balance falling to zero</h2></header>${chart}</section>
    </div>
    <section class="card"><header><h2>Debts</h2><button type="button" class="btn small primary" id="add-debt">${icon('plus', 16)} Add debt</button></header>
      <div class="table-wrap"><table class="table"><thead><tr><th>Debt</th><th class="num">Balance</th><th class="num">APR</th><th class="num hide-sm">Minimum</th><th class="hide-sm">Cleared</th><th><span class="skip">Actions</span></th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td>Total</td><td class="num">${formatMoney(owed)}</td><td></td><td class="num hide-sm">${formatMoney(minimums)}</td><td class="hide-sm">${freeMonth(chosen)}</td><td></td></tr></tfoot></table></div>
      <p class="foot">The minimums match the debt payments in <a href="#/bills">Bills</a>. Interest is added monthly at APR ÷ 12.</p></section>`
    : `<section class="card"><h2>No debts — nothing to pay off</h2><p class="empty">Add a loan or card to plan its payoff.</p><button type="button" class="btn primary" id="add-debt">${icon('plus', 16)} Add debt</button></section>`;

  el.querySelector('#add-debt').onclick = () => openDebtForm(null);
  el.onchange = (event) => {
    if (event.target.name === 'strategy') changeState((s) => (s.payoff.strategy = event.target.value));
    if (event.target.id === 'extra-payment') changeState((s) => (s.payoff.extra = Math.round(event.target.value * 100)));
  };
  el.oninput = (event) => {
    if (event.target.id === 'extra-payment') el.querySelector('#extra-output').textContent = formatWholeMoney(event.target.value * 100);
  };
  el.onclick = (event) => {
    const button = event.target.closest('button');
    const debt = button && debts.find((d) => d.id === (button.dataset.edit || button.dataset.delete));
    if (!debt) return;
    if (button.dataset.edit) openDebtForm(debt);
    else showToast(`${debt.name} removed from the plan.`, removeRecord('debts', debt.id));
  };
}
