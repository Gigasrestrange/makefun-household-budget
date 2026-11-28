// Shared interface pieces: safe text, Larder's own icon set, the toast with Undo, the add/edit form
// dialog used by every page, progress bars and file download.
import { moneyInputValue, parseMoney } from './money.js';

export const escapeHtml = (text) =>
  String(text ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

// Line icons drawn for Larder on a 24-unit grid.
const ICON_PATHS = {
  dashboard: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  budget: 'M4 7h9m4 0h3M4 17h3m4 0h9M15 4.5v5M9 14.5v5',
  transactions: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  bills: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4',
  goals: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  debt: 'M4 5v14h16M7 8l4 4 3-1 5 5',
  whatif: 'M5 20V4M5 12h5c5 0 6-3 9-7M5 12h5c5 0 6 3 9 7',
  reports: 'M6 3h9l4 4v14H6zM9 17v-4M12 17v-7M15 17v-2',
  plus: 'M12 5v14M5 12h14',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  download: 'M12 4v11m0 0l-4-4m4 4l4-4M5 20h14',
  upload: 'M12 16V5m0 0L8 9m4-4l4 4M5 20h14',
  theme: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  check: 'M5 12l5 5 9-10',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  basket: 'M4 9h16l-2 11H6zM9 9l3-5 3 5',
  kite: 'M12 3l6 7-6 9-6-9zM12 19c0 2 2 1 2 3',
  card: 'M3 6h18v12H3zM3 10h18M7 15h4',
  car: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  fork: 'M7 3v8a2 2 0 0 0 4 0V3M9 11v10M17 3c-2 2-2 6 0 9v9',
  shirt: 'M8 4L3 7l2 4 2-1v10h10V10l2 1 2-4-5-3c-1 2-5 2-6 0z',
  star: 'M12 4l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  gift: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7C10 3 6 4 8 7M12 7c2-4 6-3 4 0',
  jar: 'M8 3h8v3H8zM7 6h10c1 1 2 2 2 4v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-8c0-2 1-3 2-4zM5 12h14',
  wallet: 'M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4zM4 7V5h12M15 13h2',
  dot: 'M12 12h.01',
};
export const ICON_NAMES = ['home', 'basket', 'kite', 'card', 'car', 'bolt', 'fork', 'shirt', 'star', 'heart', 'gift', 'jar', 'wallet', 'dot'];

export const icon = (name, size = 20) =>
  `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON_PATHS[name] || ICON_PATHS.dot}"/></svg>`;

/** The coloured tile that marks a category. */
export const categoryBadge = (category) => `<span class="badge" style="--c:${escapeHtml(category.color)}">${icon(category.icon, 16)}</span>`;

/** A labelled progress bar; turns amber near the limit and red past it. */
export function progressBar(ratio, label, color) {
  const percent = Math.round(ratio * 100);
  // Past the limit the bar is full: the coloured part runs up to a marker at the limit, the rest is red.
  const fill = ratio > 1 ? 100 / ratio : Math.min(100, percent);
  return `<div class="bar${ratio > 1 ? ' over' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, percent)}" aria-label="${escapeHtml(label)}: ${percent}%${ratio > 1 ? ', over the limit' : ''}"><span style="width:${fill.toFixed(1)}%${color ? `;background:${escapeHtml(color)}` : ''}"></span></div>`;
}

/** An empty state that says what is missing and offers the next step. */
export const emptyState = (iconName, title, hint = '', action = '') =>
  `<div class="empty-state">${icon(iconName, 26)}<p><b>${title}</b>${hint ? `<br>${hint}` : ''}</p>${action}</div>`;

let toastTimer;
/** A short message at the bottom of the screen, with an Undo button when `undo` is given. */
export function showToast(message, undo, mark = 'check') {
  const toast = document.getElementById('toast');
  toast.innerHTML = `${icon(mark, 16)}<span>${escapeHtml(message)}</span>${undo ? '<button type="button" class="link">Undo</button>' : ''}`;
  toast.hidden = false;
  if (undo)
    toast.querySelector('button').onclick = () => {
      undo();
      showToast('Undone.');
    };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.hidden = true), undo ? 8000 : 4000);
}

function fieldHtml(field, value) {
  const id = 'f-' + field.name;
  const attrs = `id="${id}" name="${field.name}"${field.required === false ? '' : ' required'}`;
  let control;
  if (field.type === 'select') {
    const option = (o) => `<option value="${escapeHtml(o.value)}"${o.value === value ? ' selected' : ''}>${escapeHtml(o.label)}</option>`;
    const groups = [...new Set(field.options.map((o) => o.group || ''))];
    control = `<select ${attrs}>${groups
      .map((g) => {
        const options = field.options.filter((o) => (o.group || '') === g).map(option).join('');
        return g ? `<optgroup label="${escapeHtml(g)}">${options}</optgroup>` : options;
      })
      .join('')}</select>`;
  } else if (field.type === 'checkbox') {
    return `<label class="check"><input type="checkbox" id="${id}" name="${field.name}"${value ? ' checked' : ''}> ${escapeHtml(field.label)}</label>`;
  } else if (field.type === 'money') {
    control = `<span class="money-input"><span aria-hidden="true">$</span><input ${attrs} type="number" inputmode="decimal" min="${field.min ?? 0.01}" step="0.01" value="${value == null ? '' : moneyInputValue(value)}"></span>`;
  } else {
    const range = (field.min != null ? ` min="${field.min}"` : '') + (field.max != null ? ` max="${field.max}"` : '') + (field.step ? ` step="${field.step}"` : '');
    control = `<input ${attrs} type="${field.type || 'text'}"${range}${field.type === 'text' || !field.type ? ' maxlength="60"' : ''} value="${escapeHtml(value ?? '')}">`;
  }
  return `<div class="field"><label for="${id}">${escapeHtml(field.label)}</label>${control}${field.hint ? `<small>${escapeHtml(field.hint)}</small>` : ''}</div>`;
}

/**
 * Open the form dialog. `fields` are { name, label, type: text|money|number|date|select|checkbox|color }.
 * `onSubmit` receives the values (money in cents) and may return a message to show as an error.
 */
export function openFormDialog({ title, fields, values = {}, submitLabel = 'Save', onSubmit }) {
  const dialog = document.getElementById('form-dialog');
  dialog.innerHTML = `<form method="dialog" novalidate>
    <h2 id="form-title">${escapeHtml(title)}</h2>
    ${fields.map((f) => fieldHtml(f, values[f.name])).join('')}
    <p class="form-error" role="alert" hidden></p>
    <div class="actions"><button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn primary">${escapeHtml(submitLabel)}</button></div>
  </form>`;
  const form = dialog.querySelector('form');
  const error = dialog.querySelector('.form-error');
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  form.onsubmit = (event) => {
    event.preventDefault();
    const result = {};
    let problem = form.checkValidity() ? '' : 'Please fill in every field with a valid value.';
    for (const f of fields) {
      const input = form.elements[f.name];
      if (f.type === 'checkbox') result[f.name] = input.checked;
      else if (f.type === 'money') result[f.name] = parseMoney(input.value);
      else if (f.type === 'number') result[f.name] = Number(input.value);
      else result[f.name] = input.value.trim();
    }
    if (!problem) problem = onSubmit(result) || '';
    if (problem) {
      error.textContent = problem;
      error.hidden = false;
    } else dialog.close();
  };
  dialog.showModal();
}

/** Ask before something that replaces a lot of data: says what will happen and names the button for it. */
export function confirmAction({ title, text, confirmLabel, onConfirm }) {
  const dialog = document.getElementById('form-dialog');
  dialog.innerHTML = `<form method="dialog"><h2 id="form-title">${escapeHtml(title)}</h2><p style="margin-bottom:16px">${escapeHtml(text)}</p>
    <div class="actions"><button type="submit" class="btn ghost" value="cancel">Keep my data</button><button type="submit" class="btn primary" value="confirm">${escapeHtml(confirmLabel)}</button></div></form>`;
  dialog.onclose = () => {
    dialog.onclose = null;
    if (dialog.returnValue === 'confirm') onConfirm();
  };
  dialog.returnValue = '';
  dialog.showModal();
}

/** Save text as a file on the visitor's device. */
export function downloadTextFile(name, text, type = 'text/csv') {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
