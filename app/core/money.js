// Money and date formatting. Amounts are whole cents everywhere; dates are ISO strings (YYYY-MM-DD).
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const wholeDollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const MONTHS = 'January February March April May June July August September October November December'.split(' ');

export const formatMoney = (cents) => dollars.format(cents / 100);
export const formatWholeMoney = (cents) => wholeDollars.format(Math.round(cents / 100));
export const formatSignedMoney = (cents) => (cents > 0 ? '+' : cents < 0 ? '−' : '') + wholeDollars.format(Math.abs(Math.round(cents / 100)));
export const formatAxisMoney = (cents) => {
  const d = cents / 100;
  return Math.abs(d) >= 1000 ? '$' + +(d / 1000).toFixed(1) + 'k' : '$' + Math.round(d);
};
export const formatPercent = (ratio) => Math.round(ratio * 100) + '%';

/** "12.50" or "$1,250" to cents; NaN when it is not a number. */
export function parseMoney(text) {
  const n = Number(String(text).replace(/[$,\s]/g, ''));
  return String(text).trim() === '' || !isFinite(n) ? NaN : Math.round(n * 100);
}
export const moneyInputValue = (cents) => (cents / 100).toFixed(2);

const pad = (n) => String(n).padStart(2, '0');
export const toISODate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const todayISO = () => toISODate(new Date());
export const currentMonth = () => todayISO().slice(0, 7);

export function addMonths(month, count) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + count, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
export const daysInMonth = (month) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};
/**
 * Where a month stands on the day it is looked at: 'past', 'future' or 'current' with the days left
 * in it. Pages use this so "3 days to go" is only ever said when it is true today.
 */
export function monthStatus(month) {
  const today = todayISO();
  const phase = month < today.slice(0, 7) ? 'past' : month > today.slice(0, 7) ? 'future' : 'current';
  return { phase, daysLeft: phase === 'current' ? daysInMonth(month) - +today.slice(8, 10) : 0 };
}
export const dayOfMonth =(month, day) => `${month}-${pad(Math.min(day, daysInMonth(month)))}`;
export const monthName = (month) => `${MONTHS[+month.slice(5, 7) - 1]} ${month.slice(0, 4)}`;
export const shortMonth = (month) => MONTHS[+month.slice(5, 7) - 1].slice(0, 3);
export const shortMonthYear = (month) => `${shortMonth(month)} ${month.slice(0, 4)}`;
export const formatDate = (iso) => `${shortMonth(iso)} ${+iso.slice(8, 10)}`;
/** 34 months reads as "2 yr 10 mo". */
export const formatDuration = (months) => (months >= 12 ? `${Math.floor(months / 12)} yr${months % 12 ? ` ${months % 12} mo` : ''}` : `${months} mo`);
export const ordinalDay = (day) => day + (day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th');
