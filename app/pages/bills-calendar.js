// Bills calendar: recurring bills, a month grid of due dates, paid / due / overdue status, and
// "mark paid", which records the payment as a transaction so the budget stays in step.
import { addRecord, getState, removeRecord, updateRecord, view } from '../core/store.js';
import { billsInMonth, categoryOf, expenseCategories } from '../core/budget-math.js';
import { daysInMonth, formatDate, formatMoney, formatWholeMoney, monthName, ordinalDay, todayISO } from '../core/money.js';
import { categoryBadge, escapeHtml, icon, openFormDialog, showToast } from '../core/ui.js';

const STATUS_LABEL = { paid: 'Paid', due: 'Due', today: 'Due today', overdue: 'Overdue', unrecorded: 'Autopay · to record' };

function openBillForm(bill) {
  const state = getState();
  openFormDialog({
    title: bill ? `Edit ${bill.name}` : 'Add a recurring bill',
    fields: [
      { name: 'name', label: 'Bill name' },
      { name: 'amount', label: 'Amount each month', type: 'money' },
      { name: 'day', label: 'Day of the month it is due', type: 'number', min: 1, max: 31, step: 1, hint: 'Shorter months use their last day.' },
      { name: 'cat', label: 'Budget category', type: 'select', options: expenseCategories(state).map((c) => ({ value: c.id, label: c.name })) },
      { name: 'auto', label: 'Paid automatically (autopay)', type: 'checkbox' },
    ],
    values: bill || { day: 1, cat: 'utilities', auto: false },
    onSubmit(values) {
      if (!values.name) return 'Give the bill a name.';
      if (!(values.amount > 0)) return 'Enter an amount above zero.';
      if (!Number.isInteger(values.day) || values.day < 1 || values.day > 31) return 'The due day is a whole number from 1 to 31.';
      if (bill) updateRecord('bills', bill.id, values);
      else addRecord('bills', values);
      showToast(bill ? 'Bill updated.' : `${values.name} added, due on the ${ordinalDay(values.day)}.`);
    },
  });
}

/** Record this month's payment of a bill, or take it back. */
function togglePaid(entry) {
  if (entry.payment) return showToast(`${entry.bill.name} marked unpaid.`, removeRecord('transactions', entry.payment.id));
  const today = todayISO();
  const saved = addRecord('transactions', { date: entry.due <= today ? entry.due : today, payee: entry.bill.name, cat: entry.bill.cat, amount: entry.bill.amount, billId: entry.bill.id });
  showToast(`${entry.bill.name} paid: ${formatMoney(entry.bill.amount)} recorded.`, () => removeRecord('transactions', saved.id));
}

function calendarHtml(month, entries) {
  const today = todayISO();
  const firstWeekday = (new Date(month + '-01T00:00').getDay() + 6) % 7;
  let cells = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="dow">${d}</div>`).join('');
  cells += '<div class="cal-day blank"></div>'.repeat(firstWeekday);
  for (let day = 1; day <= daysInMonth(month); day++) {
    const iso = `${month}-${String(day).padStart(2, '0')}`;
    const due = entries.filter((e) => e.due === iso);
    cells += `<div class="cal-day${iso === today ? ' is-today' : ''}"><b>${day}${iso === today ? ' <small>today</small>' : ''}</b>${due
      .map((e) => `<span class="cal-bill ${e.status}" data-tip="${escapeHtml(e.bill.name)} · ${formatMoney(e.bill.amount)} · ${STATUS_LABEL[e.status]}" tabindex="0"><span class="hide-sm">${escapeHtml(e.bill.name)} </span>${formatWholeMoney(e.bill.amount)}</span>`)
      .join('')}</div>`;
  }
  return `<div class="cal" role="group" aria-label="Due dates in ${monthName(month)}">${cells}</div>`;
}

export function renderBillsCalendar(el) {
  const state = getState();
  const month = view.month;
  const entries = billsInMonth(state, month);
  const total = entries.reduce((sum, e) => sum + e.bill.amount, 0);
  const paid = entries.filter((e) => e.payment).reduce((sum, e) => sum + e.payment.amount, 0);
  const unpaid = entries.filter((e) => !e.payment);
  const stillDue = unpaid.reduce((sum, e) => sum + e.bill.amount, 0);
  const overdue = unpaid.filter((e) => e.status === 'overdue');
  const next = unpaid.find((e) => e.status === 'due' || e.status === 'today');
  const nothingNext = overdue.length ? 'Nothing else is due, but see the overdue bill' : unpaid.length ? 'Nothing else is due; record the autopay bills' : 'Everything is paid';
  const figure = (label, value, note, tone = '') => `<article class="kpi ${tone}"><h2>${label}</h2><p class="figure">${value}</p><p class="note">${note}</p></article>`;

  const rows = entries
    .map((e) => {
      const c = categoryOf(state, e.bill.cat);
      const name = escapeHtml(e.bill.name);
      return `<tr><td><span class="date-chip${e.status === 'overdue' ? ' late' : ''}"><b>${+e.due.slice(8)}</b>${formatDate(e.due).slice(0, 3)}</span></td>
        <td><b>${name}</b><small><br><span class="only-sm">${escapeHtml(c.name)} · </span>${e.bill.auto ? 'Autopay' : 'Pay by hand'} · due on the ${ordinalDay(e.bill.day)}</small></td>
        <td class="hide-sm">${categoryBadge(c)} ${escapeHtml(c.name)}</td>
        <td class="num">${formatMoney(e.bill.amount)}</td>
        <td><span class="pill ${e.status}">${STATUS_LABEL[e.status]}</span></td>
        <td class="tools"><button type="button" class="btn small" data-pay="${e.bill.id}" id="pay-${e.bill.id}">${e.payment ? 'Undo' : icon('check', 15) + ' Mark paid'}</button><button type="button" class="icon-btn" style="display:inline-grid" data-edit="${e.bill.id}" aria-label="Edit ${name}">${icon('edit', 17)}</button><button type="button" class="icon-btn hide-sm" style="display:inline-grid" data-delete="${e.bill.id}" aria-label="Delete ${name}">${icon('trash', 17)}</button></td></tr>`;
    })
    .join('');

  el.innerHTML = `
    <section class="kpis" aria-label="Bills in ${monthName(month)}">
      ${figure('Bills this month', formatMoney(total), `${entries.length} recurring bills`)}
      ${figure('Paid so far', formatMoney(paid), `${entries.length - unpaid.length} of ${entries.length} paid`)}
      ${figure('Still to pay', formatMoney(stillDue), overdue.length ? `${overdue.length} overdue` : `${unpaid.length} bill${unpaid.length === 1 ? '' : 's'} left`, overdue.length ? 'bad' : 'hero')}
      ${figure('Next due', next ? formatDate(next.due) : '—', next ? `${escapeHtml(next.bill.name)} · ${formatMoney(next.bill.amount)}` : nothingNext)}
    </section>
    <section class="card"><header><h2>Due dates in ${monthName(month)}</h2><span class="legend"><span><i style="background:var(--good)"></i>Paid</span><span><i style="background:var(--muted)"></i>Due</span><span><i style="background:var(--bad)"></i>Overdue</span></span></header>${calendarHtml(month, entries)}</section>
    <section class="card"><header><h2>Recurring bills</h2><button type="button" class="btn small primary" id="add-bill">${icon('plus', 16)} Add bill</button></header>
        ${entries.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Due</th><th>Bill</th><th class="hide-sm">Category</th><th class="num">Amount</th><th>Status</th><th><span class="skip">Actions</span></th></tr></thead><tbody>${rows}</tbody>
        <tfoot><tr><td></td><td>Total</td><td class="hide-sm"></td><td class="num">${formatMoney(total)}</td><td colspan="2"></td></tr></tfoot></table></div>` : '<p class="empty">No recurring bills yet. Add the first one.</p>'}
      </section>`;

  el.querySelector('#add-bill').onclick = () => openBillForm(null);
  el.onclick = (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const id = button.dataset.pay || button.dataset.edit || button.dataset.delete;
    const entry = entries.find((e) => e.bill.id === id);
    if (!entry) return;
    if (button.dataset.pay) togglePaid(entry);
    else if (button.dataset.edit) openBillForm(entry.bill);
    else showToast(`${entry.bill.name} removed from recurring bills.`, removeRecord('bills', id));
  };
}
