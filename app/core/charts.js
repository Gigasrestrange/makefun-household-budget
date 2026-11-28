// Charts drawn as SVG in code: a donut, grouped bars and lines on shared axes. Every data mark has a
// tooltip (hover, touch or focus) and can be reached with Tab and walked with the arrow keys.
import { escapeHtml } from './ui.js';

const mark = (tip, first) => `class="pt" tabindex="${first ? 0 : -1}" role="img" aria-label="${escapeHtml(tip)}" data-tip="${escapeHtml(tip)}"`;

const legendHtml = (items) =>
  `<figcaption class="legend">${items.map((s) => `<span><i style="background:${s.color}${s.dashed ? ';opacity:.55' : ''}"></i>${escapeHtml(s.name)}${s.latest ? `<b>${escapeHtml(s.latest)}</b>` : ''}</span>`).join('')}</figcaption>`;

/** Donut of parts [{ name, value, color, tip }] with a figure in the middle. */
export function donutChart(parts, { title, centerValue, centerLabel }) {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  const point = (angle, radius) => `${(100 + radius * Math.sin(angle)).toFixed(2)} ${(100 - radius * Math.cos(angle)).toFixed(2)}`;
  let angle = 0;
  let first = true;
  const slices = parts
    .filter((p) => p.value > 0)
    .map((p) => {
      const sweep = Math.min((p.value / total) * Math.PI * 2, Math.PI * 2 - 0.0001);
      const [a0, a1] = [angle, angle + sweep];
      angle = a1;
      const large = sweep > Math.PI ? 1 : 0;
      const path = `M${point(a0, 92)}A92 92 0 ${large} 1 ${point(a1, 92)}L${point(a1, 58)}A58 58 0 ${large} 0 ${point(a0, 58)}Z`;
      const html = `<path ${mark(p.tip, first)} d="${path}" fill="${p.color}"/>`;
      first = false;
      return html;
    })
    .join('');
  return `<svg class="donut" viewBox="0 0 200 200" role="group" aria-label="${escapeHtml(title)}">
    ${slices || '<circle cx="100" cy="100" r="75" fill="none" stroke="var(--line)" stroke-width="34"/>'}
    <text x="100" y="98" text-anchor="middle" class="donut-value">${escapeHtml(centerValue)}</text>
    <text x="100" y="118" text-anchor="middle" class="donut-label">${escapeHtml(centerLabel)}</text>
  </svg>`;
}

/** A tidy axis: [lowest tick, highest tick, step] covering min..max in about four steps. */
function niceScale(min, max) {
  if (max - min <= 0) max = min + 100;
  const rough = (max - min) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * power >= rough) * power;
  return [Math.floor(min / step) * step, Math.ceil(max / step) * step, step];
}

/**
 * Bars and lines on one pair of axes.
 * labels: x labels; series: [{ name, color, values, type: 'bar' | 'line', dashed, endLabel, latest }]
 * (endLabel is written at a line's last point, latest is the newest value shown beside the legend name);
 * reference: { value, label, text } draws a named dashed line across the plot (a budget, a target);
 * formatValue for tooltips, formatAxis for the y axis, tipLabels for fuller x names in tooltips.
 */
export function axisChart({ title, labels, series, formatValue, formatAxis = formatValue, tipLabels = labels, height = 230, yLabel = '', everyLabel = false, wide = false, reference = null }) {
  // Drawn at the size it is shown, so text stays readable: narrow on a phone, wide in a full-width card.
  const phone = matchMedia('(max-width: 860px)').matches;
  const W = phone ? 350 : wide ? 980 : 500;
  if (phone) height = Math.min(height, 210);
  // A reference line is named in the right margin, so the plot gives up some room for it.
  const box = { left: 46, right: reference ? 58 : 8, top: yLabel ? 26 : 12, bottom: 26 };
  const plotW = W - box.left - box.right;
  const plotH = height - box.top - box.bottom;
  const all = series.flatMap((s) => s.values).filter((v) => v != null);
  if (reference) all.push(reference.value);
  const [low, high, step] = niceScale(Math.min(0, ...all), Math.max(0, ...all));
  const y = (v) => box.top + plotH - ((v - low) / (high - low)) * plotH;
  const slot = plotW / labels.length;
  const x = (i) => box.left + slot * (i + 0.5);

  let grid = '';
  for (let v = low; v <= high + step / 2; v += step)
    grid += `<line x1="${box.left}" x2="${W - box.right}" y1="${y(v)}" y2="${y(v)}" class="${Math.abs(v) < step / 2 ? 'axis' : 'grid'}"/><text x="${box.left - 8}" y="${y(v) + 4}" text-anchor="end">${formatAxis(v)}</text>`;
  const every = everyLabel ? 1 : Math.ceil(labels.length / (phone ? 6 : wide ? 13 : 12));
  const xLabels = labels.map((l, i) => (i % every || !l ? '' : `<text x="${x(i)}" y="${height - 8}" text-anchor="middle">${escapeHtml(l)}</text>`)).join('');

  const bars = series.filter((s) => s.type !== 'line');
  const barW = Math.min(wide ? 30 : 24, (slot * 0.74) / Math.max(1, bars.length));
  let marks = '';
  let first = true;
  labels.forEach((_, i) => {
    bars.forEach((s, b) => {
      const v = s.values[i];
      const top = Math.min(y(v), y(0));
      const h = Math.max(1, Math.abs(y(v) - y(0)));
      const bx = x(i) - (bars.length * barW) / 2 + b * barW;
      marks += `<rect ${mark(`${tipLabels[i]} · ${s.name}: ${formatValue(v)}`, first)} x="${(bx + 1).toFixed(1)}" y="${top.toFixed(1)}" width="${(barW - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${s.color}"/>`;
      first = false;
    });
  });
  const dotEvery = Math.ceil(labels.length / 24);
  for (const s of series.filter((s) => s.type === 'line')) {
    const last = s.values.findLastIndex((v) => v != null);
    const path = s.values.map((v, i) => (v == null ? '' : `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)).join('');
    marks += `<path d="${path}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"${s.dashed ? ' stroke-dasharray="6 5"' : ''}/>`;
    s.values.forEach((v, i) => {
      if (v == null || (i % dotEvery && i !== last)) return;
      marks += `<circle ${mark(`${tipLabels[i]} · ${s.name}: ${formatValue(v)}`, first)} cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="3.5" fill="var(--card)" stroke="${s.color}" stroke-width="2"/>`;
      first = false;
    });
  }
  return `<figure class="chart"><svg viewBox="0 0 ${W} ${height}" role="group" aria-label="${escapeHtml(title)}. Use the arrow keys to move between values.">
    ${yLabel ? `<text x="4" y="11" class="unit">${escapeHtml(yLabel)}</text>` : ''}${grid}${xLabels}${marks}${annotations()}</svg>${legendHtml(series)}</figure>`;

  /** The dashed reference line with its name, and the label on each series' latest value (`endLabel`). */
  function annotations() {
    let notes = '';
    if (reference) {
      const ry = y(reference.value).toFixed(1);
      notes += `<line x1="${box.left}" x2="${W - box.right + 4}" y1="${ry}" y2="${ry}" class="ref"/><text x="${W - box.right + 7}" y="${ry - 2}" class="note">${escapeHtml(reference.label)}<tspan x="${W - box.right + 7}" dy="12">${escapeHtml(reference.text)}</tspan></text>`;
    }
    // A line's end label keeps clear of the line itself: up and to the left of the last point when the
    // line rises, up and to the right when it falls, or lifted above the tail when there is no room right.
    for (const s of series) {
      if (!s.endLabel || s.type !== 'line') continue;
      const i = s.values.findLastIndex((v) => v != null);
      const falling = i > 0 && s.values[i - 1] > s.values[i];
      const fitsRight = x(i) + 9 + s.endLabel.length * 6.3 < W;
      // `labelBelow` puts the label under the point, for the lower of two lines that end close together.
      const [dx, dy, anchor] = s.labelBelow ? [0, 22, 'end'] : !falling ? [-9, -9, 'end'] : fitsRight ? [9, -9, 'start'] : [0, -32, 'end'];
      notes += `<text x="${(x(i) + dx).toFixed(1)}" y="${(y(s.values[i]) + dy).toFixed(1)}" text-anchor="${anchor}" class="note">${escapeHtml(s.endLabel)}</text>`;
    }
    return notes;
  }
}

/** One tooltip for every chart mark on the page, plus arrow-key movement between marks. */
export function installChartTooltips() {
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.append(tip);
  const hide = () => (tip.hidden = true);
  const show = (el) => {
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, r.left + r.width / 2 - tip.offsetWidth / 2));
    const top = r.top - tip.offsetHeight - 8;
    tip.style.left = left + 'px';
    tip.style.top = (top < 8 ? r.bottom + 8 : top) + 'px';
  };
  const target = (event) => (event.target.closest ? event.target.closest('[data-tip]') : null);
  document.addEventListener('pointerover', (e) => (target(e) ? show(target(e)) : hide()));
  document.addEventListener('focusin', (e) => (target(e) ? show(target(e)) : hide()));
  document.addEventListener('scroll', hide, true);
  document.addEventListener('keydown', (e) => {
    const el = target(e);
    const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape') hide();
    if (!el || !move || !el.classList.contains('pt')) return;
    const marks = [...el.closest('svg').querySelectorAll('.pt')];
    const next = marks[(marks.indexOf(el) + move + marks.length) % marks.length];
    e.preventDefault();
    el.tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
  });
}
