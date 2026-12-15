/**
 * Inline SVG charts for the downloadable report.
 *
 * Everything is drawn as plain SVG in the document: no script, no external library, no
 * network request. That keeps the report one self-contained file that opens offline and
 * prints cleanly to PDF.
 */

export interface Slice { key: string; label: string; value: number; color: string; }

function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

/** Horizontal bars, one per area, 0-100 each. Good for comparing areas at a glance. */
export function barsChart(items: { key: string; label: string; score: number | null; weight?: number }[], opts: { max?: number; rtl?: boolean } = {}): string {
  if (!items.length) return '';
  const max = opts.max ?? 100;
  const rowH = 30;
  const labelW = 118;
  const h = items.length * rowH + 8;
  const barX = labelW;
  const barW = 100 - 0;
  const width = 420;
  const trackW = width - barX - 34;
  const color = (s: number | null) => (s == null ? '#c7c7cc' : s >= 90 ? '#1f9d55' : s >= 50 ? '#c77700' : '#d93025');
  const rows = items.map((it, i) => {
    const y = i * rowH + 4;
    const w = it.score == null ? 0 : Math.max(2, (Math.min(it.score, max) / max) * trackW);
    return `<g>
      <text x="0" y="${y + 18}" font-size="12" fill="#6e6e73">${esc(it.label)}</text>
      <rect x="${barX}" y="${y + 7}" width="${trackW}" height="10" rx="5" fill="#f0f0f3"/>
      <rect x="${barX}" y="${y + 7}" width="${w}" height="10" rx="5" fill="${color(it.score)}"/>
      <text x="${width - 4}" y="${y + 17}" font-size="12" font-weight="700" text-anchor="end" fill="#1d1d1f">${it.score ?? '—'}</text>
    </g>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${width} ${h}" width="100%" role="img" aria-label="Score by area">${rows}</svg>`;
}

/** A donut of passed / warnings / failed, with the totals in the middle. */
export function donutChart(slices: Slice[], centerLabel: string): string {
  const total = slices.reduce((n, s) => n + s.value, 0) || 1;
  const size = 190;
  const sw = 26;
  const r = size / 2 - sw / 2 - 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const arcs = slices.map((s) => {
    const len = (s.value / total) * c;
    const a = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${sw}"
      stroke-dasharray="${len} ${c - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${size / 2} ${size / 2})"><title>${esc(s.label)}: ${s.value}</title></circle>`;
    offset += len;
    return a;
  }).join('');
  return `<svg class="chart donut" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Findings by status">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#f0f0f3" stroke-width="${sw}"/>
    ${arcs}
    <text x="50%" y="47%" text-anchor="middle" font-size="30" font-weight="700" fill="#1d1d1f">${esc(centerLabel)}</text>
    <text x="50%" y="62%" text-anchor="middle" font-size="11" fill="#6e6e73">findings</text>
  </svg>`;
}

/** One stacked bar showing the pass/warn/fail mix per area. Reads well when there are many areas. */
export function stackedChart(items: { label: string; pass: number; warn: number; fail: number }[]): string {
  if (!items.length) return '';
  const rowH = 26;
  const labelW = 118;
  const width = 420;
  const trackW = width - labelW - 8;
  const h = items.length * rowH + 6;
  const rows = items.map((it, i) => {
    const y = i * rowH + 4;
    const total = Math.max(1, it.pass + it.warn + it.fail);
    const wp = (it.pass / total) * trackW;
    const ww = (it.warn / total) * trackW;
    const wf = (it.fail / total) * trackW;
    return `<g><text x="0" y="${y + 15}" font-size="12" fill="#6e6e73">${esc(it.label)}</text>
      <rect x="${labelW}" y="${y + 6}" width="${trackW}" height="10" rx="5" fill="#f0f0f3"/>
      <rect x="${labelW}" y="${y + 6}" width="${wp}" height="10" rx="5" fill="#1f9d55"/>
      <rect x="${labelW + wp}" y="${y + 6}" width="${ww}" height="10" fill="#e8a200"/>
      <rect x="${labelW + wp + ww}" y="${y + 6}" width="${wf}" height="10" rx="5" fill="#d93025"/>
    </g>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${width} ${h}" width="100%" role="img" aria-label="Pass, warning and failure mix by area">${rows}</svg>`;
}

/** A small colour legend under a chart. */
export function legend(items: { label: string; color: string; value?: number }[]): string {
  return `<div class="legend">${items.map((i) => `<span><i style="background:${i.color}"></i>${esc(i.label)}${i.value == null ? '' : ` <b>${i.value}</b>`}</span>`).join('')}</div>`;
}

/** The CSS for the charts, kept next to the markup that uses it. */
export const CHART_CSS = `
  .charts { display:grid; grid-template-columns:1fr 1fr; gap:26px; margin-top:8px; break-inside:avoid; }
  .charts.one { grid-template-columns:1fr; }
  .chart-card { border:1px solid var(--hair); border-radius:16px; padding:16px 18px; break-inside:avoid; }
  .chart-card h3 { margin:0 0 10px; font-size:15px; }
  .chart { display:block; overflow:visible; }
  .donut { margin:0 auto; }
  .legend { display:flex; flex-wrap:wrap; gap:14px; margin-top:12px; font-size:12px; color:var(--muted); }
  .legend span { display:inline-flex; align-items:center; gap:6px; }
  .legend i { width:10px; height:10px; border-radius:3px; display:inline-block; }
  .legend b { color:var(--ink); }
  @media (max-width:680px) { .charts { grid-template-columns:1fr; } }
`;
