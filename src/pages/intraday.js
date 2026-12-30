const S = { src: null, M: null, demo: false, refsKey: '', checked: false, book: 'broker', sort: 'result', res: '', strat: '', night: null, scrub: null, fresh: null, stale: false };
/* ---------- model ---------- */
const WORDS = { vwap: 'VWAP' };
function sname(id) {
  const m = /^(S\d+)_(.*)$/.exec(id || ''); if (!m) return { code: '', name: id || '' };
  const s = m[2].split('_').map(w => WORDS[w] || w).join(' ').replace('halfhour', 'half hour');
  return { code: m[1], name: s[0].toUpperCase() + s.slice(1) };
}
const EXIT = { stop: 'Hit its stop', target: 'Hit its target', time: 'Time limit reached', trail: 'Trailing exit', eod: 'Closed at the end of the session', kill: 'Closed by the kill switch', market: 'Closed at market', unknown: 'Closed' };
function build(j) {
  const cols = j.trade_cols || [];
  j.T = (j.trades || []).map(r => { const t = Object.fromEntries(cols.map((c, k) => [c, r[k]])); t.a = T(t.entry_time); t.b = T(t.exit_time); return t; });
  j.O = (j.open || []).map(p => ({ day: j.day, strategy: p.strategy, symbol: p.symbol, side: p.side, qty: p.qty, entry_px: p.entry_px, stop_px: p.stop, target_px: p.target, last: p.last, net_pnl: p.pnl, r_multiple: p.r, hedge_symbol: p.hedge, a: T(p.entry_time), b: null, open: true }));
  for (const t of j.T.concat(j.O)) t.key = [t.day, t.symbol, t.strategy, t.a].join('|');
  j.T.sort((x, y) => y.b - x.b);
  const eq = (j.equity || []).filter(e => e[1] != null), hb = j.heartbeat || {}, mine = hb.day === j.day;
  j.start = eq.length ? eq[0][1] : null;
  j.days = eq.filter(e => e[2] != null).map(e => ({ d: e[0], end: e[2], pnl: e[3] || 0 }));
  j.done = j.days.some(d => d.d === j.day);
  j.today = mine && hb.day_pnl != null ? hb.day_pnl : null;
  j.now = (mine && hb.equity) || (j.health || {}).equity || (j.days.length ? j.days[j.days.length - 1].end : null);
  if (j.start == null) j.start = j.now;
  j.nights = [...new Set(j.days.map(d => d.d).concat(j.T.map(t => t.day), eq.map(e => e[0])))].sort();
  let hi = j.start, dd = 0; for (const d of j.days) { hi = Math.max(hi, d.end); dd = Math.min(dd, d.end - hi); } j.dd = dd;
  return j;
}
function session(M) {
  const hb = M.heartbeat || {}, m = etMins(), today = etDay(), ts = T(hb.ts), ago = ts ? (Date.now() - ts) / MIN : null, here = hb.day === today;
  const opens = clock(etTime(today, 570)), shuts = clock(etTime(today, 960));
  if (Object.keys(M.flags || {}).length) return { t: `Trading is blocked: ${Object.keys(M.flags).join(' and ')} is set on the server.`, k: 'bad' };
  if (S.demo) return { t: 'Sample night, made up in your browser.', live: true };
  if (M.day === today && M.done) return { t: 'Session finished. Everything is closed.' };
  if (here && hb.killed) return { t: 'The kill switch fired. No new trades until the next session.', k: 'bad' };
  if (here && ago <= 5) return { t: `Trading now, until about ${shuts}`, live: true };
  if (here && m < 960) return { t: `No update from the trader for ${span(ago * MIN)}. It may have stopped, or the market closed early.`, k: 'bad' };
  if (here && m < 1000) return { t: 'Market closed. Finishing the daily report.' };
  if (weekday() && m >= 550 && m < 575) return { t: `Waiting for the market to open at ${opens}. The trader reports a minute later.` };
  if (weekday() && m >= 575 && m < 780) return { t: 'The market should be open, but the trader has not reported. This is normal on a US holiday.', k: 'bad' };
  return { t: `Not trading now. US sessions start at ${opens}, Monday to Friday.` };
}

const side = t => t.side > 0 ? 'Long' : 'Short';
function ladder(t) {             // stop on the left, target on the right, price in between
  const risk = Math.abs(t.entry_px - t.stop_px) || 1, r = p => (p - t.entry_px) * t.side / risk, at = t.open ? t.last : t.exit_px, now = at == null ? 0 : r(at), goal = r(t.target_px), far = !(goal < 6);
  const lo = Math.min(-1, now) - .06, hi = far ? Math.max(2.5, now + .6) : Math.max(goal, now) + .06, W = 340, x = v => (v - lo) / (hi - lo) * W, win = now >= 0;
  return h('div', { class: 'lad' }, sv('svg', { viewBox: `0 0 ${W} 26`, width: '100%', role: 'img', 'aria-label': `Price is at ${fr(now)}, between the stop at −1R and ${far ? 'an open end' : 'the target at ' + fr(goal)}` },
    sv('line', { x1: x(-1), x2: far ? W : x(goal), y1: 13, y2: 13, stroke: 'var(--line)', 'stroke-width': 6, 'stroke-linecap': 'round' }),
    sv('line', { x1: x(0), x2: x(now), y1: 13, y2: 13, stroke: win ? 'var(--gain)' : 'var(--loss)', 'stroke-width': 6 }),
    sv('line', { x1: x(-1), x2: x(-1), y1: 5, y2: 21, stroke: 'var(--loss)', 'stroke-width': 3, 'stroke-linecap': 'round' }),
    far ? null : sv('line', { x1: x(goal), x2: x(goal), y1: 5, y2: 21, stroke: 'var(--gain)', 'stroke-width': 3, 'stroke-linecap': 'round' }),
    sv('line', { x1: x(0), x2: x(0), y1: 6, y2: 20, stroke: 'var(--soft)', 'stroke-width': 2 }),
    at == null ? null : sv('circle', { cx: x(now), cy: 13, r: 7, fill: t.open ? 'var(--lamp)' : win ? 'var(--gain)' : 'var(--panel)', stroke: t.open ? 'var(--panel)' : win ? 'var(--panel)' : 'var(--loss)', 'stroke-width': 2.5 })),
  h('div', { class: 'ends' }, h('span', { text: 'Stop ' + px(t.stop_px) }), h('span', { text: 'Entry ' + px(t.entry_px) }), h('span', { text: far ? 'No fixed target' : 'Target ' + px(t.target_px) })));
}

/* ---------- the night: drag through it, replay it, tap a trade ---------- */
class Night {
  constructor(M, day) {
    this.M = M; this.day = day; this.isNow = day === M.day; this.o = etTime(day, 570); this.c = etTime(day, 960);
    this.trades = M.T.filter(t => t.day === day).concat(this.isNow ? M.O : []).filter(t => t.a).sort((x, y) => x.a - y.a);
    const hb = M.heartbeat || {}, ran = this.isNow && !M.done && hb.day === day;
    this.end = ran ? Math.min(this.c, Math.max(this.o, T(hb.last_bar) + MIN || this.o)) : this.isNow && !M.done && !this.trades.length ? this.o : this.c;
    const rec = M.days.find(d => d.d === day), closed = this.trades.filter(t => !t.open);
    this.final = rec ? rec.pnl : this.isNow && M.today != null ? M.today : sum(closed, t => t.net_pnl);
    const cv = ((M.curves || {})[day] || []).map(([m, v]) => [this.o + m * MIN, v]).filter(p => p[0] <= this.end + MIN);
    this.hasOpen = this.isNow && !M.done && this.trades.some(t => t.open);
    this.line = liveLine(cv, this.trades.map(t => ({ a: t.a, b: t.open ? null : t.b, net: t.net_pnl })), this.o, this.end, this.final, 25 * MIN);   // open trades included, minute by minute
    { let s = 0; this.pts = [[this.o, 0]]; for (const t of closed.slice().sort((x, y) => x.b - y.b)) { this.pts.push([Math.min(t.b, this.c), s]); this.pts.push([Math.min(t.b, this.c), s += t.net_pnl]); } this.pts.push([this.end, s]); }
    this.num = h('div', { class: 'sum' }); this.cap = h('div', { class: 'cap' }); this.box = h('div'); this.play = h('div', { class: 'play soft' });
    this.go = h('button', { class: 'btn', type: 'button', onclick: () => this.replay() }); this.back = h('button', { class: 'btn', type: 'button', text: this.isNow && !M.done ? 'Back to now' : 'Whole night', onclick: () => { this.stop(); this.at(null); } });
    const i = M.nights.indexOf(day), to = d => { S.scrub = null; location.hash = d === M.day ? '#/tonight' : '#/night/' + d; };
    const nav = M.nights.length > 1 ? h('div', { class: 'day' }, h('button', { class: 'ico', type: 'button', 'aria-label': 'Previous session', disabled: i <= 0, onclick: () => to(M.nights[i - 1]) }, icon('left')), h('span', { text: dayName(day) }), h('button', { class: 'ico', type: 'button', 'aria-label': 'Next session', disabled: i < 0 || i >= M.nights.length - 1, onclick: () => to(M.nights[i + 1]) }, icon('right'))) : h('div', { class: 'day soft', text: dayName(day) });
    this.el = h('div', null, h('div', { class: 'head' }, this.num, nav, this.cap),
      h('div', { class: 'night' }, this.box, this.trades.length ? h('div', { class: 'key' }, this.lk = this.line || this.hasOpen ? lineKey('', 'act') : null, this.ck = lineKey('', 'ink'), [['Won', 'gain', 1], ['Lost', 'loss', 0]].concat(this.trades.some(t => t.open) ? [['Still open', 'act', 1]] : []).map(([t, c, f]) => h('span', null, h('b', { style: `border-color:var(--${c});background:${f ? `var(--${c})` : 'transparent'}` }), t))) : null),
      this.trades.length ? this.play : null, this.trades.length ? h('div', { class: 'tools' }, this.go, this.back) : null);
    this.ro = new ResizeObserver(() => { const w = this.box.clientWidth; if (w && Math.abs(w - this.w) > 1 || !this.w) this.draw(); }); this.ro.observe(this.box);
    this.w = 0; this.t = null; this.label();
  }
  kill() { this.ro.disconnect(); cancelAnimationFrame(this.raf); }
  live_(t) { return !this.line ? null : lineAt(this.line, t); }
  value(t) { let v = 0; for (const p of this.pts) { if (p[0] > t) break; v = p[1]; } return v; }
  draw() {
    const w = this.w = this.box.clientWidth; if (!w) return;
    const L = 14, R = 14, top = 26, ch = w > 700 ? 190 : 148, LH = 20, x = t => L + (t - this.o) / (this.c - this.o) * (w - L - R); this.x = x;
    const lanes = []; for (const t of this.trades) { t.x0 = x(Math.max(this.o, t.a)); t.x1 = Math.max(t.x0 + 9, x(Math.min(this.c, t.b || this.end))); let k = lanes.findIndex(e => e + 3 < t.x0); if (k < 0) k = lanes.length; lanes[k] = t.x1; t.lane = k; }
    const y0 = top + ch + 16, H = y0 + Math.max(1, lanes.length) * LH + 30; this.y0 = y0; this.LH = LH; this.H = H;
    const vs = this.pts.concat(this.line || []).map(p => p[1]).concat(0, this.isNow && this.final || 0), pad = Math.max(40, (Math.max(...vs) - Math.min(...vs)) * .1), hi = Math.max(...vs) + pad, lo = Math.min(...vs) - pad, y = v => top + (hi - v) / (hi - lo) * ch; this.y = y;
    const d = this.pts.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join(''), last = this.pts[this.pts.length - 1], area = areaPath(this.line || this.pts, x, y);
    const g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, role: 'slider', tabindex: 0, 'aria-label': 'Time in the session. Use the arrow keys to move through the night.', 'aria-valuemin': 0, 'aria-valuemax': Math.round((this.end - this.o) / MIN) }); this.svg = g;
    g.append(sv('defs', null, sv('clipPath', { id: 'cu' }, sv('rect', { x: 0, y: 0, width: w, height: y(0) })), sv('clipPath', { id: 'cd' }, sv('rect', { x: 0, y: y(0), width: w, height: H }))));
    const hours = w > 520 ? 30 : 60;
    for (let t = this.o; t <= this.c; t += hours * MIN) { g.append(sv('line', { x1: x(t), x2: x(t), y1: top - 6, y2: H - 24, stroke: 'var(--line)', 'stroke-width': 1, opacity: .55 })); const e = (t - this.o) / MIN; if (e < 390 && !(hours === 60 && e === 360)) g.append(sv('text', { x: x(t), y: H - 8, 'text-anchor': e ? 'middle' : 'start' }, clock(t).replace(/:00/, '').replace(/\s?([ap])m/i, e === 0 || /^12/.test(clock(t)) ? ' $1m' : ''))); }
    g.append(sv('text', { x: w - R, y: H - 8, 'text-anchor': 'end' }, clock(this.c)));
    g.append(sv('path', { d: area, fill: 'var(--gain-wash)', 'clip-path': 'url(#cu)' }), sv('path', { d: area, fill: 'var(--loss-wash)', 'clip-path': 'url(#cd)' }), sv('line', { x1: L, x2: w - R, y1: y(0), y2: y(0), stroke: 'var(--soft)', 'stroke-width': 1, 'stroke-dasharray': '2 4' }), sv('text', { x: w - R, y: y(0) - 5, 'text-anchor': 'end' }, '$0'));
    if (this.line) g.append(sv('path', { d: linePath(this.line, x, y), fill: 'none', stroke: 'var(--act)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    g.append(sv('path', { d, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    const live = this.isNow && !this.M.done && this.M.today != null;
    if (live && !this.line && Math.abs(this.final - last[1]) > 1) g.append(sv('line', { x1: x(this.end), x2: x(this.end), y1: y(last[1]), y2: y(this.final), stroke: 'var(--act)', 'stroke-width': 2, 'stroke-dasharray': '3 3' }));
    this.bars = this.trades.map(t => {
      const yy = y0 + t.lane * LH, ww = t.x1 - t.x0, win = t.net_pnl > 0, col = t.open ? 'var(--act)' : win ? 'var(--gain)' : 'var(--loss)', fits = ww > t.symbol.length * 7.4 + 8;
      const b = sv('g', { class: 'bar' }, sv('rect', { class: 'b', x: t.x0 + .75, y: yy + .75, width: Math.max(7.5, ww - 1.5), height: LH - 5.5, rx: 3.5, fill: t.open || win ? col : 'var(--panel)', stroke: col, 'stroke-width': 1.5 }), fits ? sv('text', { x: t.x0 + 6, y: yy + 11.8, style: `fill:${t.open ? 'var(--on-act)' : win ? '#fff' : 'var(--loss-ink)'}` }, t.symbol) : null);
      b._t = t; g.append(b); return b; });
    if (!this.trades.length) g.append(sv('text', { x: w / 2, y: y0 + 10, 'text-anchor': 'middle', style: 'font-size:14px' }, this.end > this.o ? 'No trades yet in this session' : 'Trades will appear here as they happen'));
    this.hair = sv('g', null, sv('line', { y1: 8, y2: H - 24, stroke: 'var(--lamp)', 'stroke-width': 2 }), sv('circle', { r: 7, fill: 'var(--lamp)', stroke: 'var(--panel)', 'stroke-width': 3 }), sv('rect', { x: -9, y: 2, width: 18, height: 12, rx: 6, fill: 'var(--lamp)' }), sv('circle', { r: 4, fill: 'var(--ink)', stroke: 'var(--panel)', 'stroke-width': 1.5 })); g.append(this.hair);
    this.box.replaceChildren(g); this.wire(g); this.at(this.t);
  }
  wire(g) {
    let down = null, moved = false; const spot = e => { const r = g.getBoundingClientRect(); return [(e.clientX - r.left) * this.w / r.width, (e.clientY - r.top) * this.H / r.height]; };
    const inv = X => Math.max(this.o, Math.min(this.end, this.o + (X - 14) / (this.w - 28) * (this.c - this.o)));
    const hit = ([X, Y]) => { const k = Math.floor((Y - this.y0) / this.LH); if (Y < this.y0 - 3) return null; let best = null, bd = 16; for (const t of this.trades) if (t.lane === k) { const d = X < t.x0 ? t.x0 - X : X > t.x1 ? X - t.x1 : 0; if (d < bd) { bd = d; best = t; } } return best; };
    g.addEventListener('pointerdown', e => { down = spot(e); moved = false; try { g.setPointerCapture(e.pointerId); } catch { /* ignore */ } });
    g.addEventListener('pointermove', e => { const p = spot(e); if (down && Math.abs(p[0] - down[0]) > 5) moved = true; if (down && moved) { this.stop(); this.at(inv(p[0])); } else if (!down && e.pointerType === 'mouse') { const t = hit(p); for (const b of this.bars) b.classList.toggle('lit', b._t === t); if (t) this.play.textContent = `${t.symbol} ${side(t).toLowerCase()}, ${susd(t.net_pnl)}, ${clock(t.a)} to ${t.b ? clock(t.b) : 'now'}`; else if (this.hot) this.label(); this.hot = t; g.style.cursor = t ? 'pointer' : 'crosshair'; } });
    g.addEventListener('pointerup', e => { const p = spot(e); if (down && !moved) { const t = hit(p); if (t) openTrade(t, this.trades); else { this.stop(); this.at(inv(p[0])); } } down = null; });
    g.addEventListener('pointercancel', () => { down = null; });
    g.addEventListener('keydown', e => { const cur = this.t ?? this.end, d = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key]; if (d) { e.preventDefault(); this.stop(); this.at(Math.max(this.o, Math.min(this.end, cur + d * MIN))); } else if (e.key === 'Home') { e.preventDefault(); this.at(this.o); } else if (e.key === 'End') { e.preventDefault(); this.at(null); } });
  }
  at(t) { if (t != null && t >= this.end) t = null; this.t = S.scrub = t; this.label();
    if (!this.hair) return; const live = t == null, tt = live ? this.end : t, shut = this.value(tt), v = live ? this.final : this.live_(tt) ?? shut; const X = this.x(tt);
    this.hair.children[3].setAttribute('cy', this.y(shut)); this.hair.children[3].setAttribute('opacity', Math.abs(shut - v) > 1 ? 1 : 0);
    this.hair.setAttribute('transform', `translate(${X} 0)`); this.hair.children[1].setAttribute('cy', this.y(v)); this.hair.children[0].setAttribute('opacity', live ? .35 : 1); this.hair.children[2].setAttribute('opacity', live ? 0 : 1);
    for (const b of this.bars) { const q = b._t; b.classList.toggle('wait', !live && q.a > tt); b.classList.toggle('past', !live && q.b != null && q.b <= tt); }
    this.svg.setAttribute('aria-valuenow', Math.round((tt - this.o) / MIN)); this.svg.setAttribute('aria-valuetext', `${clock(tt)}, ${susd(v)}${Math.abs(shut - v) > 1 ? `, closed trades ${susd(shut)}` : ''}`);
  }
  label() {
    const t = this.t, live = t == null, tt = live ? this.end : t, shut_ = this.value(tt), at_ = live ? this.final : this.live_(tt), v = at_ ?? shut_, open = this.trades.filter(q => q.a <= tt && (q.b == null || q.b > tt)), shut = this.trades.filter(q => q.b != null && q.b <= tt).length;
    if (this.ck) this.ck.lastChild.textContent = `Closed trades ${susd(shut_)}`; if (this.lk) this.lk.lastChild.textContent = `Live, with open trades ${at_ == null ? 'not recorded' : susd(at_)}`;
    if (this.playing || !live) { cancelAnimationFrame(this.num._f); this.num._v = v; this.num.textContent = susd(v); } else roll(this.num, v, susd);
    this.num.className = 'sum ' + cls(Math.round(v));
    const n = shut + open.length ? `${shut} closed, ${open.length} open` : 'no trades';
    this.cap.textContent = (this.trades.length ? ofCap(v, this.M.start || 1e5) + ' of capital. ' : '') + (live ? (this.isNow ? (this.M.done ? `Tonight's result, ${n}` : `Tonight so far, ${n}`) : `Result of this session, ${n}`) : `${at_ == null ? 'Closed trades at' : 'At'} ${clock(tt)}, ${n}`);
    this.back.hidden = live && !this.playing; this.go.replaceChildren(icon(this.playing ? 'pause' : 'play', !this.playing), this.playing ? 'Pause' : 'Replay the night');
    this.play.textContent = live && !this.playing ? 'Drag across the chart to see any moment, or tap a trade.' : open.length ? 'In play: ' + open.map(q => q.symbol).join(', ') : 'Nothing in play';
  }
  stop() { if (this.playing) { this.playing = false; cancelAnimationFrame(this.raf); this.label(); } }
  replay() {
    if (this.playing) return this.stop(); const from = this.t ?? this.o, dur = Math.max(1500, 12000 * (this.end - from) / (this.c - this.o)), t0 = performance.now(); this.playing = true;
    const step = n => { if (!this.playing) return; const k = (n - t0) / dur; if (k >= 1) { this.playing = false; this.at(null); return; } this.at(from + (this.end - from) * k); this.raf = requestAnimationFrame(step); }; this.at(from); this.raf = requestAnimationFrame(step);
  }
}

/* ---------- lists ---------- */
function tradeRow(t, list, withDay) {
  const n = sname(t.strategy);
  return h('li', { 'data-k': t.key, class: S.fresh && S.fresh.has(t.key) ? 'fresh' : '' }, h('button', { type: 'button', class: 'row trow', onclick: () => openTrade(t, list) },
    h('span', { style: 'min-width:0' }, h('span', { class: 'nm' }, t.symbol, h('small', { text: side(t) })), h('div', { class: 'sub', text: `${withDay ? dayName(t.day) + ', ' : ''}${clock(t.b)}, ${n.code} ${n.name}` })),
    rbar(t.r_multiple), h('span', { class: 'amt ' + cls(t.net_pnl), text: susd(t.net_pnl) })));
}
function rows(ts, empty, withDay) {
  if (!ts.length) return h('div', { class: 'empty', text: empty });
  const ul = h('ul', { class: 'rows' }), more = h('button', { type: 'button', class: 'btn', style: 'margin-top:14px' }); let n = 0;
  const page = () => { ul.append(...ts.slice(n, n + 30).map(t => tradeRow(t, ts, withDay))); n += 30; more.hidden = n >= ts.length; more.textContent = `Show ${Math.min(30, ts.length - n)} more`; }; more.addEventListener('click', page); page();
  return h('div', null, ul, more);
}
function tradeSection(all, title, withDay, empty) {
  const box = h('div'), res = h('div'), ids = [...new Set(all.map(t => t.strategy))].sort();
  const pick = h('select', { 'aria-label': 'Strategy', onchange: () => { S.strat = pick.value; draw(); } }, h('option', { value: '', text: 'All strategies' }), ids.map(i => h('option', { value: i, text: sname(i).code + ' ' + sname(i).name }))); if (!ids.includes(S.strat)) S.strat = ''; pick.value = S.strat;
  const draw = () => { res.replaceChildren(seg([['', 'All'], ['w', 'Won'], ['l', 'Lost']], S.res, v => { S.res = v; draw(); }, 'Result')); const ts = all.filter(t => (!S.strat || t.strategy === S.strat) && (!S.res || (S.res === 'w') === (t.net_pnl > 0)));
    box.replaceChildren(rows(ts, all.length ? 'No trades match these filters.' : empty, withDay)); if ((S.strat || S.res) && ts.length) box.prepend(h('div', { class: 'soft small', style: 'margin-bottom:8px', text: `${ts.length} trades, ${susd(sum(ts, t => t.net_pnl))} in total` })); };
  draw(); return h('section', null, h('div', { class: 'sh' }, h('h2', { text: title }), all.length > 1 ? h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, res, ids.length > 1 ? pick : null) : null), box);
}
function openSection(M) {
  if (!M.O.length) return null;
  return h('section', null, h('div', { class: 'sh' }, h('h2', { text: 'Open now' })), h('ul', { class: 'rows' }, M.O.map(t => h('li', null, h('button', { type: 'button', class: 'op', style: 'display:block;width:100%', onclick: () => openTrade(t, M.O) },
    h('div', { class: 'l1' }, h('span', { class: 'nm' }, t.symbol, h('small', { text: `${side(t)}, open for ${span((T((M.heartbeat || {}).ts) || Date.now()) - t.a)}` })), h('span', { class: 'amt ' + cls(t.net_pnl), text: susd(t.net_pnl) })), ladder(t))))));
}

/* ---------- views ---------- */
function vNight(M, day) {
  day = day && M.nights.includes(day) ? day : M.day; const isNow = day === M.day, N = new Night(M, day); S.night = N; N.t = S.scrub;
  const ts = M.T.filter(t => t.day === day), bad = (M.health || {}).status && M.health.status !== 'ok', op = isNow ? openSection(M) : null;
  return { stage: [isNow ? null : h('div', { class: 'status' }, h('a', { href: '#/tonight', text: 'Go to tonight' })),
    N.el, isNow && bad ? h('p', null, h('a', { href: '#/health', text: 'The last health check found a problem. See details' })) : null],
    body: [h('div', { class: op ? 'two' : '' }, op ? h('div', { class: 'side' }, op) : null, h('div', { style: 'min-width:0' }, tradeSection(ts, isNow ? 'Closed tonight' : 'Trades', false, 'Nothing has closed yet. Trades land here as they finish.')))] };
}
const w0 = s => s.shadow.n || s.broker.n;
function vStrategies(M) {
  const host = h('div'), W = 1000;
  const draw = first => {
    const k = S.book, old = first ? null : new Map([...host.querySelectorAll('li')].map(l => [l.dataset.id, l.getBoundingClientRect().top]));
    const list = [...M.strategies].sort((a, b) => S.sort === 'result' ? (b[k].n > 0) - (a[k].n > 0) || (b[k].total_r || 0) - (a[k].total_r || 0) || (a.id < b.id ? -1 : 1) : S.sort === 'trades' ? b[k].n - a[k].n || (a.id < b.id ? -1 : 1) : a.id < b.id ? -1 : 1);
    const ext = Math.max(2, ...M.strategies.map(s => Math.abs(s[k].total_r || 0))) * 1.05, X = v => (v + ext) / (2 * ext) * W;
    const li = s => { const n = sname(s.id), b = s[k], tr = b.total_r || 0, win = tr > 0, R = M.rules || {}, pr = Math.min(1, (s.shadow.n || 0) / (R.min_trades || 100), (s.shadow.weeks || 0) / (R.min_weeks || 8));
      return h('li', { 'data-id': s.id }, h('button', { type: 'button', class: 'row srow', onclick: () => openStrategy(s, M) },
        h('span', { style: 'min-width:0' }, h('span', { class: 'nm', text: n.name }), h('div', { class: 'sub', text: `${n.code}, ${b.n ? `${b.n} trade${b.n > 1 ? 's' : ''}, ${b.wins} won` : 'no trades yet'}${(M.promoted || []).includes(s.id) ? ', passed the test' : s.status === 'shadow' ? ', watching only' : s.status === 'off' ? ', off' : ''}` })),
        h('span', { style: 'text-align:right' }, h('span', { class: 'nm ' + cls(tr), text: b.n ? fr(tr) : '—' }), b.n ? h('div', { class: 'sub', text: susd(b.net) }) : null),
        h('span', { class: 'full' }, sv('svg', { viewBox: `0 0 ${W} 12`, height: 12, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, sv('rect', { x: 0, y: 5, width: W, height: 2, fill: 'var(--line)' }), b.n ? sv('rect', { x: Math.min(X(0), X(tr)), y: 1, width: Math.max(3, Math.abs(X(tr) - X(0))), height: 10, fill: win ? 'var(--gain)' : 'var(--loss-wash)', stroke: win ? 'none' : 'var(--loss)', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }) : null, sv('rect', { x: W / 2 - 1.5, y: 0, width: 3, height: 12, fill: 'var(--soft)' }))),
        w0(s) ? h('span', { class: 'full sub', text: `${Math.round(pr * 100)}% of the way to a fair test` }) : null)); };
    host.replaceChildren(h('div', { class: 'sh', style: 'margin-bottom:14px' }, seg([['broker', 'Paper orders'], ['shadow', 'Simulated']], S.book, v => { S.book = v; draw(); }, 'Which trades'), seg([['result', 'By result'], ['trades', 'By trades'], ['id', 'By number']], S.sort, v => { S.sort = v; draw(); }, 'Order')),
      h('p', { class: 'soft small note', style: 'margin:0 0 12px', text: S.book === 'broker' ? 'Orders really sent to the Alpaca paper account. Bars show the total in R, where 1R is the amount risked on a trade.' : 'Every signal, recorded with estimated costs, even when no order was sent. The promotion test uses these.' }), h('ul', { class: 'rows' }, list.map(li)));
    if (old && !calm()) for (const l of host.querySelectorAll('li')) { const d = old.get(l.dataset.id) - l.getBoundingClientRect().top; if (d) l.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
  };
  draw(true); const R = M.rules || {};
  return [h('h2', { style: 'margin:8px 0 14px;font-size:26px', text: 'Strategies' }), host, h('p', { class: 'soft small note', text: `A fair test needs at least ${R.min_weeks || 8} weeks and ${R.min_trades || 100} simulated trades. Until then, the order here is mostly luck.` })];
}
const CHECK = { disk_free: 'Disk space', memory: 'Memory', params_file: 'Strategy settings', broker_api: 'Connection to Alpaca', data_api: 'Market data', flat_after_close: 'All positions closed', daily_report: 'Daily report', heartbeat: 'Trader is responding', halt_file: 'Weekly loss limit', kill_file: 'Kill switch', unmanaged_positions: 'Unknown positions', trades_logged: 'Trades recorded' };
const TIMER = { trade: 'trading', flatten: 'closing all positions', health: 'health checks', tune: 'weekly tuning', live: 'dashboard feed', scorecard: 'scorecard', update: 'code updates' };
const checkName = c => CHECK[c] || (c.startsWith('timer:') ? 'Timer: ' + (TIMER[c.slice(11, -6)] || c.slice(6)) : c.replace(/_/g, ' ').replace(/^./, x => x.toUpperCase()));
function vHealth(M) {
  const H = M.health, ev = M.events || [], tn = [...(M.tuning || [])].reverse(), rank = { critical: 0, warn: 1, ok: 2 }, out = [h('h2', { style: 'margin:8px 0 6px;font-size:26px', text: !H ? 'Health' : H.status === 'ok' ? 'Everything is working' : H.status === 'critical' ? 'Something needs you' : 'Worth a look' })];
  if (!H) out.push(h('div', { class: 'empty', text: 'No health check has run yet.' }));
  else out.push(h('p', { class: 'soft', style: 'margin:0 0 14px', text: `Checked ${when(T(H.ts))} IST` }), h('ul', { class: 'rows' }, [...H.checks].sort((a, b) => rank[a.status] - rank[b.status]).map(c => h('li', { class: 'chkrow' }, h('span', { style: `color:var(--${c.status === 'ok' ? 'gain' : c.status === 'critical' ? 'loss' : 'lamp'})` }, icon(c.status === 'ok' ? 'ok' : c.status === 'critical' ? 'close' : 'warn')), h('div', null, checkName(c.check), c.status === 'ok' ? null : h('b', { text: c.status === 'critical' ? ' (problem)' : ' (warning)' }), c.detail && c.detail !== 'active' ? h('div', { class: 'soft small', text: c.detail }) : null)))));
  out.push(h('section', null, h('div', { class: 'sh' }, h('h2', { text: 'Warnings and errors' })), ev.length ? h('ul', { class: 'rows' }, ev.map(e => h('li', { style: 'padding:10px 0' }, h('div', { class: 'soft small', text: when(T(e[0])) }), h('span', { class: /critical|error/.test(e[1]) ? 'down' : '', text: `${e[2]}: ${e[3]}` })))) : h('div', { class: 'empty', text: 'None recorded.' })));
  out.push(h('section', null, h('div', { class: 'sh' }, h('h2', { text: 'Weekly tuning' })), tn.length ? h('ul', { class: 'rows' }, tn.map(t => h('li', { style: 'padding:10px 0' }, `${dlong(t.date)}, ${sname(t.strategy).code} ${t.action === 'change' ? 'changed: ' + t.label : 'moved to watching only'}`))) : h('div', { class: 'empty', text: 'No changes yet. Tuning runs on Saturday evenings, and usually the right answer is to change nothing.' }))); return out;
}
function openTrade(t, list) {
  const n = sname(t.strategy), dl = h('dl', { class: 'dl' }), add = (k, v, c) => dl.append(h('dt', { text: k }), h('dd', { class: c || '', text: v })), i = list.indexOf(t), go = d => openTrade(list[i + d], list);
  add('Strategy', `${n.code} ${n.name}`); add('Entry', `${px(t.entry_px)} at ${clock(t.a)}`); if (t.open) add('Price now', px(t.last)); else { add('Exit', `${px(t.exit_px)} at ${clock(t.b)}`); add('How it ended', EXIT[t.exit_reason] || t.exit_reason || '—'); add('Held for', span(t.b - t.a)); }
  add('Size', `${qty(t.qty)} shares, ${usd(t.qty * t.entry_px)}`); if (t.risk_dollars) add('Amount at risk', usd(t.risk_dollars)); if (t.hedge_symbol) add('Hedge', t.hedge_symbol + (t.hedge_pnl ? ' ' + susd(t.hedge_pnl) : '')); if (t.costs != null) add('Fees', usd(t.costs, 2)); if (t.note) add('Signal', t.note);
  sheet(t.symbol, `${side(t)}, ${dayName(t.day)}`, h('div', null, h('div', { class: 'big ' + cls(t.net_pnl), text: susd(t.net_pnl) }), h('div', { class: 'soft', text: t.r_multiple == null ? '' : `${fr(t.r_multiple)}, ${t.net_pnl > 0 ? (t.open ? 'up' : 'gained') : (t.open ? 'down' : 'lost')} ${Math.abs(t.r_multiple).toFixed(2)} times the amount at risk` }), h('div', { style: 'margin-top:20px' }, ladder(t)), dl,
    list.length > 1 ? h('div', { class: 'pager' }, h('button', { type: 'button', class: 'btn', disabled: i <= 0, onclick: () => go(-1) }, icon('left'), 'Previous'), h('button', { type: 'button', class: 'btn', disabled: i >= list.length - 1, onclick: () => go(1) }, 'Next', icon('right'))) : null));
}
function openStrategy(s, M) {
  const n = sname(s.id), b = s.broker, w = s.shadow, R = M.rules || {}, r = (l, f) => h('tr', null, h('td', { text: l }), h('td', { text: f(b) }), h('td', { text: f(w) })), or = f => x => x.n ? f(x) : '—', ts = M.T.filter(t => t.strategy === s.id), about = (M.about || {})[s.id];
  const dots = ts.length ? h('div', { style: 'margin-top:22px' }, h('div', { text: 'Each paper trade, by result' }), sv('svg', { viewBox: '0 0 346 44', width: '100%', style: 'margin-top:6px', role: 'img', 'aria-label': 'Results of each paper trade in R' }, ...[-1, 0, 1, 2, 3].map(v => sv('g', null, sv('line', { x1: 8 + rx(v, 324), x2: 8 + rx(v, 324), y1: 2, y2: 28, stroke: v ? 'var(--line)' : 'var(--soft)', 'stroke-width': v ? 1 : 2 }), sv('text', { x: 8 + rx(v, 324), y: 42, 'text-anchor': 'middle', style: 'font-size:12px;fill:var(--soft)' }, v ? sgn(v) + Math.abs(v) + 'R' : '0'))), ...ts.slice(0, 120).map(t => sv('circle', { cx: 8 + rx(t.r_multiple || 0, 324), cy: 15, r: 6, fill: t.r_multiple > 0 ? 'var(--gain)' : 'var(--panel)', stroke: t.r_multiple > 0 ? 'var(--panel)' : 'var(--loss)', 'stroke-width': 2 })))) : null;
  const cv = w.curve || [];
  sheet(n.name, `${n.code}, ${(M.promoted || []).includes(s.id) ? 'passed the test' : { paper: 'sending paper orders', shadow: 'watching only, sends no orders', off: 'off', live: 'live' }[s.status] || s.status}`, h('div', null, about ? h('p', { text: about }) : null, dots,
    h('table', null, h('thead', null, h('tr', null, h('th', { text: '' }), h('th', { text: 'Paper' }), h('th', { text: 'Simulated' }))), h('tbody', null, r('Trades', x => String(x.n)), r('Won', or(x => Math.round(x.wins / x.n * 100) + '%')), r('Average', or(x => fr(x.avg_r))), r('Total', or(x => fr(x.total_r))), r('Net', or(x => susd(x.net))))),
    cv.length > 1 ? h('div', { style: 'margin-top:22px' }, h('div', { text: 'Simulated total, session by session' }), lineView([{ x: 'Start', y: 0, say: 'at the start' }].concat(cv.map(([d, v]) => ({ x: dshort(d), y: v, say: 'after ' + dayName(d) }))), v => fr(v), 0, 'Cumulative simulated result', '0R')) : null,
    h('p', { class: 'soft small', text: `Test so far: ${w.weeks || 0} of ${R.min_weeks || 8} weeks and ${w.n} of ${R.min_trades || 100} trades.` }), ts.length ? h('div', { style: 'margin-top:14px' }, rows(ts, '', true)) : null));
}

/* ---------- sample night ---------- */
function demoData() {
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, ids = Array.from({ length: 6 }, (_, i) => `S0${i + 1}_sample_strategy_${'ABCDEF'[i]}`), syms = [['AAPL', 230], ['MSFT', 420], ['NVDA', 140], ['XOM', 110], ['JPM', 210], ['TSLA', 390], ['KO', 70], ['UBER', 61]];
  const cols = ['day', 'strategy', 'symbol', 'side', 'qty', 'entry_time', 'entry_px', 'exit_time', 'exit_px', 'stop_px', 'target_px', 'risk_dollars', 'hedge_symbol', 'hedge_pnl', 'costs', 'net_pnl', 'r_multiple', 'exit_reason', 'note'], day = etDay(), days = [], trades = [], equity = [], by = {}; let e = 100000;
  for (let i = 45; i >= 0; i--) { const d = new Date(Date.parse(day) - i * 864e5); if (d.getUTCDay() % 6 || !i) days.push(d.toISOString().slice(0, 10)); }
  const st = r => { if (!r.length) return { n: 0 }; let c = 0; const g = {}; for (const x of r) g[x.d] = (g[x.d] || 0) + x.r; const w = sum(r.filter(x => x.n > 0), x => x.n), l = -sum(r.filter(x => x.n < 0), x => x.n); return { n: r.length, wins: r.filter(x => x.r > 0).length, avg_r: sum(r, x => x.r) / r.length, total_r: sum(r, x => x.r), net: sum(r, x => x.n), pf: l ? w / l : null, weeks: Math.ceil(Object.keys(g).length / 5), curve: Object.keys(g).sort().map(k => [k, c += g[k]]) }; };
  for (const d of days) { let p = 0; const today = d === day, o = etTime(d, 570); for (let k = 0; k < 6 + rnd() * 8; k++) { const [sy, b] = syms[Math.floor(rnd() * 8)], sd = rnd() < .5 ? 1 : -1, id = ids[Math.floor(rnd() * 6)], u = rnd(), r = u > .64 ? 1.95 : u < .42 ? -1.04 : rnd() * 1.4 - .6, dist = b * .006, q = Math.floor(120 / dist), n = r * q * dist, a = o + (12 + rnd() * (today ? 150 : 290)) * MIN, z = a + (12 + rnd() * 80) * MIN;
    trades.unshift([d, id, sy, sd, q, new Date(a).toISOString(), b, new Date(z).toISOString(), b + sd * r * dist, b - sd * dist, b + sd * 2 * dist, q * dist, null, 0, .4, n, r, u > .64 ? 'target' : u < .42 ? 'stop' : 'time', 'sample, not real']); (by[id] = by[id] || []).push({ d, r, n }); p += n; } equity.push(today ? [d, e, null, null] : [d, e, e + p, p]); if (!today) e += p; else days.p = p; }
  const all = Object.values(by).flat(), o = etTime(day, 570), bar = o + 262 * MIN, iso = m => new Date(m).toISOString();
  return { updated: iso(Date.now()), day, account: 'paper', equity, trades, trade_cols: cols, all: st(all), curves: Object.fromEntries(days.map(d => { const s = etTime(d, 570), now = d === day; return [d, demoLine(trades.filter(t => t[0] === d).map(t => ({ a: (T(t[5]) - s) / MIN, b: (T(t[7]) - s) / MIN, net: t[15] })).concat(now ? [{ a: 224, b: null, net: 99 }, { a: 250, b: null, net: -40 }] : []), 0, now ? 262 : 390, 1)]; })), about: { [ids[0]]: 'A made-up strategy, to show where the plain-language description goes.' }, strategies: ids.map((id, i) => ({ id, status: i === 5 ? 'shadow' : 'paper', broker: st(by[id] || []), shadow: st((by[id] || []).flatMap(x => [x, x])) })), open: [{ strategy: ids[0], symbol: 'NVDA', side: 1, qty: 142, entry_px: 140.2, entry_time: iso(bar - 38 * MIN), stop: 139.36, target: 141.88, last: 140.9, pnl: 99, r: .83 }, { strategy: ids[3], symbol: 'KO', side: -1, qty: 285, entry_px: 70, entry_time: iso(bar - 12 * MIN), stop: 70.42, target: 69.16, last: 70.14, pnl: -40, r: -.33 }],
    heartbeat: { ts: iso(Date.now()), day, last_bar: iso(bar), equity: e + days.p + 59, day_pnl: days.p + 59, killed: false }, flags: {}, events: [[iso(Date.now()), 'warn', 'order', 'sample warning, not real']], rules: { min_weeks: 8, min_trades: 100 }, promoted: [], tuning: [], health: { ts: iso(Date.now()), status: 'ok', checks: ['broker_api', 'data_api', 'disk_free', 'memory'].map(c => ({ check: c, status: 'ok' })) } };
}

/* ---------- what this book hands to the shared pages ---------- */
const RR = [[1.5, 'Under 1.5'], [2.05, '1.5 to 2'], [3.05, '2 to 3'], [Infinity, 'Over 3']], rrOf = t => { const k = Math.abs(t.entry_px - t.stop_px), v = k ? Math.abs(t.target_px - t.entry_px) / k : null; return v == null || !(v < 6) ? 'No fixed target' : RR.find(x => v < x[0])[1]; };
const KEPT = 400;   // the server sends its newest 400 trades
const sessionLine = M => { const s = session(M); return h('div', { class: 'status ' + (s.k || '') }, h('span', { class: 'dot' + (s.live ? ' on' : '') }), h('span', { text: s.t })); };
const APP = { ...US, id: 'us', probe: 'live.json', demo: () => new MemorySource({ 'live.json': JSON.stringify(demoData()) }),
  tabs: [['', 'Overview'], ['tonight', 'Tonight'], ['detailed', 'Detailed'], ['strategies', 'Strategies'], ['sides', 'Long & short'], ['risk', 'Risk'], ['wins', 'Wins vs losses'], ['compare', 'Compare'], ['behaviour', 'Market behavior'], ['calendar', 'Calendar'], ['health', 'Health']],
  views: { tonight: vNight, today: vNight, night: vNight, strategies: vStrategies, health: vHealth }, home: { night: 'tonight', today: 'tonight' }, alert: (M, id) => id === 'health' && (M.health || {}).status && M.health.status !== 'ok',
  load: async (src, refs) => { const j = json(refs.live || S.demo ? await src.text('live.json', refs.live) : null); return j && build(j); }, nodata: 'Connected. The server has not sent any data yet. This page fills in by itself when it does.',
  status: sessionLine, tag: (M, el) => { el.textContent = M.account === 'live' ? 'Live money' : 'Paper'; el.classList.toggle('live', M.account === 'live'); },
  foot: M => `Last update from the server ${when(T(M.updated))} Indian time. Entry times in the tables are Indian time; the time-of-day pages use New York time.${M.T.length >= KEPT ? ` The server sends its newest ${KEPT} trades, so the trade figures cover those.` : ''}`,
  trades: M => M.shape ??= [...M.T].reverse().map(t => ({ d: t.day, a: nyMins(t.day, t.a), when: clock(t.a), dur: t.a && t.b ? t.b - t.a : null, sym: t.symbol, strat: t.strategy, side: t.side > 0 ? 'LONG' : 'SHORT', gross: t.net_pnl + (t.costs || 0), costs: t.costs || 0, net: t.net_pnl, r: t.r_multiple || 0, exit: EXIT[t.exit_reason] || t.exit_reason || 'Closed', raw: t })),
  equity: M => M.T.length >= KEPT ? M.days.map(d => ({ d: d.d, end: d.end })) : null, capital: M => M.start || 1e5, overall: M => M.T.length >= KEPT ? M.now - M.start : sum(M.T, t => t.net_pnl), day: d => '#/night/' + d, none: () => 'The numbers fill in as soon as the first trade closes.',
  dim: { one: 'Strategy', many: 'strategies', name: id => { const n = sname(id); return (n.code ? n.code + ' ' : '') + n.name; }, short: id => sname(id).code || sname(id).name },
  sym: { one: 'Stock', many: 'Stocks' }, sides: { one: 'Side', all: 'Long and short', vs: 'Long vs short', keys: [['LONG', 'Long', 'act'], ['SHORT', 'Short', 'pink']], bucket: { title: 'Planned reward-to-risk', sub: 'Target distance divided by stop distance, fixed at entry', pin: 'Reward to 1 of risk', noun: 'Planned reward', order: [...RR.map(x => x[1]), 'No fixed target'], of: t => rrOf(t.raw) } },
  dur: span, durs: [[15 * MIN, 'Up to 15 min'], [30 * MIN, '15 to 30 min'], [60 * MIN, '30 to 60 min'], [120 * MIN, '1 to 2 hours'], [Infinity, 'Over 2 hours']], intraday: true,
  goals(M) { const need = (M.rules || {}).min_trades || 100, s = [...(M.strategies || [])].sort((a, b) => (b.shadow.n || 0) - (a.shadow.n || 0))[0]; return s && s.shadow.n ? [['Closest to a fair test', `${s.shadow.n} / ${need}`, s.shadow.n / need, `${sname(s.id).name}, simulated trades`]] : []; },
  openPage: 'tonight', openNow: M => M.O.map(t => ({ sym: t.symbol, strat: t.strategy, side: t.side > 0 ? 'LONG' : 'SHORT', entry: t.entry_px, last: t.last, r: t.r_multiple, net: t.net_pnl, raw: t })),
  known: M => M.T.concat(M.O).map(t => Object.assign(t, { key: t.open && !/open$/.test(t.key) ? t.key + '|open' : t.key })), toast: t => t.open ? `Opened ${side(t).toLowerCase()} ${t.symbol}` : `${t.symbol} closed, ${susd(t.net_pnl)}`,
  busy: () => !!(S.night && S.night.playing), leave() { if (S.night) { S.night.stop(); S.night = null; } } };
