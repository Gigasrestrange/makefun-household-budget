// Larder's shell: hash routes to the eight pages, the month switcher, light/dark mode and redraw on
// every data change. The dashboard ships with the first load; other pages load when first opened.
import { changeState, getState, onStateChange, openHousehold, view } from './core/store.js';
import { monthSummary, totalBudget } from './core/budget-math.js';
import { addMonths, currentMonth, formatPercent, formatWholeMoney, monthName, shortMonth } from './core/money.js';
import { installChartTooltips } from './core/charts.js';
import { escapeHtml, icon, progressBar } from './core/ui.js';
import { renderDashboard } from './pages/dashboard.js';

const PAGES = {
  dashboard: { title: 'Dashboard', icon: 'dashboard', monthly: true, lead: 'How the month is going', load: async () => renderDashboard },
  budget: { title: 'Budget planner', icon: 'budget', monthly: true, lead: 'A limit for every category', load: () => import('./pages/budget-planner.js').then((m) => m.renderBudgetPlanner) },
  transactions: { title: 'Transactions', icon: 'transactions', lead: 'Everything in and out', load: () => import('./pages/transactions.js').then((m) => m.renderTransactions) },
  bills: { title: 'Bills calendar', icon: 'bills', monthly: true, lead: 'Recurring bills and their due dates', load: () => import('./pages/bills-calendar.js').then((m) => m.renderBillsCalendar) },
  goals: { title: 'Savings goals', icon: 'goals', lead: 'What you are saving for, and when you get there', load: () => import('./pages/savings-goals.js').then((m) => m.renderSavingsGoals) },
  debt: { title: 'Debt payoff planner', icon: 'debt', lead: 'Snowball or avalanche: pick a way out', load: () => import('./pages/debt-payoff.js').then((m) => m.renderDebtPayoff) },
  'what-if': { title: 'What-if tool', icon: 'whatif', lead: 'Try a change and see the year ahead', load: () => import('./pages/what-if.js').then((m) => m.renderWhatIf) },
  reports: { title: 'Reports & CSV', icon: 'reports', lead: 'Month-by-month tables, export and import', load: () => import('./pages/reports.js').then((m) => m.renderReports) },
};

const byId = (id) => document.getElementById(id);
const pageEl = byId('page');
let drawCurrentPage = () => {};

function currentRoute() {
  const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
  return { name: PAGES[path] ? path : 'dashboard', query: new URLSearchParams(query) };
}

/** Draw the page for the current hash, keeping keyboard focus where it was when only data changed. */
async function showRoute(routeChanged) {
  const { name, query } = currentRoute();
  const page = PAGES[name];
  const render = await page.load();
  if (currentRoute().name !== name) return;
  drawCurrentPage = () => {
    const active = document.activeElement;
    const focusId = pageEl.contains(active) ? active.id : '';
    const caret = focusId && active.selectionStart != null && active.type !== 'number' ? active.selectionStart : null;
    render(pageEl, query);
    byId('month-label').textContent = monthName(view.month);
    drawBudgetGauge();
    const again = focusId && byId(focusId);
    if (again) {
      again.focus();
      if (caret != null) try { again.setSelectionRange(caret, caret); } catch { /* not a text field */ }
    }
  };
  drawCurrentPage();
  document.title = `${page.title} · Larder household budget`;
  byId('page-title').textContent = page.title;
  byId('page-lead').textContent = page.lead;
  byId('month-switcher').hidden = !page.monthly;
  for (const link of document.querySelectorAll('#site-nav a[id]')) {
    if (link.id === 'nav-' + name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  byId('nav-more').classList.toggle('current', !!document.querySelector('#nav-rest [aria-current]'));
  setMoreMenu(false);
  if (routeChanged) {
    scrollTo(0, 0);
    byId('page-title').focus({ preventScroll: true });
  }
}

/** The sidebar's running total: how much of this month's budget is used. */
function drawBudgetGauge() {
  const month = currentMonth();
  const spent = monthSummary(getState(), month).spending;
  const budget = totalBudget(getState());
  const used = budget ? spent / budget : 0;
  byId('budget-gauge').innerHTML = `<b>${shortMonth(month)} budget · ${formatPercent(used)} used</b>${progressBar(used, 'Budget used this month', 'var(--gold)')}<span>${formatWholeMoney(spent)} of ${formatWholeMoney(budget)}</span><span>${escapeHtml(getState().household)}</span>`;
}

function setMoreMenu(open) {
  byId('site-nav').classList.toggle('open', open);
  byId('nav-more').setAttribute('aria-expanded', String(open));
}

function applyTheme() {
  document.documentElement.dataset.theme = getState().theme || 'auto';
}

function toggleTheme() {
  const dark = getState().theme === 'dark' || (getState().theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  changeState((s) => (s.theme = dark ? 'light' : 'dark'));
}

function stepMonth(step) {
  const next = addMonths(view.month, step);
  if (next > addMonths(currentMonth(), 1)) return;
  view.month = next;
  drawCurrentPage();
}

function decorateShell() {
  for (const [name, page] of Object.entries(PAGES)) byId('nav-' + name).insertAdjacentHTML('afterbegin', icon(page.icon));
  byId('nav-more').insertAdjacentHTML('afterbegin', icon('more'));
  byId('month-prev').innerHTML = icon('left', 18);
  byId('month-next').innerHTML = icon('right', 18);
  byId('theme-toggle').innerHTML = icon('theme', 18);
  byId('month-prev').onclick = () => stepMonth(-1);
  byId('month-next').onclick = () => stepMonth(1);
  byId('theme-toggle').onclick = toggleTheme;
  byId('nav-more').onclick = () => setMoreMenu(!byId('site-nav').classList.contains('open'));
}

/** Start Larder once the household's data is open. */
function start() {
  applyTheme();
  installChartTooltips();
  onStateChange(() => {
    applyTheme();
    drawCurrentPage();
  });
  matchMedia('(max-width: 860px)').addEventListener('change', () => drawCurrentPage());
  addEventListener('hashchange', () => showRoute(true));
  showRoute(false);
}

decorateShell();
openHousehold().then(start);
