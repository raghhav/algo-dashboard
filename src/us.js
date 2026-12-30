const usd = (n, d = 0) => n == null || isNaN(n) ? '—' : (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const susd = n => n == null || isNaN(n) ? '—' : sgn(Math.round(n)) + '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
const CAPITAL = n => usd(n);
const MONEY = { s: susd, u: usd, c: n => { const a = Math.abs(n), s = n < 0 ? '−$' : '$', f = (v, d) => String(+v.toFixed(d)); return s + (a >= 1e6 ? f(a / 1e6, 2) + 'M' : a >= 1e4 ? f(a / 1e3, 1) + 'K' : a >= 1e3 ? f(a / 1e3, 2) + 'K' : f(a, 0)); } };
const px = n => n == null || isNaN(n) ? '—' : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (n, d = 1) => n == null || isNaN(n) || !isFinite(n) ? '—' : sgn(+n.toFixed(d)) + Math.abs(n).toFixed(d) + '%';
const qty = n => n == null ? '—' : n.toLocaleString('en-US');
/* ---------- time ---------- */
const MIN = 6e4;
const T = s => { if (!s) return null; const d = Date.parse(String(s).replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1')); return isNaN(d) ? null : d; };
const clock = ms => ms == null ? '—' : new Date(ms).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true });
const when = ms => ms == null ? '—' : new Date(ms).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' }) + ', ' + clock(ms);
const etParts = (ms = Date.now()) => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(ms).map(p => [p.type, p.value]));
const etDay = () => { const p = etParts(); return `${p.year}-${p.month}-${p.day}`; };
const etDate = ms => { const p = etParts(ms); return `${p.year}-${p.month}-${p.day}`; };
const etMins = () => { const p = etParts(); return +p.hour * 60 + +p.minute; };
const weekday = () => !/Sat|Sun/.test(etParts().weekday);
function etTime(day, mins) {      // New York wall-clock time on that day, as a timestamp
  const guess = Date.parse(day + 'T00:00:00Z') + mins * MIN, p = etParts(guess + 5 * 36e5);
  return guess + (((+p.hour * 60 + +p.minute) - mins + 1440) % 1440 === 0 ? 5 : 4) * 36e5;
}
const span = ms => { const m = Math.max(1, Math.round(ms / MIN)); return m < 60 ? m + ' min' : `${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 + ' min' : ''}`; };
const dayName = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
function lineView(pts, fmt, base, label, start) {   // pts: [{x: label, y, say}]
  const box = h('div', { class: 'line' }), out = h('div', { class: 'read' }), rest = () => { const p = pts[pts.length - 1]; out.replaceChildren(h('b', { text: fmt(p.y) }), ' ', h('span', { class: 'soft', text: p.say })); }; rest();
  const draw = () => { const w = box.clientWidth; if (!w) return; const H = 210, L = 4, R = 4, ys = pts.map(p => p.y).concat(base), lo0 = Math.min(...ys), hi0 = Math.max(...ys), pd = (hi0 - lo0) * .12 || 1, lo = lo0 - pd, hi = hi0 + pd, x = i => L + (pts.length < 2 ? .5 : i / (pts.length - 1)) * (w - L - R), y = v => 14 + (hi - v) / (hi - lo) * (H - 44);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.y).toFixed(1)).join(''), hair = sv('g', { visibility: 'hidden' }, sv('line', { y1: 8, y2: H - 24, stroke: 'var(--lamp)', 'stroke-width': 2 }), sv('circle', { r: 6, fill: 'var(--lamp)', stroke: 'var(--bg)', 'stroke-width': 2 }));
    const g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': label }, sv('line', { x1: 0, x2: w, y1: y(base), y2: y(base), stroke: 'var(--soft)', 'stroke-dasharray': '2 4' }), sv('text', { x: w, y: y(base) - 5, 'text-anchor': 'end' }, start), sv('path', { d, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linejoin': 'round' }), pts.length < 40 ? sv('circle', { cx: x(pts.length - 1), cy: y(pts[pts.length - 1].y), r: 4, fill: 'var(--ink)' }) : null, sv('text', { x: 0, y: H - 6 }, pts[0].x), pts.length > 1 ? sv('text', { x: w, y: H - 6, 'text-anchor': 'end' }, pts[pts.length - 1].x) : null, hair);
    const mv = e => { const r = g.getBoundingClientRect(), i = Math.max(0, Math.min(pts.length - 1, Math.round(((e.clientX - r.left) - L) / (r.width - L - R) * (pts.length - 1)))), p = pts[i]; hair.setAttribute('visibility', 'visible'); hair.setAttribute('transform', `translate(${x(i)} 0)`); hair.children[1].setAttribute('cy', y(p.y)); out.replaceChildren(h('b', { text: fmt(p.y) }), ' ', h('span', { class: 'soft', text: p.say })); };
    g.addEventListener('pointermove', mv); g.addEventListener('pointerdown', mv); g.addEventListener('pointerleave', () => { hair.setAttribute('visibility', 'hidden'); rest(); }); box.replaceChildren(g); };
  new ResizeObserver(draw).observe(box); return h('div', null, out, box);
}
/* ---------- what the US pages share ---------- */
const nyMins = (day, ms) => ms == null ? null : 570 + (ms - etTime(day, 570)) / MIN;
const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const US = {
  region: 'us', repo: 'raghhav/usalgo', branch: 'live', every: 20, charges: 'charges', cents: 2, zone: 'New York time', whenHead: 'Entry (Indian time)',
  openHours: () => { const m = etMins(); return weekday() && m >= 550 && m <= 1000; },
  hours: [[570, 600], [600, 660], [660, 720], [720, 780], [780, 840], [840, 900], [900, 960]], windows: [['Open', 570, 660], ['Mid-day', 660, 840], ['Close', 840, 960]],
};
