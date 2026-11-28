// What-if tool: change take-home pay, any category's monthly cost or add a one-off bill, and see
// the next twelve months against today's typical month — totals, a chart and what it means for goals.
import { changeState, getState } from '../core/store.js';
import { expenseCategories, goalProgress, plannedSavings, typicalMonth } from '../core/budget-math.js';
import { addMonths, currentMonth, formatAxisMoney, formatSignedMoney, formatWholeMoney, shortMonth, shortMonthYear } from '../core/money.js';
import { axisChart } from '../core/charts.js';
import { categoryBadge, escapeHtml, showToast } from '../core/ui.js';

const PRESETS = [
  { id: 'part-time', label: 'One of us drops a day at work', apply: (w) => (w.income = -52000) },
  { id: 'raise', label: 'A 4% pay rise', apply: (w, typical) => (w.income = Math.round((typical.income * 0.04) / 1000) * 1000) },
  { id: 'eat-in', label: 'Halve eating out', apply: (w, typical) => (w.changes.dining = -Math.round((typical.byCategory.dining || 0) / 2000) * 1000) },
  { id: 'childcare', label: 'Childcare goes up $120', apply: (w) => (w.changes.childcare = 12000) },
  { id: 'boiler', label: 'New boiler, $2,400 once', apply: (w) => (w.oneOff = 240000) },
];

/** Twelve months ahead for the typical month and for the scenario. All figures in cents. */
function projectYear(state, typical, whatIf) {
  const planned = plannedSavings(state);
  const costChange = Object.values(whatIf.changes).reduce((a, b) => a + b, 0);
  const base = { income: typical.income, spending: typical.spending, left: typical.income - typical.spending - planned };
  const scenario = { income: typical.income + whatIf.income, spending: typical.spending + costChange };
  scenario.left = scenario.income - scenario.spending - planned;
  const months = Array.from({ length: 12 }, (_, i) => addMonths(currentMonth(), i + 1));
  const baseLine = months.map((_, i) => base.left * (i + 1));
  const scenarioLine = months.map((_, i) => scenario.left * (i + 1) - whatIf.oneOff);
  return { planned, base, scenario, months, baseLine, scenarioLine, yearDelta: scenarioLine[11] - baseLine[11] };
}

function resultsHtml(state, typical, whatIf) {
  const year = projectYear(state, typical, whatIf);
  const { base, scenario } = year;
  const monthlyDelta = scenario.left - base.left;
  const changed = whatIf.income || whatIf.oneOff || Object.values(whatIf.changes).some(Boolean);
  const row = (label, a, b) => `<tr><td>${label}</td><td class="num">${formatWholeMoney(a)}</td><td class="num">${formatWholeMoney(b)}</td><td class="num ${b - a > 0 ? 'good-text' : b - a < 0 ? 'over-text' : ''}">${formatSignedMoney(b - a)}</td></tr>`;
  const flip = (label, a, b) => row(label, a, b).replace(/good-text|over-text/, (m) => (m === 'good-text' ? 'over-text' : 'good-text'));

  // What the change means for the first goal still open, if the monthly difference went into it.
  const goal = state.goals.map((g) => ({ g, p: goalProgress(state, g) })).find((x) => x.p.monthsLeft > 0 && isFinite(x.p.monthsLeft));
  let goalNote = '';
  if (goal && monthlyDelta !== 0 && goal.g.monthly + monthlyDelta > 0) {
    const months = Math.ceil(goal.p.remaining / (goal.g.monthly + monthlyDelta));
    const shift = goal.p.monthsLeft - months;
    if (shift !== 0) goalNote = `Put the monthly difference into <a href="#/goals">${escapeHtml(goal.g.name)}</a> and it is reached in <b>${shortMonthYear(addMonths(currentMonth(), months))}</b> — ${Math.abs(shift)} month${Math.abs(shift) === 1 ? '' : 's'} ${shift > 0 ? 'sooner' : 'later'}.`;
  }
  const verdict = !changed
    ? 'Move a slider or pick a scenario to see the effect on the year.'
    : scenario.left < 0
      ? `This scenario runs <b>${formatWholeMoney(-scenario.left)}</b> short every month. Something else has to give.`
      : `After a year you would be <b>${formatSignedMoney(year.yearDelta)}</b> ${year.yearDelta >= 0 ? 'better' : 'worse'} off than today's path.`;

  return `<div class="grid halves" style="gap:8px;margin-bottom:10px">
      <div class="result"><small>Today's path, after 12 months</small><p class="figure">${formatWholeMoney(year.baseLine[11])}</p><small>${formatWholeMoney(base.left)} left over a month</small></div>
      <div class="result best"><small>This scenario, after 12 months</small><p class="figure">${formatWholeMoney(year.scenarioLine[11])}</p><small>${formatWholeMoney(scenario.left)} a month · ${formatSignedMoney(year.yearDelta)} on the year</small></div>
    </div>
    <p style="margin-bottom:8px">${verdict} ${goalNote}</p>
    ${axisChart({
      title: 'Money left over, added up month by month',
      labels: year.months.map(shortMonth),
      tipLabels: year.months.map(shortMonthYear),
      series: [
        { name: "Today's path", color: 'var(--muted)', type: 'line', values: year.baseLine, dashed: true, endLabel: changed ? formatWholeMoney(year.baseLine[11]) : '', labelBelow: year.yearDelta > 0 },
        { name: 'This scenario', color: 'var(--accent)', type: 'line', values: year.scenarioLine, endLabel: formatWholeMoney(year.scenarioLine[11]), labelBelow: year.yearDelta < 0 },
      ],
      formatValue: formatWholeMoney,
      formatAxis: formatAxisMoney,
      yLabel: 'Cumulative left over, US dollars',
      height: 220,
    })}
    <div class="table-wrap"><table class="table" style="margin-top:8px"><caption class="skip">The year ahead: today's path against this scenario</caption><thead><tr><th>Over 12 months</th><th class="num">Today's path</th><th class="num">Scenario</th><th class="num">Change</th></tr></thead><tbody>
      ${row('Income', base.income * 12, scenario.income * 12)}
      ${flip('Spending', base.spending * 12, scenario.spending * 12)}
      ${row('Savings goals', year.planned * 12, year.planned * 12)}
      ${flip('One-off cost', 0, whatIf.oneOff)}
      </tbody><tfoot>${row('Left over', year.baseLine[11], year.scenarioLine[11])}</tfoot></table></div>`;
}

export function renderWhatIf(el) {
  const state = getState();
  const typical = typicalMonth(state);
  const whatIf = structuredClone(state.whatIf);
  const sliders = expenseCategories(state)
    .map((c) => {
      const usual = typical.byCategory[c.id] || 0;
      const change = whatIf.changes[c.id] || 0;
      return `<div class="slider-row"><label for="change-${c.id}">${categoryBadge(c)}<span>${escapeHtml(c.name)}<small>${formatWholeMoney(usual)} a month</small></span></label>
        <input type="range" id="change-${c.id}" data-category="${c.id}" min="${-Math.floor(usual / 1000) * 10}" max="500" step="10" value="${change / 100}">
        <output for="change-${c.id}">${formatSignedMoney(change) || '$0'}</output></div>`;
    })
    .join('');

  el.innerHTML = `
    <section class="card"><header><h2>Try a scenario</h2><button type="button" class="btn small" id="what-if-reset">Reset to today</button></header>
      <div class="toolbar">${PRESETS.map((p) => `<button type="button" class="btn small" data-preset="${p.id}">${p.label}</button>`).join('')}</div>
      <p class="foot">The starting point is your typical month — the average of ${shortMonth(typical.from)} to ${shortMonthYear(typical.to)}, the three months before your latest entries: ${formatWholeMoney(typical.income)} in, ${formatWholeMoney(typical.spending)} spent, ${formatWholeMoney(plannedSavings(state))} to savings goals.</p></section>
    <div class="grid split">
      <section class="card"><header><h2>Change the plan</h2></header>
        <div class="stack">
          <div class="slider-row"><label for="change-income">${categoryBadge({ color: 'var(--good)', icon: 'wallet' })}<span><b>Take-home pay</b><small>${formatWholeMoney(typical.income)} a month</small></span></label>
            <input type="range" id="change-income" min="-2000" max="2000" step="50" value="${whatIf.income / 100}"><output for="change-income">${formatSignedMoney(whatIf.income) || '$0'}</output></div>
          <h3>Monthly cost of each category</h3>
          ${sliders}
          <div class="slider-row"><label for="one-off">${categoryBadge({ color: 'var(--muted)', icon: 'plus' })}<span><b>One-off cost</b><small>once, this year</small></span></label><span class="money-input"><span aria-hidden="true">$</span><input type="number" id="one-off" min="0" step="50" inputmode="decimal" value="${whatIf.oneOff / 100}"></span><span></span></div>
        </div></section>
      <section class="card"><header><h2>The year ahead</h2></header><div id="what-if-results" aria-live="polite">${resultsHtml(state, typical, whatIf)}</div></section>
    </div>`;

  /** Read one control into the scenario; returns the element showing its value. */
  const read = (input) => {
    const cents = Math.round((Number(input.value) || 0) * 100);
    if (input.id === 'change-income') whatIf.income = cents;
    else if (input.id === 'one-off') whatIf.oneOff = Math.max(0, cents);
    else if (input.dataset.category) whatIf.changes[input.dataset.category] = cents;
    else return false;
    const output = el.querySelector(`output[for="${input.id}"]`);
    if (output) output.textContent = formatSignedMoney(cents) || '$0';
    return true;
  };
  el.oninput = (event) => {
    if (read(event.target)) el.querySelector('#what-if-results').innerHTML = resultsHtml(state, typical, whatIf);
  };
  el.onchange = (event) => {
    if (read(event.target)) changeState((s) => (s.whatIf = whatIf));
  };
  el.onclick = (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.id === 'what-if-reset') {
      changeState((s) => (s.whatIf = { income: 0, changes: {}, oneOff: 0 }));
      showToast('Back to today’s path.');
    }
    const preset = PRESETS.find((p) => p.id === button.dataset.preset);
    if (preset) changeState((s) => preset.apply(s.whatIf, typical));
  };
}
