// Debt payoff simulation, month by month: interest is added, every debt gets its minimum, and the
// extra money (plus the minimums of debts already cleared) goes to one target debt at a time.
// Snowball targets the smallest balance first; avalanche targets the highest interest rate first.

const ORDERINGS = {
  snowball: (a, b) => a.balance - b.balance || b.apr - a.apr,
  avalanche: (a, b) => b.apr - a.apr || a.balance - b.balance,
  minimum: () => 0,
};

/**
 * Simulate paying off `debts` ([{ id, name, balance, apr, min }], cents) with `extra` cents a month.
 * Returns { months, interest, balances: total owed after each month (starting with today),
 * order: [{ id, name, month }] in the order debts are cleared, finished }.
 */
export function simulatePayoff(debts, strategy, extra = 0) {
  const open = debts.filter((d) => d.balance > 0).map((d) => ({ ...d }));
  const queue = [...open].sort(ORDERINGS[strategy]);
  const monthlyBudget = open.reduce((sum, d) => sum + d.min, 0) + (strategy === 'minimum' ? 0 : extra);
  const balances = [open.reduce((sum, d) => sum + d.balance, 0)];
  const order = [];
  let interest = 0;
  let months = 0;

  while (queue.some((d) => d.balance > 0) && months < 600) {
    months++;
    let available = strategy === 'minimum' ? 0 : monthlyBudget;
    for (const d of queue) {
      if (d.balance <= 0) continue;
      const charge = Math.round((d.balance * d.apr) / 1200);
      d.balance += charge;
      interest += charge;
      const payment = Math.min(d.balance, d.min);
      d.balance -= payment;
      available -= payment;
    }
    // Whatever is left of the monthly budget goes down the queue, target debt first.
    for (const d of queue) {
      if (available <= 0) break;
      if (d.balance <= 0) continue;
      const payment = Math.min(d.balance, available);
      d.balance -= payment;
      available -= payment;
    }
    for (const d of queue) {
      if (d.balance <= 0 && !order.some((o) => o.id === d.id)) order.push({ id: d.id, name: d.name, month: months });
    }
    balances.push(queue.reduce((sum, d) => sum + Math.max(0, d.balance), 0));
  }
  return { months, interest, balances, order, finished: !queue.some((d) => d.balance > 0) };
}
