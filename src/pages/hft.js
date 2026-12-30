/* ---------- the fast book ---------- */
const DOC = { names: {}, data: null };
const code = id => (id.match(/^h\d+/) || [''])[0].toUpperCase();
const nameOf = id => DOC.names[id] || id.replace(/^h\d+_/, '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
const LEVEL = { testing: ['Testing', ''], passed: ['Passed', 'good'], stopped: ['Stopped', 'bad'] };
const EXIT = { target: 'Target hit', stop: 'Stop hit', stop_moved_up: 'Moved-up stop hit', stalled: 'It stalled', time: 'Out of time', square_off: 'Closed at 3 pm', daily_loss_limit: 'Daily loss limit', book_stopped: 'The book was stopped', paused: 'Closed while paused', restart: 'Closed after a restart' };
const exitName = r => { const old = /_old_quote$/.test(r || ''), k = (r || '').replace(/_old_quote$/, ''); return (EXIT[k] || k.replace(/_/g, ' ')) + (old ? ' (last known price)' : ''); };
const sideName = t => t.side === 'LONG' ? 'Long' : 'Short';
const exact = m => { if (m == null) return '—'; const s = Math.round(m * 60), H = Math.floor(s / 3600); return `${H % 12 || 12}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')} ${H < 12 ? 'am' : 'pm'}`; };
const held = s => { s = Math.max(0, Math.round(s)); return s < 60 ? `${s} seconds` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`; };
const cap1 = s => (s || '').replace(/^./, c => c.toUpperCase());
function mk(r) {
  const t = { date: r.date, id: r.id, strategy: r.strategy, version: r.version, sym: r.sym, side: r.side, qty: num(r.qty), entry: num(r.entry_price), exit: num(r.exit_price), ref: num(r.ref_price), slip: num(r.entry_slip),
    a: mins(r.entry_time), b: mins(r.exit_time), secs: num(r.seconds), risk: num(r.risk), costs: num(r.costs) || 0, gross: num(r.gross) || 0, net: num(r.net) || 0, r: num(r.r_net) || 0, bestR: num(r.best_r), delay: num(r.delay), exitReason: r.exit_reason, reason: r.reason };
  t.key = `${t.date} ${(t.b ?? 0).toFixed(3).padStart(9, '0')} ${t.id}`;
  return t;
}
const stats = ts => { const w = ts.filter(t => t.r > 0), l = ts.filter(t => t.r <= 0), sw = sum(w, t => t.r), sl = -sum(l, t => t.r); return { n: ts.length, wins: w.length, losses: l.length, net: sum(ts, t => t.net), gross: sum(ts, t => t.gross), costs: sum(ts, t => t.costs), avg: ts.length ? sum(ts, t => t.r) / ts.length : 0, total: sum(ts, t => t.r), pf: sl ? sw / sl : w.length ? Infinity : 0, avgWin: w.length ? sw / w.length : null, avgLoss: l.length ? -sl / l.length : null }; };
function build(raw) {
  DOC.data = json(raw.doc) || {}; DOC.names = Object.fromEntries((DOC.data.strategies || []).map(s => [s.id, s.name]));
  const status = json(raw.status), all = parseCSV(raw.trades).map(mk).sort((a, b) => a.key < b.key ? -1 : 1), known = (status || {}).strategies || [];
  for (const s of known) if (!DOC.names[s.strategy]) DOC.names[s.strategy] = s.name;
  const open = ((status || {}).open || []).map(p => ({ ...p, open: true, date: status.date, entry: num(p.entry_price), last: num(p.mark), a: mins(p.entry_time), b: null, net: num(p.pnl) || 0, r: num(p.r_open) || 0, key: 'open ' + p.id }));
  const capital = (status || {}).capital || 2e7, ids = [...new Set([...(DOC.data.strategies || []).map(s => s.id), ...known.map(s => s.strategy), ...all.map(t => t.strategy)])].sort();
  const strategies = ids.map(id => { const ts = all.filter(t => t.strategy === id); return { id, name: nameOf(id), st: known.find(x => x.strategy === id) || null, doc: (DOC.data.strategies || []).find(x => x.id === id) || null, trades: ts, s: stats(ts) }; });
  const days = []; let run = capital, peak = capital, fall = 0;
  for (const d of [...new Set(all.map(t => t.date))]) { const ts = all.filter(t => t.date === d), net = sum(ts, t => t.net); run += net; peak = Math.max(peak, run); fall = Math.max(fall, peak - run); days.push({ date: d, net, end: run, n: ts.length }); }
  const sessions = [...new Set(all.map(t => t.date).concat(status ? status.date : []))].filter(Boolean).sort();
  return { raw, curves: json(raw.curves) || {}, status, all, open, capital, strategies, days, sessions, now: run, fall, logs: raw.logs || [], tail: raw.tail, fromLive: raw.fromLive, commit: raw.commit, s: stats(all) };
}
const S = { src: null, M: null, raw: null, demo: false, checked: false, refsKey: '', stale: false, fresh: null, strat: '', sort: 'net', logq: '' };
const isToday = M => !!M.status && (S.demo || M.status.date === istToday());
const running = M => isToday(M) && M.status.state === 'running';

function statusLine(M) {
  const st = M.status, o = (t, k, on) => h('div', { class: 'status ' + (k || '') }, h('span', { class: 'dot' + (on ? ' on' : '') }), h('span', { text: t }));
  if (S.demo) return o('A sample day, made up in your browser.', '', true);
  if (!st) return o('No HFT session has run yet. It starts with the others on weekday mornings.');
  if (st.state === 'stopped' && st.note) return o('Stopped: ' + st.note, 'bad');
  if (st.halted) return o('No new trades: ' + st.halted, 'bad');
  if (st.date !== istToday()) return o('Not running now. It starts with the others on weekday mornings.');
  if (st.state === 'running') {
    const ago = Math.round((istNow() - new Date(st.updated.slice(0, 19))) / 60000);
    if (ago > 15) return o(`No update for ${span(ago)}. The server may have stopped, so check Logs.`, 'bad');
    if (st.paused) return o('Paused: ' + st.paused, 'bad');
    return h('div', { class: 'status' }, h('span', { class: 'dot on' }), h('span', { id: 'ago', text: agoText(st) }));
  }
  return o(st.state === 'finished' ? 'Session finished. Everything is closed.' : cap1(st.state), st.state === 'stopped' ? 'bad' : '');
}
const agoText = st => { const s = Math.max(0, Math.round((istNow() - new Date(st.updated.slice(0, 19))) / 1000)); return `Running, updated ${s < 120 ? s + ' seconds' : Math.round(s / 60) + ' minutes'} ago`; };

/* ---------- today: the day's money before and after charges, on one scale, and the live result with open trades; the shaded gap is the charges ---------- */
const BEGIN = 9 * 60 + 15, FLAT = 15 * 60, CLOSE = 15 * 60 + 5;
function dayChart(M, trades, until, line, now) {   // line: the live P&L; now: the result with open trades, when some are open
  let g0 = 0, n0 = 0; const pts = [{ m: BEGIN, g: 0, n: 0 }, ...trades.map(t => ({ m: clamp(t.b, BEGIN, CLOSE), g: g0 += t.gross, n: n0 += t.net, t }))], end = Math.max(pts.at(-1).m, clamp(until, BEGIN, CLOSE)), fin = now ?? n0;
  const read = h('div', { class: 'play soft' }), rest = () => { read.textContent = 'Each dot is a closed trade. Tap one to open it.'; };
  const box = plot(w => {
    const phone = w < 560, H = phone ? 250 : 310, L = 58, R = phone ? 20 : 122, ys = pts.flatMap(p => [p.g, p.n]).concat((line || []).map(p => p[1]), fin), lo0 = Math.min(0, ...ys), hi0 = Math.max(0, ...ys), pd = (hi0 - lo0) * .1 || 100, lo = lo0 - pd, hi = hi0 + pd;
    const x = m => L + (m - BEGIN) / (CLOSE - BEGIN) * (w - L - R), y = v => 14 + (hi - v) / (hi - lo) * (H - 44), P2 = (m, v) => x(m).toFixed(1) + ' ' + y(v).toFixed(1);
    const steps = k => pts.map((p, i) => i ? `L${P2(p.m, pts[i - 1][k])}L${P2(p.m, p[k])}` : 'M' + P2(p.m, p[k])).join('') + 'L' + P2(end, pts.at(-1)[k]);
    const back = [...pts].reverse().map((p, i, a) => `L${P2(i ? a[i - 1].m : end, p.n)}L${P2(p.m, p.n)}`).join('');
    const last = pts.at(-1), g = sv('svg', { class: 'drag', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', tabindex: 0, 'aria-label': `${many(trades.length, 'closed trade')}. Before charges ${sinr(last.g)}, after charges ${sinr(last.n)}. The list below has every trade.` });
    for (const v of niceTicks(lo, hi, 4)) g.append(sv('line', { x1: L, x2: w - R, y1: y(v), y2: y(v), stroke: v ? 'var(--line)' : 'var(--soft)', 'stroke-dasharray': v ? null : '2 4', opacity: v ? .6 : 1 }), sv('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, compact(v)));
    for (let t = 600; t <= FLAT; t += 60) g.append(sv('text', { x: x(t), y: H - 8, 'text-anchor': 'middle' }, `${t / 60 > 12 ? t / 60 - 12 : t / 60}${t === 600 ? ' am' : t === 720 ? ' pm' : ''}`));
    g.append(sv('path', { d: steps('g') + back + 'Z', fill: 'var(--loss-wash)' }), sv('path', { d: steps('g'), fill: 'none', stroke: 'var(--soft)', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }), ...(line ? [sv('path', { d: linePath(line, x, y), fill: 'none', stroke: 'var(--act)', 'stroke-width': 2, 'stroke-linejoin': 'round' })] : now != null ? [sv('line', { x1: x(end), x2: x(end), y1: y(last.n), y2: y(now), stroke: 'var(--act)', 'stroke-width': 2, 'stroke-dasharray': '3 3' })] : []), sv('path', { d: steps('n'), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    if (!phone) { const tags = [['Before charges', last.g], ['After charges', last.n]].concat(line || now != null ? [['Live', fin]] : []).sort((p, q) => q[1] - p[1]).map(([t, v]) => [t, v, y(v) + 4]); for (let i = 1; i < tags.length; i++) tags[i][2] = Math.max(tags[i][2], tags[i - 1][2] + 34); const over = tags.at(-1)[2] - (H - 36); if (over > 0) { tags.at(-1)[2] -= over; for (let i = tags.length - 2; i >= 0; i--) tags[i][2] = Math.min(tags[i][2], tags[i + 1][2] - 34); } for (const [t, v, Y] of tags) g.append(sv('text', { x: x(end) + 10, y: Y - 6 }, t), sv('text', { x: x(end) + 10, y: Y + 9, style: 'fill:var(--ink);font-weight:600' }, sinr(v))); }
    const hair = sv('g', { visibility: 'hidden' }, sv('line', { y1: 8, y2: H - 26, stroke: 'var(--lamp)', 'stroke-width': 2 }), sv('circle', { r: 4, fill: 'var(--soft)' }), sv('circle', { r: 4, fill: 'var(--ink)' }), sv('circle', { r: 5.5, fill: 'var(--lamp)', stroke: 'var(--panel)', 'stroke-width': 2 })); g.append(hair);
    const marks = pts.slice(1).map(p => { const e = sv('g', { class: 'bar' }, sv('circle', { cx: x(p.m), cy: y(p.n), r: 4.5, fill: p.t.net > 0 ? 'var(--gain)' : 'var(--panel)', stroke: p.t.net > 0 ? 'var(--panel)' : 'var(--loss)', 'stroke-width': p.t.net > 0 ? 1.5 : 2 })); g.append(e); return { ...p, X: x(p.m), Y: y(p.n), e }; });
    let cur = null;
    const pick = k => { cur = k ? marks.indexOf(k) : null; for (const q of marks) q.e.classList.toggle('past', !!k && q !== k); hair.setAttribute('visibility', 'hidden'); if (k) read.textContent = `${clock(k.m)}: ${sideName(k.t)} ${k.t.sym}, ${sinr(k.t.gross)} before charges, ${sinr(k.t.net)} after`; };
    const near = e => { const [a, b] = at(g, e, w, H); let k = null, bd = 18 ** 2; for (const q of marks) { const d = (q.X - a) ** 2 + (q.Y - b) ** 2; if (d < bd) { bd = d; k = q; } } return [k, a]; };
    const show = e => {
      const [k, X] = near(e); if (k) { g.style.cursor = 'pointer'; return pick(k); }
      pick(null); g.style.cursor = 'crosshair'; const m = clamp(BEGIN + (X - L) / (w - L - R) * (CLOSE - BEGIN), BEGIN, end); let p = pts[0]; for (const q of pts) if (q.m <= m) p = q;
      hair.setAttribute('visibility', 'visible'); hair.setAttribute('transform', `translate(${x(m)} 0)`); hair.children[1].setAttribute('cy', y(p.g)); hair.children[2].setAttribute('cy', y(p.n));
      const v = line ? lineAt(line, m) : null; hair.children[3].setAttribute('cy', y(v ?? p.n)); read.textContent = `${clock(m)}: ${v == null ? '' : `live ${sinr(v)}. `}Closed trades ${sinr(p.g)} before charges, ${sinr(p.n)} after`;
    };
    const hide = () => { pick(null); rest(); };
    g.addEventListener('pointermove', show); g.addEventListener('pointerdown', show); g.addEventListener('pointerleave', hide); g.addEventListener('blur', hide);
    g.addEventListener('click', e => { const [k] = near(e); if (k) openTrade(k.t, trades); });
    g.addEventListener('keydown', e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); pick(marks[clamp((cur ?? (k > 0 ? -1 : marks.length)) + k, 0, marks.length - 1)]); } else if (e.key === 'Escape') hide(); else if (e.key === 'Enter' && cur != null) openTrade(marks[cur].t, trades); });
    return g;
  });
  rest();
  return [h('div', { class: 'plot' }, box, h('div', { class: 'key' }, line || now != null ? lineKey(`Live, with open trades ${sinr(fin)}`, 'act') : null, lineKey(`Closed trades ${sinr(n0)}`, 'ink'), lineKey('Before charges', 'soft'), h('span', null, h('b', { style: 'border:0;background:var(--loss-wash)' }), 'Charges'), h('span', null, h('b', { class: 'o', style: 'border-color:var(--gain);background:var(--gain)' }), 'Won'), h('span', null, h('b', { class: 'o', style: 'border-color:var(--loss)' }), 'Lost'))), read];
}
function ladder(t) {   // stop, entry, price now and target on one line, in units of risk; a short is drawn the same way round, with profit to the right
  if (t.entry == null || !t.risk) return null;
  const s = t.side === 'LONG' ? 1 : -1, r = p => (p - t.entry) * s * t.qty / t.risk, now = r(t.last ?? t.entry), stop = r(t.stop), goal = r(t.target), lo = Math.min(stop, now, 0) - .15, hi = Math.max(goal, now) + .15, W = 340, x = v => 8 + (v - lo) / (hi - lo) * (W - 16);
  return h('div', { class: 'lad' }, sv('svg', { viewBox: `0 0 ${W} 26`, role: 'img', 'aria-label': `Now ${fr(now)}, stop at ${fr(stop)}, target at ${fr(goal)}` },
    sv('line', { x1: x(stop), x2: x(goal), y1: 13, y2: 13, stroke: 'var(--line)', 'stroke-width': 6, 'stroke-linecap': 'round' }), sv('line', { x1: x(0), x2: x(now), y1: 13, y2: 13, stroke: now >= 0 ? 'var(--gain)' : 'var(--loss)', 'stroke-width': 6 }),
    sv('line', { x1: x(stop), x2: x(stop), y1: 4, y2: 22, stroke: stop > 0 ? 'var(--ink)' : 'var(--loss)', 'stroke-width': 3, 'stroke-linecap': 'round' }), sv('line', { x1: x(goal), x2: x(goal), y1: 4, y2: 22, stroke: 'var(--gain)', 'stroke-width': 3, 'stroke-linecap': 'round' }), sv('line', { x1: x(0), x2: x(0), y1: 6, y2: 20, stroke: 'var(--soft)', 'stroke-width': 2 }),
    sv('circle', { cx: x(now), cy: 13, r: 7, fill: 'var(--lamp)', stroke: 'var(--panel)', 'stroke-width': 2.5 })),
  h('div', { class: 'ends' }, h('span', { text: 'Stop ' + px(t.stop) }), h('span', { text: 'Now ' + px(t.last) }), h('span', { text: 'Target ' + px(t.target) })));
}
function openRows(M) {
  if (!M.open.length) return null;
  return h('section', null, head('Open now'), h('ul', { class: 'rows' }, M.open.map(t => h('li', null, h('button', { type: 'button', class: 'op', onclick: () => openTrade(t, M.open) },
    h('div', { class: 'l1' }, h('span', { class: 'nm' }, h('span', { text: t.sym }), h('small', { text: sideName(t) })), h('span', { class: 'amt ' + cls(Math.round(t.net)), text: sinr(t.net) })), h('div', { class: 'sub', text: `${nameOf(t.strategy)}, since ${clock(t.a)}` }), ladder(t))))));
}
function capMeter(used, limit) {   // how much of the cap is in open trades right now
  const f = limit ? clamp(used / limit, 0, 1) : 0;
  return h('div', null, h('div', { style: 'display:flex;justify-content:space-between;gap:12px;align-items:baseline' }, h('span', { style: 'font-weight:600', text: used ? `${compact(used)} in open trades` : 'No money in the market now' }), h('span', { class: 'soft small', text: `cap ${compact(limit)}` })),
    sv('svg', { viewBox: '0 0 1000 12', height: 12, preserveAspectRatio: 'none', style: 'display:block;width:100%;margin-top:6px', role: 'img', 'aria-label': `${Math.round(f * 100)}% of the cap is in use` }, sv('rect', { x: 0, y: 2, width: 1000, height: 8, fill: 'var(--line)' }), sv('rect', { x: 0, y: 2, width: f * 1000, height: 8, fill: 'var(--act)' })));
}
const pill = s => s.st && LEVEL[s.st.level] ? h('span', { class: 'pill ' + LEVEL[s.st.level][1], text: LEVEL[s.st.level][0] }) : null;
function engineRoom(M) {
  const st = M.status, mem = st.memory || {}, day = st.day || {}, lost = Math.max(0, -(day.all || 0));
  return h('section', null, head('Cap and limits'), capMeter(st.used || 0, st.limit || M.capital), h('dl', { class: 'dl' }, [
    ['Lost today, of the most it may lose', day.limit ? `${inr(lost)} of ${inr(Math.abs(day.limit))}` : null], ['Price delay', st.delay ? `${st.delay.toFixed(1)} seconds` : null], ['Prices received', st.ticks ? qty(st.ticks) : null],
    ['Free memory on the server', mem.free != null ? `${Math.round(mem.free)} MB` : null], ['Lowest it has been today', mem.least != null ? `${Math.round(mem.least)} MB` : null], ['Memory this section uses', mem.own != null ? `${Math.round(mem.own)} MB` : null]].filter(x => x[1]).flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })])));
}
function vToday(M, day) {
  const last = M.sessions.at(-1), st = M.status;
  if (!last) return { stage: [h('div', { class: 'sum', text: '₹0' }), h('div', { class: 'cap', text: 'The first HFT session fills this page in. Until then, the strategies are on the Strategies page.' })], body: [] };
  day = day && M.sessions.includes(day) ? day : last;
  const isNow = st && st.date === day, done = M.all.filter(t => t.date === day), opens = isNow ? M.open : [], s = stats(done), up = sum(opens, t => t.net), net = s.net + up;
  const i = M.sessions.indexOf(day), to = d => go(d === last ? '#/today' : '#/day/' + d);
  const until = isNow && running(M) ? clamp(mins((st.updated || '').slice(11, 19)), BEGIN, CLOSE) : Math.max(FLAT, ...done.map(t => Math.min(t.b, CLOSE)));
  const cap = done.length ? `${many(done.length, 'closed trade')} ${s.gross >= 0 ? 'made' : 'lost'} ${inr(Math.abs(s.gross))} before charges, and charges took ${inr(s.costs)}.${opens.length ? ` The ${opens.length} still open ${opens.length === 1 ? 'is' : 'are'} ${up >= 0 ? 'up' : 'down'} ${inr(Math.abs(up))}.` : ''}` : opens.length ? `${many(opens.length, 'trade')} open, none closed yet.` : `No trades${isNow && running(M) ? ' yet' : ' in this session'}.`;
  const stage = [day === last ? null : h('div', { class: 'status' }, h('a', { href: '#/today', text: 'Go to the latest session' })),
    h('div', { class: 'head' }, h('div', { class: `sum ${Math.abs(net) >= 9999.5 ? 'mid ' : ''}${cls(Math.round(net))}`, text: sinr(net) }), h('div', { class: 'day' }, h('button', { class: 'ico', type: 'button', 'aria-label': 'Previous session', disabled: i <= 0, onclick: () => to(M.sessions[i - 1]) }, icon('left')), h('span', { text: dayName(day) }), h('button', { class: 'ico', type: 'button', 'aria-label': 'Next session', disabled: i >= M.sessions.length - 1, onclick: () => to(M.sessions[i + 1]) }, icon('right'))), h('div', { class: 'cap', text: (done.length || opens.length ? ofCap(net, M.capital) + ' of capital. ' : '') + cap })),
    done.length || opens.length ? dayChart(M, done, until, liveLine(M.curves[day] || [], done.concat(opens), BEGIN, until, net, 25), opens.length ? net : null) : null];
  const list = h('div', null, tradeSection(done, 'Closed trades', isNow && running(M) ? 'Nothing has closed yet. Trades land here as they finish.' : 'No trades closed in this session.', { day: false }));
  if (!isNow) return { stage, body: [list] };
  const each = M.strategies.filter(x => x.st);
  return { stage, body: [h('div', { class: 'two' }, h('div', { class: 'side' }, openRows(M), engineRoom(M), each.length ? h('section', null, head('Strategies today'), h('ul', { class: 'rows' }, each.map(x => { const ts = done.filter(t => t.strategy === x.id), v = sum(ts, t => t.net); return h('li', null, h('a', { class: 'row srow', href: '#/s/' + x.id }, h('span', { class: 'grow' }, h('span', { style: 'font-weight:600;display:flex;gap:9px;align-items:center;flex-wrap:wrap' }, x.name, pill(x)), h('div', { class: 'sub', text: `${many(ts.length, 'trade')}${x.st.missed ? `, ${many(x.st.missed, 'order')} missed` : ''}` })), h('span', { class: 'amt ' + cls(Math.round(v)), text: ts.length ? sinr(v) : '—' }))); }))) : null), list)] };
}

/* ---------- trades ---------- */
function tradeRow(t, list, day) {
  return h('li', { class: S.fresh && S.fresh.has(t.key) ? 'fresh' : '' }, h('button', { type: 'button', class: 'row trow', onclick: () => openTrade(t, list) }, h('span', { class: 'grow' }, h('span', { class: 'nm' }, h('span', { text: t.sym }), h('small', { text: sideName(t) })),
    h('div', { class: 'sub', text: [day ? dshort(t.date) : null, clock(t.a), nameOf(t.strategy)].filter(Boolean).join(', ') })), rbar(t.r), h('span', { class: 'amt ' + cls(Math.round(t.net)), text: sinr(t.net) })));
}
function tradeSection(all, title, empty, { day = true, strat = true } = {}) {
  const box = h('div'), ctl = h('div', { class: 'ctl' }), ids = [...new Set(all.map(t => t.strategy))].sort(); let n = 25;
  const draw = () => {
    const id = strat && ids.includes(S.strat) ? S.strat : '', ts = all.filter(t => !id || t.strategy === id).reverse(), s = stats(ts);
    const e = h('select', { 'aria-label': 'Strategy', onchange: () => { S.strat = e.value; n = 25; draw(); } }, h('option', { value: '', text: 'All strategies' }), ids.map(i => h('option', { value: i, text: nameOf(i) }))); e.value = id;
    ctl.replaceChildren(...(strat && ids.length > 1 ? [e] : []));
    box.replaceChildren(...(ts.length ? [ts.length > 1 ? h('div', { class: 'soft small', style: 'margin-bottom:8px', text: `${many(s.n, 'trade')}, ${s.wins} won, ${fr(s.avg)} on average` }) : null, h('ul', { class: 'rows' }, ts.slice(0, n).map(t => tradeRow(t, ts, day))),
      ts.length > n ? h('button', { type: 'button', class: 'btn', style: 'margin-top:14px', text: `Show ${Math.min(25, ts.length - n)} more`, onclick: () => { n += 25; draw(); } }) : null] : [h('div', { class: 'empty', text: empty })]).filter(Boolean));
  };
  draw(); return h('section', null, h('div', { class: 'sh' }, h('h2', { text: title }), ctl), box);
}
function openTrade(t, list) {
  const dl = h('dl', { class: 'dl' }), add = (k, v, c) => dl.append(h('dt', { text: k }), h('dd', { class: c || '' }, v)), i = list.indexOf(t), hop = d => openTrade(list[i + d], list), long = t.side === 'LONG';
  if (!t.open) { add('Before charges', sinr(t.gross), cls(Math.round(t.gross))); add('Charges', inr(t.costs)); }
  add('Strategy', h('a', { href: '#/s/' + t.strategy, text: nameOf(t.strategy), onclick: e => { e.preventDefault(); leave('#/s/' + t.strategy); } })); if (t.reason) add('Signal', t.reason);
  add(long ? 'Bought' : 'Sold short', `${px(t.entry)} at ${exact(t.a)}`);
  if (t.open) { add('Price now', px(t.last)); add('Stop', px(t.stop)); add('Target', px(t.target)); }
  else { add(long ? 'Sold' : 'Bought back', `${px(t.exit)} at ${exact(t.b)}`); add('How it ended', exitName(t.exitReason)); if (t.secs != null) add('Held for', held(t.secs)); }
  add('Size', `${qty(t.qty)} shares, ${inr(t.entry * t.qty)}`); add('Planned risk', inr(t.risk)); if (t.bestR != null) add('Best point', fr(t.bestR)); if (t.delay != null) add('Price delay then', `${t.delay.toFixed(1)} seconds`);
  sheet(t.sym, `${sideName(t)}, ${dayName(t.date)}`, h('div', null, h('div', { class: 'big ' + cls(Math.round(t.net)), text: sinr(t.net) }), h('div', { class: 'soft', text: `${fr(t.r)}, ${t.net > 0 ? 'made' : 'lost'} ${Math.abs(t.r).toFixed(2)} times the planned risk` }), t.open ? h('div', { style: 'margin-top:20px' }, ladder(t)) : null, dl,
    list.length > 1 ? h('div', { class: 'pager' }, h('button', { type: 'button', class: 'btn', disabled: i <= 0, onclick: () => hop(-1) }, icon('left'), 'Previous'), h('button', { type: 'button', class: 'btn', disabled: i >= list.length - 1, onclick: () => hop(1) }, 'Next', icon('right'))) : null));
}

/* ---------- strategies: does any of them earn more than its charges? ---------- */
function chargeChart(M) {
  const list = [...M.strategies].sort((a, b) => b.s.net - a.s.net);
  return plot(w => {
    const wide = w > 640, L = wide ? 230 : 18, R = 96, RH = wide ? 40 : 54, rows = list.map(s => ({ id: s.id, name: s.name, g: s.s.gross, v: s.s.net, n: s.s.n })).concat({ name: 'All together', g: M.s.gross, v: M.s.net, n: M.s.n, total: true }), H = rows.length * RH + 24;
    const top = Math.max(1, ...rows.flatMap(r => [r.v, r.g])), bot = Math.min(0, ...rows.flatMap(r => [r.v, r.g])), z = L + 8 + -bot / (top - bot) * (w - L - R - 16), x = v => z + v / (top - bot) * (w - L - R - 16);
    const g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': `Result of each strategy before and after charges. Together ${sinr(M.s.gross)} before, ${sinr(M.s.net)} after. The list below has every value.` });
    rows.forEach((r, i) => {
      const y = 8 + i * RH + (r.total ? 8 : 0), c = wide ? y + 20 : y + 34, e = sv('g', { class: 'bar', role: r.id ? 'link' : null, tabindex: r.id ? 0 : null, 'aria-label': `${r.name}, ${sinr(r.g)} before charges, ${sinr(r.v)} after` }, sv('title', null, `${r.name}: ${sinr(r.g)} before charges, ${sinr(r.v)} after`), sv('rect', { x: 0, y: y - 2, width: w, height: RH, fill: 'transparent' }));
      if (r.total) g.append(sv('line', { x1: 16, x2: w - 16, y1: y - 4, y2: y - 4, stroke: 'var(--line)' }));
      e.append(sv('text', { x: wide ? L - 14 : 18, y: wide ? c + 5 : y + 15, 'text-anchor': wide ? 'end' : 'start', style: `font-size:14px;fill:var(--ink);font-weight:${r.total ? 700 : 400}` }, r.name), sv('line', { x1: z, x2: z, y1: c - 12, y2: c + 12, stroke: 'var(--soft)', 'stroke-width': 1 }));
      if (r.n) e.append(sv('line', { x1: x(r.g), x2: x(r.v), y1: c, y2: c, stroke: 'var(--loss)', 'stroke-width': 2, opacity: .55 }), sv('circle', { cx: x(r.g), cy: c, r: 5.5, fill: 'var(--panel)', stroke: 'var(--act)', 'stroke-width': 2.2 }), sv('circle', { cx: x(r.v), cy: c, r: 6, fill: 'var(--ink)', stroke: 'var(--panel)', 'stroke-width': 2 }));
      e.append(sv('text', { x: w - 14, y: c + 5, 'text-anchor': 'end', style: `font-size:14px;font-weight:600;fill:${!r.n ? 'var(--soft)' : r.v > 0 ? 'var(--gain-ink)' : 'var(--loss-ink)'}` }, r.n ? sinr(r.v) : 'No trades'));
      if (r.id) { const f = () => go('#/s/' + r.id); e.addEventListener('click', f); e.addEventListener('keydown', k => { if (k.key === 'Enter') f(); }); }
      g.append(e);
    });
    return g;
  });
}
function progress(n) { const X = v => clamp(v, 0, 100) * 10; return sv('svg', { viewBox: '0 0 1000 12', height: 12, preserveAspectRatio: 'none', style: 'display:block;width:100%', role: 'img', 'aria-label': `${n} of 100 trades` }, sv('rect', { x: 0, y: 4, width: 1000, height: 4, fill: 'var(--line)' }), sv('rect', { x: 0, y: 4, width: X(n), height: 4, fill: 'var(--act)' }), [30, 99.8].map(v => sv('rect', { x: X(v) - 1, y: 0, width: 2, height: 12, fill: 'var(--soft)' }))); }
const counted = s => s.st && s.st.trades != null ? s.st.trades : s.s.n;
function vStrategies(M) {
  const up = M.strategies.filter(s => s.s.n && s.s.net > 0), ran = M.strategies.filter(s => s.s.n), body = h('div'), common = (DOC.data || {}).common || {}, s = M.s;
  const draw = () => {
    const key = { net: (a, b) => b.s.net - a.s.net, avg: (a, b) => (b.s.n ? b.s.avg : -99) - (a.s.n ? a.s.avg : -99), id: (a, b) => a.id < b.id ? -1 : 1 }[S.sort];
    body.replaceChildren(h('div', { class: 'sh' }, h('h2', { text: 'The strategies' }), seg([['net', 'By money'], ['avg', 'By average'], ['id', 'By number']], S.sort, v => { S.sort = v; draw(); }, 'Order')),
      h('ul', { class: 'rows' }, [...M.strategies].sort(key).map(x => h('li', null, h('a', { class: 'row srow', href: '#/s/' + x.id }, h('span', { class: 'grow' }, h('span', { class: 'nm', style: 'display:flex;gap:9px;align-items:center;flex-wrap:wrap' }, h('span', { text: x.name }), pill(x)), h('div', { class: 'sub', text: [code(x.id), many(x.s.n, 'trade'), x.s.n ? `${sinr(x.s.gross)} before charges` : ''].filter(Boolean).join(', ') })),
        h('span', { style: 'text-align:right' }, h('div', { class: 'amt ' + cls(Math.round(x.s.net)), text: x.s.n ? sinr(x.s.net) : '—' }), h('div', { class: 'sub', text: x.s.n ? `${fr(x.s.avg)} average` : '' })), h('span', { class: 'full', style: 'padding-top:4px' }, progress(counted(x))))))),
      h('p', { class: 'soft small note', text: 'The bar counts trades of the current version. The marks are 30 (first check: stop it if it loses) and 100 (pass or stop).' }));
  };
  draw();
  return { stage: [h('div', { class: 'status', text: 'Is the edge bigger than the charges?' }), h('div', { class: 'sum mid ' + cls(Math.round(s.net)), text: sinr(s.net) }), h('div', { class: 'cap', text: s.n ? `${ofCap(s.net, M.capital)} of capital. ${up.length} of ${ran.length} strategies that traded are ahead after charges. Together they ${s.gross >= 0 ? 'made' : 'lost'} ${inr(Math.abs(s.gross))} before charges, and charges took ${inr(s.costs)}.` : 'No trades yet. Fast trading pays charges on every small move, so each strategy has to prove it earns more than it pays.' }),
      s.n ? h('div', { class: 'plot' }, chargeChart(M), h('div', { class: 'key' }, h('span', null, h('b', { class: 'o', style: 'border-color:var(--act)' }), 'Before charges'), h('span', null, h('b', { class: 'o', style: 'border-color:var(--ink);background:var(--ink)' }), 'After charges'))) : null],
    body: [h('section', null, body), Object.keys(common).length ? h('section', null, h('h2', { text: 'How it trades' }), h('dl', { class: 'dl read' }, Object.entries(common).flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]))) : null] };
}
function vStrategy(M, id) {
  const s = M.strategies.find(x => x.id === id), back = h('div', { class: 'status' }, h('a', { href: '#/strategies', text: 'All strategies' }));
  if (!s) return { stage: [back, h('div', { class: 'sum mid', text: 'Not found' })], body: [] };
  const d = s.doc || {}, q = s.s, read = [['The idea', d.idea], ['Watches', d.watches], ['Gets in', d.entry], ['Gets out', d.exit], ['Fails when', d.fails_when]].filter(x => x[1]);
  let run = 0; const pts = s.trades.map((t, i) => { run += t.r; return { x: 'Trade ' + (i + 1), y: run, say: `after trade ${i + 1}, ${dshort(t.date)}`, t }; }), line = pts.length > 1 ? lineView(pts, { fmt: fr, base: 0, tick: v => `${sgn(v)}${Math.abs(v)}R`, label: `Running total of ${s.name} in units of risk, after charges`, onpick: p => openTrade(p.t, s.trades) }) : null;
  return { stage: [back, h('div', { class: 'sum mid', style: 'white-space:normal;font-size:clamp(32px,8vw,56px);line-height:1', text: s.name }), h('div', { class: 'cap' }, pill(s), ' ', s.st && s.st.why ? cap1(s.st.why) + '.' : ''), line ? h('div', { class: 'plot' }, line.box) : null, line ? line.out : null],
    body: [read.length ? h('section', null, h('h2', { text: 'How it works' }), h('dl', { class: 'dl read' }, read.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]))) : null,
      q.n ? h('section', null, facts([['After charges', sinr(q.net), cls(Math.round(q.net)), many(q.n, 'trade')], ['Before charges', sinr(q.gross), cls(Math.round(q.gross)), `${inr(q.costs)} in charges`], ['Average trade', fr(q.avg), cls(q.avg), `${fr(q.total)} in total`], ['Won', Math.round(q.wins / q.n * 100) + '%', '', `${fr(q.avgWin)} win, ${fr(q.avgLoss)} loss`]])) : null,
      tradeSection(s.trades, 'Trades', 'No trades yet.', { strat: false }), d.settings ? h('section', null, h('details', { class: 'fold', 'data-k': 'set' }, h('summary', { text: 'Exact settings' }), h('dl', { class: 'dl' }, Object.entries(d.settings).flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v == null ? 'none' : String(v) })])))) : null] };
}

/* ---------- history and logs ---------- */
async function vLogs(M, name) {
  const logs = M.logs.filter(l => /^hft_\d{4}-\d\d-\d\d\.log$/.test(l.name)).sort((a, b) => a.name < b.name ? 1 : -1);
  if (name) {
    const l = logs.find(x => x.name === name), text = (name === 'live' ? M.tail : l ? await S.src.text(l.path) : '') || '', lines = text.split('\n').filter(Boolean), pre = h('pre', { class: 'log', tabindex: 0 });
    const draw = () => pre.replaceChildren(...lines.filter(x => x.toLowerCase().includes(S.logq.toLowerCase())).slice(-3000).map(x => h('span', { class: /ERROR|CRITICAL/.test(x) ? 'e' : /WARNING/.test(x) ? 'w' : /BOUGHT|SHORTED|CLOSED|STOPPED|Day summary/.test(x) ? 't' : '', text: x }))); draw();
    return { stage: [h('div', { class: 'status' }, h('a', { href: '#/logs', text: 'All logs' })), h('div', { class: 'sum mid', text: name === 'live' ? 'Today, live' : dayName(name.slice(4, 14)) })], body: [h('section', null, h('input', { type: 'search', class: 'find', placeholder: 'Search the log', 'aria-label': 'Search the log', value: S.logq, oninput: e => { S.logq = e.target.value; draw(); } }), pre)] };
  }
  const row = (href, t, sub) => h('li', null, h('a', { class: 'row srow', href }, h('span', { class: 'nm', text: t }), h('span', { class: 'soft small', text: sub })));
  return { stage: [h('div', { class: 'status', text: 'Server' }), h('div', { class: 'sum mid', text: 'Logs' }), h('div', { class: 'cap', text: 'What the HFT book did, line by line.' })], body: [h('section', null, M.tail || logs.length ? h('ul', { class: 'rows' }, M.tail && isToday(M) ? row('#/logs/live', 'Today, live', 'last 300 lines') : null, logs.map(l => row('#/logs/' + l.name, dayName(l.name.slice(4, 14)), l.size ? Math.max(1, Math.round(l.size / 1024)) + ' KB' : ''))) : h('div', { class: 'empty', text: 'Logs appear after the first session.' }))] };
}

/* ---------- sample data: made up here, generic names, no real rules ---------- */
function demoFiles() {
  let seed = 41; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, r2 = v => Math.round(v * 100) / 100;
  const ids = Array.from({ length: 4 }, (_, i) => `h${String(i + 1).padStart(2, '0')}_sample`), names = ids.map((_, i) => 'Sample strategy ' + 'ABCD'[i]), syms = Array.from({ length: 12 }, (_, i) => 'SHARE' + (i + 1)), base = syms.map(() => 200 + rnd() * 2600), days = [], end = Date.parse(istToday()), CAP = 6e6, NOW = 812;
  for (let i = 0; days.length < 18; i++) { const d = new Date(end - i * 864e5); if (d.getUTCDay() % 6) days.unshift(d.toISOString().slice(0, 10)); }
  const F = ['date', 'id', 'strategy', 'version', 'sym', 'side', 'qty', 'signal_time', 'ref_price', 'entry_time', 'entry_price', 'exit_time', 'exit_price', 'exit_reason', 'seconds', 'stop_pct', 'gross', 'costs', 'net', 'entry_slip', 'risk', 'r_net', 'best_r', 'delay', 'reason'], rows = [], tally = ids.map(() => ({ n: 0, r: 0, w: 0, l: 0 })), last = { n: 0, gross: 0, costs: 0 };
  const tm = m => { const s = Math.round(m * 60); return [s / 3600, s / 60 % 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':'); };
  days.forEach((d, j) => {
    const now = j === days.length - 1, n = now ? 13 : 9 + Math.floor(rnd() * 8);
    for (let k = 0; k < n; k++) {
      const i = Math.floor(rnd() * 4), c = Math.floor(rnd() * syms.length), long = rnd() < .5, s = long ? 1 : -1, e = r2(base[c] * (1 + (rnd() - .5) * .02)), q = Math.round((3e5 + rnd() * 3e5) / e), risk = e * q * .004, a = 575 + (k + rnd() * .8) * ((now ? NOW : 880) - 575) / n, secs = 25 + rnd() * 520, x = rnd();
      const g = x < .4 ? -1 - rnd() * .1 : x < .58 ? -.3 + rnd() * .5 : (.5 + rnd() * 1.6) * (i === 2 ? 1.15 : 1), gross = g * risk, cost = 44 + e * q * .00036, net = gross - cost, r = net / risk, out = r2(e + s * gross / q);
      if (now) { last.n++; last.gross += gross; last.costs += cost; }
      tally[i].n++; tally[i].r += r; if (r > 0) tally[i].w += r; else tally[i].l -= r;
      rows.push([d, `${d}-${k + 1}`, ids[i], '1.0', syms[c], long ? 'LONG' : 'SHORT', q, tm(a - .03), e, tm(a), e, tm(a + secs / 60), out, g <= -1 ? 'stop' : g > 1.4 ? 'target' : g > .3 ? 'stop_moved_up' : 'stalled', Math.round(secs), .4, r2(gross), r2(cost), r2(net), r2(rnd() * .04), r2(risk), r2(r), r2(Math.max(r, rnd())), r2(.6 + rnd() * .6), 'sample signal']);
    }
  });
  const pos = (id, i, c, long, qv, now, m) => { const e = r2(base[c]), q = Math.round(qv / e), s = long ? 1 : -1, u = e * .004; return { id, strategy: ids[i], sym: syms[c], side: long ? 'LONG' : 'SHORT', qty: q, state: 'open', entry_time: tm(m), entry_price: e, mark: r2(e + s * now * u), stop: r2(e - s * u), target: r2(e + s * 1.8 * u), risk: r2(u * q), pnl: r2(now * u * q), r_open: r2(now), reason: 'sample signal' }; };
  const open = [pos('o1', 2, 4, true, 5.2e5, .92, 808), pos('o2', 0, 9, false, 3.9e5, -.35, 810)], net = last.gross - last.costs;
  const status = { updated: `${days.at(-1)}T13:32:10`, date: days.at(-1), mode: 'paper', state: 'running', note: '', ticks: 214380, capital: CAP, limit: CAP, used: sum(open, p => p.entry_price * p.qty), halted: '', paused: '', delay: .8, memory: { free: 310, own: 40, least: 265 }, day: { trades: last.n, gross: last.gross, costs: last.costs, net, all: net + sum(open, p => p.pnl), limit: -CAP * .004 }, open,
    strategies: ids.map((id, i) => { const t = tally[i]; return { strategy: id, name: names[i], version: '1.0', today: 3, missed: [2, 0, 1, 4][i], level: i === 1 ? 'stopped' : 'testing', trades: t.n, avg_r: t.r / t.n, profit_factor: t.l ? t.w / t.l : 0, why: `${t.n} trades averaging ${fr(t.r / t.n)}` }; }) };
  const curves = Object.fromEntries(days.map((d, j) => [d, demoLine(rows.filter(r => r[0] === d).map(r => ({ a: mins(r[9]), b: mins(r[11]), net: r[18] })).concat(j === days.length - 1 ? open.map(p => ({ a: mins(p.entry_time), b: null, net: p.pnl })) : []), BEGIN, j === days.length - 1 ? 812.2 : FLAT, .5)]));
  return new MemorySource({ 'journal/hft/pnl_curve.json': JSON.stringify(curves), 'journal/hft/status.json': JSON.stringify(status), 'journal/hft/trades.csv': [F.join(','), ...rows.map(r => r.join(','))].join('\n'), 'docs/hft_strategies.json': JSON.stringify({ common: {}, strategies: ids.map((id, i) => ({ id, name: names[i], idea: 'The real rules live in your private repo and show up here once you connect.' })) }) }, null);
}
async function fetchRaw(src, refs) {
  const main = refs.main || src.ref, live = refs['live-hft'], T = (p, r = main) => src.text(p, r), B = 'journal/hft/';
  const [a, b] = await Promise.all([T(B + 'status.json'), live ? T(B + 'status.json', live) : null]), upd = t => (json(t) || {}).updated || '', use = !!(live && b && upd(b) >= upd(a)), J = use ? live : main;
  const [trades, doc, logs, commit, tail] = await Promise.all([T(B + 'trades.csv', J), T('docs/hft_strategies.json'), src.list('logs', main).catch(() => []), src.lastCommit(), use ? T(B + 'log_tail.txt', live) : null]), curves = await T(B + 'pnl_curve.json', J) || (use ? await T(B + 'pnl_curve.json') : null);
  return { curves, status: use ? b : a, trades, doc, logs, commit, tail, fromLive: use, refs: { main, live } };
}

/* ---------- what this book hands to the shared pages ---------- */
const DELAYS = [[.75, 'Under 0.75 s'], [1.25, '0.75 to 1.25 s'], [2, '1.25 to 2 s'], [Infinity, 'Over 2 s']];
const APP = { ...INDIA, id: 'hft', branch: 'live-hft', probe: 'journal/hft/status.json', demo: demoFiles,
  tabs: [['', 'Overview'], ['today', 'Today'], ['detailed', 'Detailed'], ['strategies', 'Strategies'], ['sides', 'Long & short'], ['risk', 'Risk'], ['wins', 'Wins vs losses'], ['compare', 'Compare'], ['behaviour', 'Market behavior'], ['calendar', 'Calendar']],
  views: { today: vToday, day: vToday, strategies: vStrategies, s: vStrategy, logs: vLogs }, home: { day: 'today', s: 'strategies' },
  load: async (src, refs) => build(await fetchRaw(src, refs)), status: statusLine, ago: M => agoText(M.status), tag: (M, el) => { el.textContent = 'Paper'; },
  foot: M => `Paper money. ${M.fromLive ? 'Trades and prices come from the live feed, about a minute behind. ' : ''}Times are Indian time.`,
  trades: M => M.shape ??= M.all.map(t => ({ d: t.date, a: t.a, dur: t.secs, sym: t.sym, strat: t.strategy, side: t.side, gross: t.gross, costs: t.costs, net: t.net, r: t.r, exit: exitName(t.exitReason), raw: t })),
  capital: M => M.capital, overall: M => M.now - M.capital, day: d => '#/day/' + d, none: () => 'The numbers fill in as soon as the first trade closes. The strategies are already on the Strategies page.',
  dim: { one: 'Strategy', many: 'strategies', name: nameOf, short: id => code(id) || nameOf(id), go: id => '#/s/' + id }, sym: { one: 'Share', many: 'Shares' },
  sides: { one: 'Side', all: 'Long and short', vs: 'Long vs short', keys: [['LONG', 'Long', 'act'], ['SHORT', 'Short', 'pink']], bucket: bestReached([[.25, 'Under 0.25R'], [.5, '0.25 to 0.5R'], [1, '0.5 to 1R'], [Infinity, 'Over 1R']], t => t.bestR) },
  dur: held, durs: [[30, 'Up to 30 s'], [60, '30 to 60 s'], [180, '1 to 3 min'], [360, '3 to 6 min'], [Infinity, 'Over 6 min']], intraday: true,
  behave: [{ title: 'Price delay at entry', sub: 'How old the price was when the order went in', pin: 'Seconds', noun: 'Price delay', order: DELAYS.map(x => x[1]), of: t => t.raw.delay == null ? null : DELAYS.find(x => t.raw.delay < x[0])[1] }],
  goals(M) { const s = [...M.strategies].sort((a, b) => counted(b) - counted(a))[0]; return s && counted(s) ? [['Closest to the 100-trade check', `${counted(s)} / 100`, counted(s) / 100, s.name]] : []; },
  openNow: M => M.open.map(t => ({ sym: t.sym, strat: t.strategy, side: t.side, entry: t.entry, last: t.last, r: t.r, net: t.net, raw: t })),
  known: M => M.all.concat(M.open), toast: t => t.open ? `Opened ${sideName(t).toLowerCase()} ${t.sym}` : `${t.sym} closed, ${sinr(t.net)}` };
