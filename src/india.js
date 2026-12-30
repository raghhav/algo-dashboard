const inr = (n, d = 0) => n == null || isNaN(n) ? '—' : (n < 0 ? '−\u2060' : '') + '₹' + Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
// U+2060 (word joiner) keeps the sign and the ₹ on one line
const sinr = n => n == null || isNaN(n) ? '—' : (Math.round(n) ? sgn(n) + '\u2060' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');
const px = n => n == null || isNaN(n) ? '—' : n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (n, d = 2) => n == null || !isFinite(n) ? '—' : sgn(+n.toFixed(d)) + Math.abs(n).toFixed(d) + '%';
const qty = n => n == null ? '—' : n.toLocaleString('en-IN');
function short(n) {
  const a = Math.abs(n), s = n < 0 ? '−' : '', f = (v, d) => String(+v.toFixed(d));
  return s + (a >= 1e7 ? f(a / 1e7, 2) + 'Cr' : a >= 1e5 ? f(a / 1e5, 2) + 'L' : a >= 1e3 ? f(a / 1e3, 1) + 'K' : f(a, 0));
}
const compact = n => (n < 0 ? '−₹' : '₹') + short(Math.abs(n));
const CAPITAL = n => n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)} crore` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)} lakh` : inr(n);
const MONEY = { s: sinr, u: inr, c: compact };
const dayName = d => d ? `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(d + 'T00:00:00Z').getUTCDay()]}, ${dshort(d)}` : '';
const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const istNow = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
const mins = t => { if (!t) return null; const [a, b, c] = t.split(':').map(Number); return a * 60 + b + (c || 0) / 60; };
const clock = m => { if (m == null) return '—'; m = Math.floor(m + 1e-6); const H = Math.floor(m / 60); return `${H % 12 || 12}:${String(m % 60).padStart(2, '0')} ${H < 12 ? 'am' : 'pm'}`; };
const span = m => { m = Math.max(0, Math.round(m)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
function parseCSV(text) {
  if (!text) return [];
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const head = rows.shift() || [];
  return rows.filter(r => r.length > 1 || r[0] !== '').map(r => Object.fromEntries(head.map((k, i) => [k, r[i] ?? ''])));
}
function lineView(pts, { fmt, base, label, height = 210, onpick, tick = compact, flat }) {   // pts: [{x: label, y, say}]
  const out = h('div', { class: 'cap' }), rest = () => { cur = null; tell(pts.at(-1)); }; let cur = null;
  const tell = p => { out.replaceChildren(h('b', { class: flat ? '' : cls(p.y - base), text: fmt(p.y) }), ' ', h('span', { class: 'soft', text: p.say })); };
  const box = plot(w => {
    const H = height, L = 52, R = 16, ys = pts.map(p => p.y).concat(base), lo0 = Math.min(...ys), hi0 = Math.max(...ys), pd = (hi0 - lo0) * .1 || 1, lo = lo0 - pd, hi = hi0 + pd;
    const x = i => L + (pts.length < 2 ? .5 : i / (pts.length - 1)) * (w - L - R), y = v => 12 + (hi - v) / (hi - lo) * (H - 40), d = pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.y).toFixed(1)).join('');
    const area = d + `L${x(pts.length - 1)} ${y(base)}L${x(0)} ${y(base)}Z`, id = 'c' + Math.random().toString(36).slice(2, 8);
    const hair = sv('g', { visibility: 'hidden' }, sv('line', { y1: 6, y2: H - 24, stroke: 'var(--lamp)', 'stroke-width': 2 }), sv('circle', { r: 6, fill: 'var(--lamp)', stroke: 'var(--panel)', 'stroke-width': 2 }));
    const g = sv('svg', { class: 'drag', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', tabindex: 0, 'aria-label': label },
      sv('defs', null, sv('clipPath', { id: id + 'u' }, sv('rect', { x: 0, y: 0, width: w, height: Math.max(0, y(base)) })), sv('clipPath', { id: id + 'd' }, sv('rect', { x: 0, y: y(base), width: w, height: H }))),
      niceTicks(lo, hi, 3).map(v => [sv('line', { x1: L, x2: w - R, y1: y(v), y2: y(v), stroke: 'var(--line)', 'stroke-width': 1, opacity: .6 }), sv('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, tick(v))]),
      flat ? null : sv('path', { d: area, fill: 'var(--gain-wash)', 'clip-path': `url(#${id}u)` }), flat ? null : sv('path', { d: area, fill: 'var(--loss-wash)', 'clip-path': `url(#${id}d)` }),
      sv('line', { x1: L, x2: w - R, y1: y(base), y2: y(base), stroke: 'var(--soft)', 'stroke-dasharray': '2 4' }),
      sv('path', { d, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), sv('circle', { cx: x(pts.length - 1), cy: y(pts.at(-1).y), r: 4, fill: 'var(--ink)' }),
      sv('text', { x: L, y: H - 6 }, pts[0].x), pts.length > 1 ? sv('text', { x: w - R, y: H - 6, 'text-anchor': 'end' }, pts.at(-1).x) : null, hair);
    const show = i => { cur = clamp(i, 0, pts.length - 1); const p = pts[cur]; hair.setAttribute('visibility', 'visible'); hair.setAttribute('transform', `translate(${x(cur)} 0)`); hair.children[1].setAttribute('cy', y(p.y)); tell(p); };
    const hide = () => { hair.setAttribute('visibility', 'hidden'); rest(); }, near = e => Math.round((at(g, e, w, H)[0] - L) / (w - L - R) * (pts.length - 1));
    g.addEventListener('pointermove', e => show(near(e))); g.addEventListener('pointerdown', e => show(near(e))); g.addEventListener('pointerleave', hide); g.addEventListener('blur', hide);
    if (onpick) g.addEventListener('click', e => onpick(pts[clamp(near(e), 0, pts.length - 1)]));
    g.addEventListener('keydown', e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); show((cur ?? pts.length - 1) + k); } else if (e.key === 'Escape') hide(); else if (e.key === 'Enter' && onpick && cur != null) onpick(pts[cur]); });
    return g;
  });
  rest();
  return { box, out };
}
/* ---------- what the India pages share ---------- */
const INDIA = {
  region: 'in', repo: 'raghhav/intraday-algo', every: 10, charges: 'charges', zone: 'Indian time',
  openHours: () => { const n = istNow(), t = n.getHours() * 60 + n.getMinutes(); return n.getDay() % 6 > 0 && t >= 510 && t <= 960; },
  hours: [[555, 600], [600, 660], [660, 720], [720, 780], [780, 840], [840, 900]], windows: [['Open', 555, 660], ['Mid-day', 660, 810], ['Close', 810, 900]],
};
const bestReached = (list, get) => ({ title: 'Best point the trade reached', sub: 'How far it went in our favour before it closed, in units of planned risk', pin: 'R at best', noun: 'Best point', order: list.map(x => x[1]), of: t => { const v = get(t.raw); return v == null ? null : list.find(x => v < x[0])[1]; } });
