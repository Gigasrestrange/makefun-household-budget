// CSV in and out: write tables as CSV text, read CSV text (quotes, commas and line breaks inside
// fields), and turn imported rows into transactions without duplicating what is already there.
import { categoryOf } from './budget-math.js';

const cell = (value) => (/[",\n\r]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value));
export const toCsv = (rows) => rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';

/** Parse CSV text into rows of strings. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const source = text.replace(/^﻿/, '');
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') (field += '"'), i++;
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') (row.push(field), (field = ''));
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((f) => f.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== '')) rows.push(row);
  return rows;
}

export const TRANSACTION_COLUMNS = ['date', 'payee', 'category', 'type', 'amount', 'note'];

/** Every transaction as CSV, newest first; amounts in dollars, type is income, expense or saving. */
export function transactionsToCsv(state, transactions = state.transactions) {
  const rows = transactions.map((t) => {
    const c = categoryOf(state, t.cat);
    return [t.date, t.payee, c.name, c.kind, (t.amount / 100).toFixed(2), t.note || ''];
  });
  return toCsv([TRANSACTION_COLUMNS, ...rows]);
}

function readDate(text) {
  const t = text.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (!m && (m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t))) m = [0, m[3], m[1], m[2]];
  if (!m) return null;
  const iso = `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
  return isNaN(new Date(iso + 'T00:00')) ? null : iso;
}

/**
 * Read transactions from CSV text with a header row naming at least date, payee and amount.
 * Returns { transactions, newCategories, skipped, problems } and changes nothing itself.
 */
export function readTransactionsCsv(state, text) {
  const [header, ...rows] = parseCsv(text);
  const result = { transactions: [], newCategories: [], skipped: 0, problems: [] };
  if (!header) return { ...result, problems: ['The file is empty.'] };
  const column = (name) => header.findIndex((h) => h.trim().toLowerCase() === name);
  const at = { date: column('date'), payee: column('payee'), category: column('category'), type: column('type'), amount: column('amount'), note: column('note') };
  if (at.payee < 0) at.payee = column('description');
  if (at.date < 0 || at.payee < 0 || at.amount < 0) return { ...result, problems: ['The first row must name the columns: date, payee, amount (category, type and note are optional).'] };
  const existing = new Set(state.transactions.map((t) => `${t.date}|${t.payee}|${t.cat}|${t.amount}`));
  const categories = [...state.categories];

  rows.forEach((row, index) => {
    const date = readDate(row[at.date] || '');
    const payee = (row[at.payee] || '').trim();
    const raw = Number((row[at.amount] || '').replace(/[$,\s]/g, ''));
    if (!date || !payee || !isFinite(raw) || raw === 0) return result.problems.push(`Row ${index + 2}: needs a date (YYYY-MM-DD), a payee and an amount.`);
    const name = (row[at.category] || '').trim();
    const type = (row[at.type] || '').trim().toLowerCase();
    let category = categories.find((c) => c.name.toLowerCase() === name.toLowerCase() || c.id === name.toLowerCase());
    if (!category && !name) category = categories.find((c) => c.id === (type === 'income' ? 'other-income' : 'household')) || categories[0];
    if (!category) {
      category = { id: 'c-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, kind: type === 'income' ? 'income' : 'expense', color: '#6b8f71', icon: 'dot', limit: 0 };
      categories.push(category);
      result.newCategories.push(category);
    }
    const transaction = { date, payee, cat: category.id, amount: Math.round(Math.abs(raw) * 100) };
    const note = (row[at.note] || '').trim();
    if (note) transaction.note = note;
    const key = `${date}|${payee}|${category.id}|${transaction.amount}`;
    if (existing.has(key)) return result.skipped++;
    existing.add(key);
    result.transactions.push(transaction);
  });
  return result;
}
