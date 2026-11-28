// All the sums. Every page takes its figures from these functions, which read the one list of
// transactions, so totals, balances and percentages agree wherever they are shown.
import { addMonths, currentMonth, dayOfMonth, todayISO } from './money.js';

const UNKNOWN_CATEGORY = { name: 'Uncategorised', kind: 'expense', color: '#8a8f98', icon: 'dot' };

export const categoryOf = (state, id) => state.categories.find((c) => c.id === id) || { id, ...UNKNOWN_CATEGORY };
export const expenseCategories = (state) => state.categories.filter((c) => c.kind === 'expense');
export const isIncome = (state, t) => categoryOf(state, t.cat).kind === 'income';
/** Signed effect of a transaction on the household's cash: income positive, everything else negative. */
export const signedAmount = (state, t) => (isIncome(state, t) ? t.amount : -t.amount);

/** Income, spending, money set aside and what is left for one month (YYYY-MM). */
export function monthSummary(state, month) {
  const sum = { month, income: 0, spending: 0, saved: 0, byCategory: {}, count: 0 };
  for (const t of state.transactions) {
    if (!t.date.startsWith(month)) continue;
    const kind = categoryOf(state, t.cat).kind;
    if (kind === 'income') sum.income += t.amount;
    else if (kind === 'saving') sum.saved += t.amount;
    else sum.spending += t.amount;
    sum.byCategory[t.cat] = (sum.byCategory[t.cat] || 0) + t.amount;
    sum.count++;
  }
  sum.left = sum.income - sum.spending - sum.saved;
  sum.savingsRate = sum.income > 0 ? (sum.income - sum.spending) / sum.income : 0;
  return sum;
}

/** The summaries of `count` months ending with `endMonth`, oldest first. */
export function monthlyTrend(state, endMonth, count) {
  return Array.from({ length: count }, (_, i) => monthSummary(state, addMonths(endMonth, i - count + 1)));
}

/** Whole-number percentages that add up to exactly 100 (largest remainder). */
export function sharesOf(values) {
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return values.map(() => 0);
  const exact = values.map((v) => (v / total) * 100);
  const shares = exact.map(Math.floor);
  let missing = 100 - shares.reduce((a, b) => a + b, 0);
  const order = exact.map((v, i) => [v - shares[i], i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; missing > 0; k++, missing--) shares[order[k % order.length][1]]++;
  return shares;
}

/** Each spending category for a month: spent, limit, what is left and its share of all spending. */
export function categorySpending(state, month) {
  const summary = monthSummary(state, month);
  const rows = expenseCategories(state).map((category) => {
    const spent = summary.byCategory[category.id] || 0;
    const limit = category.limit || 0;
    return { category, spent, limit, remaining: limit - spent, used: limit > 0 ? spent / limit : spent > 0 ? 1 : 0 };
  });
  const shares = sharesOf(rows.map((r) => r.spent));
  rows.forEach((r, i) => (r.share = shares[i]));
  return rows;
}

export const totalBudget = (state) => expenseCategories(state).reduce((sum, c) => sum + (c.limit || 0), 0);
export const plannedSavings = (state) => state.goals.reduce((sum, g) => sum + g.monthly, 0);

/** The latest month that has entries (never a future one); this month when there are none. */
export function latestMonth(state) {
  const now = currentMonth();
  return state.transactions.reduce((latest, t) => (t.date.slice(0, 7) > latest && t.date.slice(0, 7) <= now ? t.date.slice(0, 7) : latest), '') || now;
}

/** A typical month: the average of the three months before the latest one with entries, to the whole dollar. */
export function typicalMonth(state) {
  const months = monthlyTrend(state, addMonths(latestMonth(state), -1), 3);
  const average = (pick) => Math.round(months.reduce((sum, m) => sum + pick(m), 0) / months.length / 100) * 100;
  const byCategory = {};
  for (const c of expenseCategories(state)) byCategory[c.id] = average((m) => m.byCategory[c.id] || 0);
  const spending = Object.values(byCategory).reduce((a, b) => a + b, 0);
  return { income: average((m) => m.income), saved: average((m) => m.saved), spending, byCategory, from: months[0].month, to: months[2].month };
}

/** Saved so far (opening balance plus every transfer), progress and the month the goal is reached. */
export function goalProgress(state, goal) {
  const saved = goal.opening + state.transactions.reduce((sum, t) => sum + (t.goalId === goal.id ? t.amount : 0), 0);
  const remaining = Math.max(0, goal.target - saved);
  const monthsLeft = remaining === 0 ? 0 : goal.monthly > 0 ? Math.ceil(remaining / goal.monthly) : Infinity;
  return {
    saved,
    remaining,
    ratio: goal.target > 0 ? Math.min(1, saved / goal.target) : 0,
    monthsLeft,
    reachedMonth: isFinite(monthsLeft) ? addMonths(currentMonth(), monthsLeft) : null,
  };
}

/** Every bill for a month with its due date, the payment that settled it (if any) and a status. */
export function billsInMonth(state, month) {
  const today = todayISO();
  return state.bills
    .map((bill) => {
      const due = dayOfMonth(month, bill.day);
      const payment = state.transactions.find((t) => t.billId === bill.id && t.date.startsWith(month));
      // Past its date with no payment entered: a bill paid by hand is overdue; an autopay bill has most
      // likely gone out and only needs recording, so it is not called overdue.
      const status = payment ? 'paid' : due < today ? (bill.auto ? 'unrecorded' : 'overdue') : due === today ? 'today' : 'due';
      return { bill, due, payment, status };
    })
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
}

/** Bills that need attention: overdue ones first, then the unpaid ones from today onward, this month and next. */
export function upcomingBills(state, count) {
  const month = currentMonth();
  const today = todayISO();
  return [...billsInMonth(state, month), ...billsInMonth(state, addMonths(month, 1))]
    .filter((b) => !b.payment && (b.due >= today || b.status === 'overdue'))
    .slice(0, count);
}

export const daysBetween = (fromISO, toISO) => Math.round((new Date(toISO + 'T00:00') - new Date(fromISO + 'T00:00')) / 86400000);
