/* ---------- charts and tables: every number also appears in a table or label, so no value needs a hover ---------- */
let tipEl = null;
function tip(e, title, rows) {
  if (!tipEl) { tipEl = h('div', { class: 'tip', role: 'status' }); document.body.append(tipEl); }
  tipEl.hidden = false; tipEl.replaceChildren(h('b', { text: title }), ...(rows || []).filter(Boolean).map(([k, v, c]) => h('div', null, h('span', { text: k }), h('span', { class: c || '', text: v }))));
  const r = tipEl.getBoundingClientRect(), b = e.clientX == null || !e.clientX && !e.clientY ? e.target.getBoundingClientRect() : { left: e.clientX, right: e.clientX, top: e.clientY };
  tipEl.style.left = clamp(b.right + 14 + r.width > innerWidth ? b.left - r.width - 14 : b.right + 14, 6, Math.max(6, innerWidth - r.width - 6)) + 'px'; tipEl.style.top = clamp(b.top - r.height - 12 < 6 ? b.top + 18 : b.top - r.height - 12, 6, Math.max(6, innerHeight - r.height - 6)) + 'px';
}
const untip = () => { if (tipEl) tipEl.hidden = true; };
addEventListener('scroll', untip, { passive: true });
function hover(el, title, rows) { const f = e => tip(e, title, rows()); el.addEventListener('pointerenter', f); el.addEventListener('pointermove', f); el.addEventListener('focus', f); el.addEventListener('pointerleave', untip); el.addEventListener('blur', untip); return el; }
const chart = draw => { const b = plot(draw); b.className = 'chart'; return b; };
const keys = (list, end) => h('div', { class: 'keys' + (end ? ' end' : '') }, list.map(([c, t]) => h('span', null, h('i', { style: `background:var(--${c})` }), t)));
let uid = 0;
/* a running total: pts [{ x, y, title, rows, go }], green above zero and red below it */
function areaChart(pts, { height = 340, label, stroke = 'act', dots = pts.length <= 70, base = 0, fmt = MONEY.c, xs = 4, wash }) {
  return chart(w => {
    const small = w < 460, H = innerWidth < 640 ? Math.min(height, 250) : height, ys = pts.map(p => p.y).concat(base), lo0 = Math.min(...ys), hi0 = Math.max(...ys), pd = (hi0 - lo0) * .07 || Math.abs(base) * .001 || 1, lo = lo0 < base ? lo0 - pd : base === 0 ? 0 : lo0 - pd, hi = hi0 > base ? hi0 + pd : base === 0 ? 0 : hi0 + pd, T = niceTicks(lo, hi, 4), L = 14 + Math.max(...T.map(v => fmt(v).length)) * 6.6, R = 10, B = 26, top = 10;
    const x = i => L + (pts.length < 2 ? .5 : i / (pts.length - 1)) * (w - L - R), y = v => top + (hi - v) / (hi - lo || 1) * (H - top - B), d = pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.y).toFixed(1)).join(''), area = d + `L${x(pts.length - 1)} ${y(base)}L${x(0)} ${y(base)}Z`, id = 'k' + ++uid;
    const g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', tabindex: 0, 'aria-label': label, style: 'touch-action:pan-y' }, sv('defs', null,
      ['gain', 'loss'].map((c, i) => sv('linearGradient', { id: id + c, x1: 0, x2: 0, y1: i, y2: 1 - i }, sv('stop', { offset: 0, 'stop-color': `var(--${c})`, 'stop-opacity': .3 }), sv('stop', { offset: 1, 'stop-color': `var(--${c})`, 'stop-opacity': .03 }))),
      sv('clipPath', { id: id + 'u' }, sv('rect', { x: 0, y: 0, width: w, height: Math.max(0, y(base)) })), sv('clipPath', { id: id + 'd' }, sv('rect', { x: 0, y: y(base), width: w, height: H }))),
      T.map(v => [sv('line', { x1: L, x2: w - R, y1: y(v), y2: y(v), stroke: 'var(--line)' }), sv('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, fmt(v))]),
      sv('path', { d: area, fill: wash ? `var(--${wash}-wash)` : `url(#${id}gain)`, 'clip-path': `url(#${id}u)` }), sv('path', { d: area, fill: wash ? `var(--${wash}-wash)` : `url(#${id}loss)`, 'clip-path': `url(#${id}d)` }),
      sv('line', { x1: L, x2: w - R, y1: y(base), y2: y(base), stroke: 'var(--soft)', opacity: .45 }), sv('path', { d, fill: 'none', stroke: `var(--${stroke})`, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
      dots ? pts.map((p, i) => sv('circle', { cx: x(i), cy: y(p.y), r: 2.7, fill: `var(--${stroke})` })) : null);
    const n = Math.min(small ? 3 : xs, pts.length); for (let k = 0; k < n; k++) { const i = n < 2 ? 0 : Math.round(k * (pts.length - 1) / (n - 1)); g.append(sv('text', { x: x(i), y: H - 6, 'text-anchor': n < 2 ? 'middle' : k === 0 ? 'start' : k === n - 1 ? 'end' : 'middle' }, pts[i].x)); }
    const hair = sv('g', { visibility: 'hidden' }, sv('line', { y1: top, y2: H - B, stroke: 'var(--soft)', 'stroke-dasharray': '3 3' }), sv('circle', { r: 5.5, fill: `var(--${stroke})`, stroke: 'var(--panel)', 'stroke-width': 2 })); g.append(hair); let cur = pts.length - 1;
    const show = (i, e) => { cur = clamp(i, 0, pts.length - 1); const p = pts[cur], r = g.getBoundingClientRect(); hair.setAttribute('visibility', 'visible'); hair.setAttribute('transform', `translate(${x(cur)} 0)`); hair.children[1].setAttribute('cy', y(p.y)); tip({ clientX: r.left + x(cur) * r.width / w, clientY: r.top + y(p.y) * r.height / H }, p.title || p.x, p.rows || [[label, fmt(p.y)]]); };
    const near = e => Math.round((at(g, e, w, H)[0] - L) / (w - L - R) * (pts.length - 1)), hide = () => { hair.setAttribute('visibility', 'hidden'); untip(); };
    g.addEventListener('pointermove', e => show(near(e))); g.addEventListener('pointerdown', e => show(near(e))); g.addEventListener('pointerleave', hide); g.addEventListener('blur', hide);
    g.addEventListener('keydown', e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); show(cur + k); } else if (e.key === 'Enter' && pts[cur].go) { hide(); pts[cur].go(); } });
    if (pts.some(p => p.go)) { g.style.cursor = 'pointer'; g.addEventListener('click', e => { const p = pts[clamp(near(e), 0, pts.length - 1)]; if (p.go) { hide(); p.go(); } }); }
    return g;
  });
}
/* several running totals on one scale, each starting at zero */
function overlay(series, { height = 235, label }) {
  const n = Math.max(1, ...series.map(s => s.pts.length - 1));
  return chart(w => {
    const H = height, ys = series.flatMap(s => s.pts).concat(0), lo0 = Math.min(...ys), hi0 = Math.max(...ys), pd = (hi0 - lo0) * .07 || 1, lo = lo0 - pd, hi = hi0 + pd, T = niceTicks(lo, hi, 5), L = 14 + Math.max(...T.map(v => MONEY.c(v).length)) * 6.6, R = 10, x = i => L + i / n * (w - L - R), y = v => 8 + (hi - v) / (hi - lo) * (H - 34);
    const g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': label, style: 'touch-action:pan-y' }, T.map(v => [sv('line', { x1: L, x2: w - R, y1: y(v), y2: y(v), stroke: v ? 'var(--line)' : 'var(--soft)', opacity: v ? 1 : .45 }), sv('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, MONEY.c(v))]),
      series.map(s => [sv('path', { d: s.pts.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join(''), fill: 'none', stroke: `var(--${s.color})`, 'stroke-width': 2, 'stroke-linejoin': 'round' }), s.pts.length < 70 ? s.pts.map((v, i) => sv('circle', { cx: x(i), cy: y(v), r: 2.3, fill: `var(--${s.color})` })) : null]));
    const seen = new Set(); for (let k = 0; k <= 5; k++) { const i = Math.round(k * n / 5); if (!seen.has(i)) { seen.add(i); g.append(sv('text', { x: x(i), y: H - 6, 'text-anchor': i === n ? 'end' : 'middle' }, i)); } }
    const hair = sv('line', { y1: 8, y2: H - 26, stroke: 'var(--soft)', 'stroke-dasharray': '3 3', visibility: 'hidden' }); g.append(hair);
    const show = e => { const i = clamp(Math.round((at(g, e, w, H)[0] - L) / (w - L - R) * n), 0, n); hair.setAttribute('x1', x(i)); hair.setAttribute('x2', x(i)); hair.setAttribute('visibility', 'visible'); tip(e, i ? `After trade ${i}` : 'Start', series.map(s => [s.name, i < s.pts.length ? MONEY.s(s.pts[i]) : '—', cls(s.pts[i])])); };
    g.addEventListener('pointermove', show); g.addEventListener('pointerdown', show); g.addEventListener('pointerleave', () => { hair.setAttribute('visibility', 'hidden'); untip(); }); return g;
  });
}
/* columns from a zero line: items [{ k, sub, v, rows, go }] */
function columns(items, { height = 250, label, values = items.length <= 14, names = true }) {
  return chart(w => {
    const small = w < 460, tight = w < 400 && items.length > 5, H = height, vs = items.map(i => i.v).concat(0), lo0 = Math.min(...vs), hi0 = Math.max(...vs), r0 = hi0 - lo0 || 1, lo = lo0 < 0 ? lo0 - r0 * .13 : 0, hi = hi0 > 0 ? hi0 + r0 * .1 : lo0 < 0 ? 0 : 1, T = niceTicks(lo, hi, 4), L = 14 + Math.max(...T.map(v => MONEY.c(v).length)) * 6.4, R = 4, B = names ? items.some(i => i.sub) && !tight ? 40 : 24 : 24, bw = (w - L - R) / items.length, wd = Math.max(1.5, Math.min(56, bw * (items.length > 20 ? .72 : .5))), x = i => L + (i + .5) * bw, y = v => 12 + (hi - v) / (hi - lo) * (H - 12 - B);
    const g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, role: 'group', 'aria-label': label }, T.map(v => [sv('line', { x1: L, x2: w - R, y1: y(v), y2: y(v), stroke: v ? 'var(--line)' : 'var(--soft)', opacity: v ? 1 : .45 }), sv('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, MONEY.c(v))])), step = Math.ceil(items.length * (small ? 58 : 66) / (w - L - R));
    items.forEach((it, i) => {
      const y0 = y(0), h1 = Math.max(it.v ? 1.5 : 0, Math.abs(y(it.v) - y0)), up = it.v >= 0, r = Math.min(4, h1, wd / 2), a = x(i) - wd / 2, b = a + wd, e = y0 + (up ? -h1 : h1), q = up ? r : -r;
      const c = sv('g', { class: it.go ? 'bar' : null, tabindex: 0, role: it.go ? 'link' : 'img', 'aria-label': `${it.title || it.k}, ${MONEY.s(it.v)}` }, sv('rect', { x: L + i * bw, y: 6, width: bw, height: H - B - 2, fill: 'transparent' }), it.v ? sv('path', { d: `M${a} ${y0}V${e + q}Q${a} ${e} ${a + r} ${e}H${b - r}Q${b} ${e} ${b} ${e + q}V${y0}Z`, fill: up ? 'var(--gain)' : 'var(--loss)', opacity: .92 }) : null);
      if (values && it.v != null && (bw > 48 || items.length < 4)) { const t = MONEY.s(it.v), fits = t.length * 6.3 < bw + 4; c.append(sv('text', { x: x(i), y: up ? e - 6 : e + 14, 'text-anchor': 'middle', style: `font-weight:600;font-size:11px;fill:var(--${it.v > 0 ? 'gain-ink' : it.v < 0 ? 'loss-ink' : 'soft'})` }, fits ? t : (it.v > 0 ? '+' : '') + MONEY.c(it.v))); }
      if (names) { const every = tight || items.length > 14 ? step : 1; if (i % every === 0) c.append(sv('text', { x: x(i), y: H - B + 16, 'text-anchor': 'middle', style: 'fill:var(--ink);font-weight:500;font-size:11px' }, it.k)); if (it.sub && !tight && it.sub.length * 5.4 < bw) c.append(sv('text', { x: x(i), y: H - B + 31, 'text-anchor': 'middle', style: 'font-size:10.5px' }, it.sub)); }
      hover(c, it.title || it.k, () => it.rows || [['Result', MONEY.s(it.v), cls(it.v)]]); if (it.go) { c.addEventListener('click', () => { untip(); it.go(); }); c.addEventListener('keydown', k => { if (k.key === 'Enter') { untip(); it.go(); } }); } g.append(c);
    });
    return g;
  });
}
/* the same, with one column per series inside each group: items [{ k, title, vals }] */
function grouped(items, series, { height = 225, label }) {
  return h('div', null, chart(w => {
    const H = height, vs = items.flatMap(i => i.vals).filter(v => v != null).concat(0), lo0 = Math.min(...vs), hi0 = Math.max(...vs), pd = (hi0 - lo0) * .06 || 1, lo = lo0 < 0 ? lo0 - pd : 0, hi = hi0 > 0 ? hi0 + pd : lo0 < 0 ? 0 : 1, T = niceTicks(lo, hi, 4), L = 14 + Math.max(...T.map(v => MONEY.c(v).length)) * 6.4, bw = (w - L - 4) / items.length, wd = Math.min(30, bw * .76 / series.length), y = v => 10 + (hi - v) / (hi - lo) * (H - 36);
    const g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, role: 'group', 'aria-label': label }, T.map(v => [sv('line', { x1: L, x2: w - 4, y1: y(v), y2: y(v), stroke: v ? 'var(--line)' : 'var(--soft)', opacity: v ? 1 : .45 }), sv('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, MONEY.c(v))]));
    items.forEach((it, i) => { const m = L + (i + .5) * bw, a = m - wd * series.length / 2, name = it.k.length * 6.4 > bw ? it.k.slice(0, Math.max(3, Math.floor(bw / 6.6))) : it.k, c = sv('g', { tabindex: 0, role: 'img', 'aria-label': `${it.title || it.k}: ${series.map((s, j) => `${s.name} ${MONEY.s(it.vals[j] || 0)}`).join(', ')}` }, sv('rect', { x: L + i * bw, y: 6, width: bw, height: H - 10, fill: 'transparent' }));
      series.forEach((s, j) => { const v = it.vals[j]; if (v) c.append(sv('rect', { x: a + j * wd + 1, y: Math.min(y(0), y(v)), width: Math.max(2, wd - 2), height: Math.max(1.5, Math.abs(y(v) - y(0))), rx: 2.5, fill: `var(--${s.color})` })); });
      c.append(sv('text', { x: m, y: H - 8, 'text-anchor': 'middle', style: 'fill:var(--ink);font-weight:500;font-size:11px' }, name)); hover(c, it.title || it.k, () => series.map((s, j) => [s.name, it.vals[j] == null ? 'No trades' : MONEY.s(it.vals[j]), cls(it.vals[j])])); g.append(c); });
    return g;
  }), keys(series.map(s => [s.color, s.name])));
}
function ring(p, color, label) {
  const r = 32, c = 2 * Math.PI * r, f = p == null ? 0 : clamp(p, 0, 1);
  return sv('svg', { class: 'ring', width: 76, height: 76, viewBox: '0 0 76 76', role: 'img', 'aria-label': label }, sv('circle', { cx: 38, cy: 38, r, fill: 'none', stroke: 'var(--lift)', 'stroke-width': 8 }), f ? sv('circle', { cx: 38, cy: 38, r, fill: 'none', stroke: `var(--${color})`, 'stroke-width': 8, 'stroke-linecap': f < 1 ? 'round' : 'butt', 'stroke-dasharray': `${f * c} ${c}`, transform: 'rotate(-90 38 38)' }) : null, sv('text', { x: 38, y: 43, 'text-anchor': 'middle', style: 'font-size:14.5px;font-weight:700;fill:var(--ink)' }, p == null ? '—' : (p * 100).toFixed(1) + '%'));
}
/* cols: [label, right-aligned?]; a cell is text, a node, or [text, class] */
function table(cols, rows, foot) {
  const cell = (c, i, tag = 'td') => { const a = Array.isArray(c) ? c : [c]; return h(tag, { class: [cols[i][1] ? 'n' : '', a[1] || ''].join(' ').trim() }, a[0]); };
  return h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, cols.map(([t, n, on, act]) => h('th', { class: n ? 'n' : '', scope: 'col' }, act ? h('button', { type: 'button', 'aria-pressed': String(!!on), onclick: act }, t) : t)))),
    h('tbody', null, rows.map(r => { const c = r.cells || r, tr = h('tr', { class: r.go ? 'go' : '' }, c.map((v, i) => cell(v, i))); if (r.go) tr.addEventListener('click', r.go); return tr; })), foot ? h('tfoot', null, h('tr', null, foot.map((v, i) => cell(v, i)))) : null));
}
const card = (title, { sub, pin, cls: k } = {}, ...kids) => h('div', { class: 'card ' + (k || '') }, title ? h('div', { class: 'ch' }, h('div', null, h('h2', { text: title }), sub ? h('p', { text: sub }) : null), pin ? h('span', { class: 'pin', text: pin }) : null) : null, kids);
const kpi = (name, value, sub, { tone, mid } = {}) => h('div', { class: 'card kpi' + (mid ? ' mid' : '') }, h('h3', { text: name }), value instanceof Node ? value : h('div', { class: 'v ' + (tone || '') }, value), sub ? h('div', { class: 's' }, sub) : null);
