// The sample household Larder opens with: the Marlowe family of four (Dana, Chris, Ivy 9 and Theo 5).
// Its books cover twelve months ending in one fixed reference month and stop on a fixed day, so the
// figures are the same for every visitor on every date; they come from fixed bills, pay days and a
// seeded random walk for the weekly shopping, and every page adds up from the same transactions.
import { addMonths, dayOfMonth, daysInMonth } from './money.js';

/** The last month of the sample books, and the last day anything was entered in them. */
export const SAMPLE_REFERENCE_MONTH = '2026-11';
const SAMPLE_LAST_ENTRY = SAMPLE_REFERENCE_MONTH + '-27';

export const SAMPLE_CATEGORIES = [
  { id: 'salary', name: 'Pay', kind: 'income', color: '#2f7d5b', icon: 'wallet' },
  { id: 'other-income', name: 'Other income', kind: 'income', color: '#6aa784', icon: 'plus' },
  { id: 'housing', name: 'Housing', kind: 'expense', color: '#3a7a67', icon: 'home', limit: 195000, group: 'need' },
  { id: 'groceries', name: 'Groceries', kind: 'expense', color: '#e0a526', icon: 'basket', limit: 90000, group: 'need' },
  { id: 'childcare', name: 'Kids & school', kind: 'expense', color: '#e2643b', icon: 'kite', limit: 70000, group: 'need' },
  { id: 'debt', name: 'Debt payments', kind: 'expense', color: '#6b7f92', icon: 'card', limit: 56000, group: 'future' },
  { id: 'transport', name: 'Transport', kind: 'expense', color: '#7a5c99', icon: 'car', limit: 40000, group: 'need' },
  { id: 'utilities', name: 'Utilities', kind: 'expense', color: '#3d7ea6', icon: 'bolt', limit: 33000, group: 'need' },
  { id: 'dining', name: 'Eating out', kind: 'expense', color: '#c94f6d', icon: 'fork', limit: 14000, group: 'want' },
  { id: 'household', name: 'Home & clothes', kind: 'expense', color: '#8a9a5b', icon: 'shirt', limit: 20000, group: 'want' },
  { id: 'fun', name: 'Fun & subscriptions', kind: 'expense', color: '#f08a4b', icon: 'star', limit: 15000, group: 'want' },
  { id: 'health', name: 'Health', kind: 'expense', color: '#3fa39a', icon: 'heart', limit: 13000, group: 'need' },
  { id: 'gifts', name: 'Gifts & giving', kind: 'expense', color: '#b98b6e', icon: 'gift', limit: 6000, group: 'want' },
  { id: 'savings', name: 'Savings goals', kind: 'saving', color: '#1f8a8a', icon: 'jar' },
];

const SAMPLE_BILLS = [
  { id: 'b-mortgage', name: 'Mortgage — Elm Street', amount: 185000, day: 1, cat: 'housing', auto: true },
  { id: 'b-club', name: 'After-school club', amount: 52000, day: 3, cat: 'childcare', auto: true },
  { id: 'b-internet', name: 'Fibre internet', amount: 6400, day: 5, cat: 'utilities', auto: true },
  { id: 'b-energy', name: 'Electricity & gas', amount: 12800, day: 8, cat: 'utilities', auto: true },
  { id: 'b-carloan', name: 'Car loan', amount: 31500, day: 10, cat: 'debt', auto: true },
  { id: 'b-water', name: 'Water & sewer', amount: 4650, day: 12, cat: 'utilities', auto: false },
  { id: 'b-homeins', name: 'Home insurance', amount: 5800, day: 14, cat: 'housing', auto: true },
  { id: 'b-student', name: 'Student loan — Chris', amount: 9500, day: 16, cat: 'debt', auto: true },
  { id: 'b-phones', name: 'Mobile phones (2 lines)', amount: 7200, day: 18, cat: 'utilities', auto: true },
  { id: 'b-carins', name: 'Car insurance', amount: 11800, day: 20, cat: 'transport', auto: true },
  { id: 'b-card', name: 'Credit card payment', amount: 15000, day: 22, cat: 'debt', auto: false },
  { id: 'b-stream', name: 'Streaming bundle', amount: 2298, day: 24, cat: 'fun', auto: true },
  { id: 'b-swim', name: 'Swim lessons', amount: 8400, day: 26, cat: 'childcare', auto: false },
  { id: 'b-gym', name: 'Family gym pass', amount: 4900, day: 29, cat: 'health', auto: true },
];

const SAMPLE_GOALS = [
  { id: 'g-emergency', name: 'Emergency fund', note: 'Six months of essentials', target: 1500000, opening: 640000, monthly: 30000 },
  { id: 'g-trip', name: 'Summer trip to the coast', note: 'A week away, all four of us', target: 360000, opening: 0, monthly: 20000 },
  { id: 'g-van', name: 'Replace the minivan', note: 'Down payment', target: 800000, opening: 150000, monthly: 15000 },
  { id: 'g-college', name: 'College fund — Ivy & Theo', note: 'Long game', target: 4000000, opening: 925000, monthly: 10000 },
];

const SAMPLE_DEBTS = [
  { id: 'd-card', name: 'Harbor credit card', balance: 584000, apr: 21.9, min: 15000 },
  { id: 'd-car', name: 'Car loan', balance: 1126000, apr: 6.4, min: 31500 },
  { id: 'd-student', name: 'Student loan — Chris', balance: 392500, apr: 4.8, min: 9500 },
];

// Everyday spending: [category, purchases a month, smallest, largest (cents), shops].
const EVERYDAY = [
  ['groceries', 9, 3800, 14800, ['Greenfield Market', 'Orchard Lane Grocer', 'Corner Bakehouse', 'Saturday Farm Stand']],
  ['transport', 4, 4100, 5800, ['Sunrise Fuel']],
  ['transport', 2, 600, 1400, ['City parking', 'Metro transit top-up']],
  ['dining', 5, 1800, 6400, ['Luca’s Pizzeria', 'Noodle Yard', 'Blue Door Café', 'Taquería Sol']],
  ['fun', 3, 1200, 4800, ['Paperback Nook', 'Starlight Cinema', 'Toy Barn', 'Trampoline Hall']],
  ['household', 3, 2200, 9500, ['Hardware & Home', 'Little Sprouts Kidswear', 'Thrift Loft']],
  ['health', 1, 1200, 6000, ['Petal & Pine Pharmacy']],
  ['childcare', 2, 2000, 4500, ['School lunch account', 'Piano lesson', 'Field trip fee']],
  ['gifts', 1, 2000, 4500, ['Birthday gift', 'School fundraiser']],
];

// Once-a-year costs by calendar month (1–12): [day, payee, category, cents].
const SEASONAL = {
  3: [14, 'Brake pads — Kessler Garage', 'transport', 48600],
  7: [19, 'Lake cabin weekend', 'fun', 38000],
  8: [21, 'School supplies', 'childcare', 14260],
  10: [9, 'Boiler service', 'housing', 16500],
  12: [13, 'Holiday gifts', 'gifts', 31000],
};

/** Small deterministic generator (mulberry32) so the sample never changes between visits. */
function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Build the whole sample state. It never reads the clock: the same books come out on any day. */
export function buildSampleHousehold() {
  const transactions = [];
  const add = (date, payee, cat, amount, extra) => {
    if (date <= SAMPLE_LAST_ENTRY) transactions.push({ date, payee, cat, amount, ...extra });
  };

  for (let back = 11; back >= 0; back--) {
    const month = addMonths(SAMPLE_REFERENCE_MONTH, -back);
    const calendarMonth = +month.slice(5, 7);
    const random = seededRandom(+month.slice(0, 4) * 12 + calendarMonth);
    const on = (day) => dayOfMonth(month, day);

    add(on(1), 'Northgate Schools — Dana pay', 'salary', 198000);
    add(on(15), 'Northgate Schools — Dana pay', 'salary', 198000);
    add(on(25), 'Harlow Fabrication — Chris pay', 'salary', back <= 3 ? 268000 : 260000);
    if (calendarMonth % 2 === 0) add(on(12), 'Weekend tutoring — Dana', 'other-income', 18000);
    if (calendarMonth === 4) add(on(9), 'State tax refund', 'other-income', 118400);

    for (const bill of SAMPLE_BILLS) add(on(bill.day), bill.name, bill.cat, bill.amount, { billId: bill.id });
    for (const goal of SAMPLE_GOALS) add(on(2), `Transfer to ${goal.name}`, 'savings', goal.monthly, { goalId: goal.id });

    for (const [cat, count, low, high, shops] of EVERYDAY) {
      for (let i = 0; i < count; i++) {
        const day = 1 + Math.floor(random() * daysInMonth(month));
        const amount = Math.round(low + random() * (high - low));
        add(on(day), shops[Math.floor(random() * shops.length)], cat, amount);
      }
    }
    const once = SEASONAL[calendarMonth];
    if (once) add(on(once[0]), once[1], once[2], once[3]);
  }

  transactions.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  transactions.forEach((t, i) => (t.id = 's' + (transactions.length - i)));

  return {
    version: 1,
    household: 'The Marlowe household',
    theme: 'auto',
    categories: SAMPLE_CATEGORIES.map((c) => ({ ...c })),
    transactions,
    bills: SAMPLE_BILLS.map((b) => ({ ...b })),
    goals: SAMPLE_GOALS.map((g) => ({ ...g })),
    debts: SAMPLE_DEBTS.map((d) => ({ ...d })),
    payoff: { strategy: 'avalanche', extra: 20000 },
    // A first scenario to look at: trim eating out and groceries a little.
    whatIf: { income: 0, changes: { dining: -9000, groceries: -6000 }, oneOff: 0 },
  };
}
