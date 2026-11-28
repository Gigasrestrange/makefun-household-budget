// Dashboard: the month at a glance — income, spending, left to spend, savings rate, where the money
// went, the six-month trend, budget check, bills due next, savings goals and the latest transactions.
import { getState, view } from '../core/store.js';
import { categoryOf, categorySpending, daysBetween, goalProgress, monthSummary, monthlyTrend, plannedSavings, totalBudget, upcomingBills } from '../core/budget-math.js';
import { addMonths, formatAxisMoney, formatDate, formatMoney, formatPercent, formatSignedMoney, formatWholeMoney, monthName, monthStatus, shortMonth, shortMonthYear, todayISO } from '../core/money.js';
import { axisChart, donutChart } from '../core/charts.js';
import { categoryBadge, emptyState, escapeHtml, icon, progressBar } from '../core/ui.js';

/** A tiny line of the last six months under a headline figure. */
function sparkline(values, color) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const points = values.map((v, i) => `${(i * 100) / (values.length - 1)},${28 - ((v - min) / (max - min || 1)) * 24}`).join(' ');
  return `<svg class="spark" viewBox="0 -2 100 32" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

function headlineFigure({ label, value, note, tone = '', spark }) {
  return `<article class="kpi ${tone}"><h2>${label}</h2><p class="figure">${value}</p><p class="note">${note}</p>${spark}</article>`;
}

/**
 * The month in plain words: one sentence on where the money stands, then pointers on pace, categories
 * over their limit and the next bill. "So far" and "days to go" are only said of the month we are in.
 */
function monthInWords(state, month, summary, rows) {
  const pointers = [];
  const room = totalBudget(state) - summary.spending;
  const { phase, daysLeft } = monthStatus(month);
  const money = (cents) => `<b>${formatWholeMoney(cents)}</b>`;
  const figures = `${money(summary.spending)} spent of ${money(summary.income)} income, ${money(summary.saved)} moved to savings`;
  const leftOver = summary.left < 0 ? `${money(-summary.left)} short` : `${money(summary.left)} left to spend`;
  const lead =
    phase === 'future'
      ? `${monthName(month)} has not started yet: ${money(totalBudget(state))} is budgeted and ${money(plannedSavings(state))} is planned for savings.`
      : phase === 'past'
        ? `${monthName(month)} closed with ${figures} and ${leftOver}.`
        : `${monthName(month)} so far: ${figures} — ${leftOver} ${daysLeft ? `with ${daysLeft} day${daysLeft === 1 ? '' : 's'} to go` : 'on the last day of the month'}.`;
  if (phase === 'current' && room >= 0 && daysLeft) pointers.push(`${money(room)} of the budget is left — about ${money(room / daysLeft)} a day.`);
  if (phase !== 'future' && room < 0) pointers.push(`Spending is ${money(-room)} over the monthly budget.`);
  const over = rows.filter((r) => r.limit > 0 && r.spent > r.limit);
  if (over.length) pointers.push(over.map((r) => `<a href="#/transactions?cat=${r.category.id}&month=${month}">${escapeHtml(r.category.name)}</a> is <b>${formatWholeMoney(r.spent - r.limit)}</b> over its limit`).join('; ') + '.');
  else if (summary.spending) pointers.push('Every category is inside its limit.');
  const [next] = upcomingBills(state, 1);
  // upcomingBills lists overdue bills first, so say "overdue" rather than "next" when that is what it is.
  if (next) pointers.push(`${next.status === 'overdue' ? 'Overdue' : 'Next bill'}: <a href="#/bills">${escapeHtml(next.bill.name)}</a>, <b>${formatMoney(next.bill.amount)}</b> ${next.status === 'overdue' ? 'was due' : 'on'} ${formatDate(next.due)}.`);
  return `<section class="summary" aria-label="${monthName(month)} in words"><p class="lead">${lead}</p><ul class="pointers">${pointers.map((p) => `<li>${p}</li>`).join('')}</ul></section>`;
}

export function renderDashboard(el) {
  const state = getState();
  const month = view.month;
  const summary = monthSummary(state, month);
  const previous = monthSummary(state, addMonths(month, -1));
  const trend = monthlyTrend(state, month, 6);
  const rows = categorySpending(state, month);
  const budget = totalBudget(state);
  const versus = `vs ${shortMonth(previous.month)}`;
  const kept = summary.income - summary.spending;

  const figures = [
    { label: 'Income', value: formatWholeMoney(summary.income), note: `${formatSignedMoney(summary.income - previous.income)} ${versus}`, spark: sparkline(trend.map((m) => m.income), 'var(--good)') },
    { label: 'Spending', value: formatWholeMoney(summary.spending), note: `${formatPercent(budget ? summary.spending / budget : 0)} of ${formatWholeMoney(budget)} budget`, spark: sparkline(trend.map((m) => m.spending), 'var(--accent)') },
    { label: 'Left to spend', value: formatWholeMoney(summary.left), tone: summary.left < 0 ? 'bad' : 'hero', note: `after ${formatWholeMoney(summary.saved)} moved to savings`, spark: sparkline(trend.map((m) => m.left), 'currentColor') },
    { label: 'Savings rate', value: formatPercent(summary.savingsRate), note: `${formatWholeMoney(kept)} of income kept`, spark: sparkline(trend.map((m) => m.savingsRate * 100), 'var(--teal)') },
  ];

  const spentRows = rows.filter((r) => r.spent > 0).sort((a, b) => b.spent - a.spent);
  const donut = donutChart(
    spentRows.map((r) => ({ name: r.category.name, value: r.spent, color: r.category.color, tip: `${r.category.name}: ${formatMoney(r.spent)} (${r.share}%)` })),
    { title: `Spending by category, ${monthName(month)}`, centerValue: formatMoney(summary.spending), centerLabel: `spent in ${shortMonth(month)}` },
  );
  const legend = spentRows
    .map((r) => `<li><i style="background:${r.category.color}"></i><a href="#/transactions?cat=${r.category.id}&month=${month}">${escapeHtml(r.category.name)}</a><span>${formatMoney(r.spent)}</span><b>${r.share}%</b></li>`)
    .join('');

  const trendChart = axisChart({
    title: 'Income and spending over six months',
    labels: trend.map((m) => shortMonth(m.month)),
    tipLabels: trend.map((m) => shortMonthYear(m.month)),
    series: [
      { name: 'Income', color: 'var(--good)', values: trend.map((m) => m.income), latest: formatWholeMoney(summary.income) },
      { name: 'Spending', color: 'var(--accent)', values: trend.map((m) => m.spending), latest: formatWholeMoney(summary.spending) },
      { name: 'Kept', color: 'var(--ink)', type: 'line', values: trend.map((m) => m.income - m.spending), latest: formatWholeMoney(kept) },
    ],
    reference: budget ? { value: budget, label: 'Budget', text: formatAxisMoney(budget) } : null,
    formatValue: formatWholeMoney,
    formatAxis: formatAxisMoney,
    yLabel: 'US dollars',
    height: 196,
  });

  const budgetRows = [...rows]
    .filter((r) => r.limit > 0)
    .sort((a, b) => b.used - a.used)
    .slice(0, 4)
    .map((r) => `<li><div class="row"><span>${categoryBadge(r.category)} ${escapeHtml(r.category.name)}</span><span class="num${r.spent > r.limit ? ' over-text' : ''}">${formatWholeMoney(r.spent)} <small>of ${formatWholeMoney(r.limit)}</small></span></div>${progressBar(r.used, r.category.name, r.category.color)}</li>`)
    .join('');

  const today = todayISO();
  const bills = upcomingBills(state, 4)
    .map((b) => {
      const days = daysBetween(today, b.due);
      const when = days < 0 ? 'overdue' : days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
      return `<li class="row"><span class="date-chip${days < 0 ? ' late' : ''}"><b>${+b.due.slice(8)}</b>${shortMonth(b.due)}</span><span class="grow clip">${escapeHtml(b.bill.name)}<small>${when}${b.bill.auto ? ' · autopay' : ''}</small></span><span class="num">${formatMoney(b.bill.amount)}</span></li>`;
    })
    .join('');

  const goals = state.goals
    .slice(0, 4)
    .map((g) => {
      const p = goalProgress(state, g);
      return `<li><div class="row"><span class="grow clip">${escapeHtml(g.name)}</span><span class="num"><small>${p.monthsLeft === 0 ? 'reached' : p.reachedMonth ? shortMonthYear(p.reachedMonth) : 'no date yet'} ·</small> ${formatPercent(p.ratio)}</span></div>${progressBar(p.ratio, g.name, 'var(--teal)')}</li>`;
    })
    .join('');

  const totalSaved = state.goals.reduce((sum, g) => sum + goalProgress(state, g).saved, 0);

  const latest = state.transactions
    .filter((t) => t.date.startsWith(month))
    .slice(0, 6)
    .map((t) => {
      const c = categoryOf(state, t.cat);
      const income = c.kind === 'income';
      return `<tr><td>${formatDate(t.date)}</td><td>${escapeHtml(t.payee)}</td><td>${categoryBadge(c)} ${escapeHtml(c.name)}</td><td class="num ${income ? 'in' : ''}">${income ? '+' : '−'}${formatMoney(t.amount)}</td></tr>`;
    })
    .join('');

  el.innerHTML = `
    <section class="kpis" aria-label="${monthName(month)} in figures">${figures.map(headlineFigure).join('')}</section>
    ${monthInWords(state, month, summary, rows)}
    <div class="grid split">
      <section class="card"><header><h2>Where the money went</h2><a href="#/transactions?month=${month}">All spending</a></header>
        ${summary.spending ? `<div class="donut-wrap">${donut}<ul class="donut-legend">${legend}</ul></div>` : emptyState('basket', `No spending recorded in ${monthName(month)} yet.`, 'Add the first transaction and the chart fills in.', '<a class="btn small" href="#/transactions?new=1">Add a transaction</a>')}
      </section>
      <section class="card"><header><h2>Six-month trend</h2><a href="#/reports">Full report</a></header>${trendChart}</section>
    </div>
    <div class="grid thirds">
      <section class="card"><header><h2>Closest to the limit</h2><a href="#/budget">Budget planner</a></header><ul class="stack">${budgetRows}</ul></section>
      <section class="card"><header><h2>Bills due next</h2><a href="#/bills">Bills calendar</a></header><ul class="stack tight">${bills || `<li>${emptyState('check', 'Nothing left to pay.', 'Every bill for this month and next is settled.')}</li>`}</ul></section>
      <section class="card"><header><h2>Savings goals</h2><a href="#/goals">All goals</a></header><ul class="stack">${goals || `<li>${emptyState('goals', 'No savings goals yet.', '', '<a class="btn small" href="#/goals">Start a goal</a>')}</li>`}</ul>
        <p class="foot">${formatWholeMoney(totalSaved)} saved · ${formatWholeMoney(plannedSavings(state))} a month planned</p></section>
    </div>
    <section class="card"><header><h2>Latest transactions</h2><a href="#/transactions?new=1" class="btn small primary">${icon('plus', 16)} Add transaction</a></header>
      ${latest ? `<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Payee</th><th>Category</th><th class="num">Amount</th></tr></thead><tbody>${latest}</tbody></table></div>` : emptyState('transactions', `Nothing recorded in ${monthName(month)} yet.`, 'Income, spending and transfers to savings show up here as you add them.')}
    </section>`;
}
