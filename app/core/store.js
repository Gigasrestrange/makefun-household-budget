// The household's data: one object kept in localStorage, seeded with the sample household on a first
// visit (the sample generator is only fetched then). Every storage access is guarded, so Larder still works (in memory) where storage is blocked.
import { currentMonth } from './money.js';
import { latestMonth } from './budget-math.js';

const STORAGE_KEY = 'larder.household.v1';
const listeners = new Set();
let state = null;
let idCounter = 0;

/** What the pages are looking at right now; not saved. */
export const view = { month: currentMonth() };

function readSavedState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved && saved.version === 1 && Array.isArray(saved.transactions) ? saved : null;
  } catch {
    return null;
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

const sampleHousehold = async () => (await import('./sample-household.js')).buildSampleHousehold();

/** Load the saved household, or start the sample one. Call once before anything reads the state. */
export async function openHousehold() {
  state = readSavedState();
  if (!state) {
    state = await sampleHousehold();
    saveState();
  }
  // Open on the latest month that has entries, so a visit on a later date never starts on a blank month.
  view.month = latestMonth(state);
  return state;
}

export const getState = () => state;

/** Change the data, save it and tell the open page to redraw. */
export function changeState(mutate) {
  mutate(getState());
  saveState();
  listeners.forEach((listener) => listener(state));
}

export const onStateChange = (listener) => listeners.add(listener);

export async function resetToSampleHousehold() {
  const theme = state.theme;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable: the in-memory copy is replaced below */
  }
  state = await sampleHousehold();
  view.month = latestMonth(state);
  changeState((s) => (s.theme = theme));
}

export const newId = (prefix) => `${prefix}-${Date.now().toString(36)}${(idCounter++).toString(36)}`;

/** Add a record to one of the lists (transactions, bills, goals, debts, categories). */
export function addRecord(list, record) {
  const saved = { id: newId(list[0]), ...record };
  changeState((s) => s[list].unshift(saved));
  return saved;
}

export function updateRecord(list, id, patch) {
  changeState((s) => Object.assign(s[list].find((r) => r.id === id) || {}, patch));
}

/** Remove a record and return a function that puts it back (for Undo). */
export function removeRecord(list, id) {
  const index = getState()[list].findIndex((r) => r.id === id);
  if (index < 0) return () => {};
  const [removed] = getState()[list].slice(index, index + 1);
  changeState((s) => s[list].splice(index, 1));
  return () => changeState((s) => s[list].splice(Math.min(index, s[list].length), 0, removed));
}
