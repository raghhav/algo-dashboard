/* ---------- the F&O book ---------- */
const DOC = { names: {}, data: null };
const code = id => (id.match(/^f\d+/) || [''])[0].toUpperCase();
const nameOf = id => DOC.names[id] || id.replace(/^f\d+_/, '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
const LEVEL = { trial: ['On trial', ''], earning: ['Earning', 'good'], pressing: ['Pressing', 'good'], bench: ['On the bench', ''], killed: ['Stopped', 'bad'] };
const EXIT = { stop: 'Premium stop hit', trailing_stop: 'Trailing stop, profit kept', idea_wrong: 'The index went the wrong way', time: 'Nothing happened in time', square_off: 'Closed at 3 pm', daily_loss_limit: 'Daily loss limit' };
const exitName = r => { const old = /_old_quote$/.test(r || ''), k = (r || '').replace(/_old_quote$/, ''); return (EXIT[k] || k.replace(/_/g, ' ')) + (old ? ' (last known price)' : ''); };
const sideName = t => t.side === 'UP' ? 'Call' : 'Put';
const idxName = k => ({ NIFTY: 'Nifty', SENSEX: 'Sensex' })[k] || k;
const contract = t => `${idxName(t.under)} ${(+t.strike).toLocaleString('en-IN')} ${t.side === 'UP' ? 'call' : 'put'}`;
function mk(r) {
  const t = { date: r.date, id: r.id, strategy: r.strategy, version: r.version, funded: r.funded === '1' || r.funded === true, under: r.under, side: r.side, strike: r.strike, expiry: r.expiry,
    lots: num(r.lots), qty: num(r.qty), entry: num(r.entry_price), exit: num(r.exit_price), a: mins(r.entry_time), b: mins(r.exit_time), best: num(r.best_price), risk: num(r.risk), costs: num(r.costs) || 0,
    gross: num(r.gross) || 0, net: num(r.net) || 0, r: num(r.r_net) || 0, bestR: num(r.best_r), exitReason: r.exit_reason, reason: r.reason, skip: r.skip_reason, delta: num(r.delta), iv: num(r.iv) };
  t.key = `${t.date} ${String(t.b ?? 0).padStart(8, '0')} ${t.id}`;
  return t;
}
const stats = ts => { const w = ts.filter(t => t.r > 0), l = ts.filter(t => t.r <= 0), sw = sum(w, t => t.r), sl = -sum(l, t => t.r); return { n: ts.length, wins: w.length, losses: l.length, net: sum(ts, t => t.net), avg: ts.length ? sum(ts, t => t.r) / ts.length : 0, total: sum(ts, t => t.r), pf: sl ? sw / sl : w.length ? Infinity : 0, costs: sum(ts, t => t.costs), avgWin: w.length ? sw / w.length : null, avgLoss: l.length ? -sl / l.length : null }; };
function build(raw) {
  DOC.data = json(raw.doc) || {}; DOC.names = Object.fromEntries((DOC.data.strategies || []).map(s => [s.id, s.name]));
  const status = json(raw.status), all = parseCSV(raw.trades).map(mk).sort((a, b) => a.key < b.key ? -1 : 1), paid = all.filter(t => t.funded);
  for (const s of (status || {}).strategies || []) if (!DOC.names[s.strategy]) DOC.names[s.strategy] = s.name;
  const open = ((status || {}).open || []).map(p => ({ ...p, open: true, date: status.date, entry: num(p.entry_price), last: num(p.mark), best: num(p.best_price), a: mins(p.entry_time), b: null, net: num(p.pnl) || 0, r: num(p.r_open) || 0, skip: p.skip_reason, key: 'open ' + p.id }));
  const capital = (status || {}).capital || 2e7, ids = [...new Set([...(DOC.data.strategies || []).map(s => s.id), ...((status || {}).strategies || []).map(s => s.strategy), ...all.map(t => t.strategy)])].sort();
  const strategies = ids.map(id => { const ts = all.filter(t => t.strategy === id), mine = ts.filter(t => t.funded); return { id, name: nameOf(id), st: ((status || {}).strategies || []).find(x => x.strategy === id) || null, doc: (DOC.data.strategies || []).find(x => x.id === id) || null, trades: ts, s: stats(ts), net: sum(mine, t => t.net), nf: mine.length }; });
  const days = []; let run = capital, peak = capital, fall = 0;
  for (const d of [...new Set(paid.map(t => t.date))]) { const ts = paid.filter(t => t.date === d), net = sum(ts, t => t.net); run += net; peak = Math.max(peak, run); fall = Math.max(fall, peak - run); days.push({ date: d, net, end: run, n: ts.length }); }
  const sessions = [...new Set(all.map(t => t.date).concat(status ? status.date : []))].filter(Boolean).sort();
  return { raw, curves: json(raw.curves) || {}, status, all, paid, open, capital, strategies, days, sessions, now: run, fall, logs: raw.logs || [], tail: raw.tail, fromLive: raw.fromLive, commit: raw.commit, s: stats(paid) };
}
const S = { src: null, M: null, raw: null, demo: false, checked: false, refsKey: '', stale: false, fresh: null, under: '', money: 'all', strat: '', sort: 'net', logq: '' };
const isToday = M => !!M.status && (S.demo || M.status.date === istToday());
const running = M => isToday(M) && M.status.state === 'running';
const statusAt = M => mins((M.status.updated || '').slice(11, 19));

function statusLine(M) {
  const st = M.status, o = (t, k, on) => h('div', { class: 'status ' + (k || '') }, h('span', { class: 'dot' + (on ? ' on' : '') }), h('span', { text: t }));
  if (S.demo) return o('A sample day, made up in your browser.', '', true);
  if (!st) return o('No F&O session has run yet. The server starts it at 8:35 am on weekdays.');
  if (st.halted) return o('Tracking only: ' + st.halted, 'bad');
  if (st.date !== istToday()) return o('Not running now. The server starts at 8:35 am on weekdays.');
  if (st.state === 'running') { const ago = Math.round((istNow() - new Date(st.updated.slice(0, 19))) / 60000); return ago > 15 ? o(`No update for ${span(ago)}. The server may have stopped, so check Logs.`, 'bad') : h('div', { class: 'status' }, h('span', { class: 'dot on' }), h('span', { id: 'ago', text: agoText(st) })); }
  return o(st.state === 'finished' ? 'Session finished. Everything is closed.' : st.note ? 'Stopped: ' + st.note : st.state.replace(/^./, c => c.toUpperCase()), st.state === 'stopped' ? 'bad' : '');
}
const agoText = st => { const s = Math.max(0, Math.round((istNow() - new Date(st.updated.slice(0, 19))) / 1000)); return `Running, updated ${s < 120 ? s + ' seconds' : Math.round(s / 60) + ' minutes'} ago`; };

/* ---------- today: the index, with every trade drawn where it happened ---------- */
const OPEN = 9 * 60 + 15, FLAT = 15 * 60, CLOSE = 15 * 60 + 5;
function moneyChart(trades, until, line, now) {   // the day's P&L: closed trades in steps, and live with the open ones. line: the live P&L; now: the result with open trades, when some are open
  let s = 0; const pts = [[OPEN, 0]]; for (const t of [...trades].sort((p, q) => p.b - q.b)) { const b = clamp(t.b, OPEN, CLOSE); pts.push([b, s], [b, s += t.net]); }
  const end = Math.max(pts.at(-1)[0], until); pts.push([end, s]);
  const fin = now ?? s, two = !!line || now != null, lk = two ? lineKey('', 'act') : null, ck = lineKey('', 'ink'), when = h('span'), shut = m => { let v = 0; for (const p of pts) { if (p[0] > m) break; v = p[1]; } return v; };
  const tell = m => { const v = m == null ? fin : line ? lineAt(line, m) : null; if (lk) lk.lastChild.textContent = `Live, with open trades ${v == null ? 'not recorded' : sinr(v)}`; ck.lastChild.textContent = `Closed trades ${sinr(m == null ? s : shut(m))}`; when.textContent = m == null ? '' : 'at ' + clock(m); return v; };
  const box = plot(w => {
    const H = w > 700 ? 210 : 180, L = 58, R = 16, ys = pts.concat(line || []).map(p => p[1]).concat(0, fin), lo0 = Math.min(...ys), hi0 = Math.max(...ys), pd = (hi0 - lo0) * .1 || 100, lo = lo0 - pd, hi = hi0 + pd, x = m => L + (clamp(m, OPEN, CLOSE) - OPEN) / (CLOSE - OPEN) * (w - L - R), y = v => 14 + (hi - v) / (hi - lo) * (H - 44);
    const g = sv('svg', { class: 'drag', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', tabindex: 0, 'aria-label': `Profit and loss through the day. ${two ? `Live, with open trades, ${sinr(fin)}. ` : ''}Closed trades ${sinr(s)}.` }), area = areaPath(line || pts, x, y);
    g.append(sv('defs', null, sv('clipPath', { id: 'mu' }, sv('rect', { x: 0, y: 0, width: w, height: y(0) })), sv('clipPath', { id: 'md' }, sv('rect', { x: 0, y: y(0), width: w, height: H }))));
    for (const v of niceTicks(lo, hi, 3)) g.append(sv('line', { x1: L, x2: w - R, y1: y(v), y2: y(v), stroke: v ? 'var(--line)' : 'var(--soft)', 'stroke-dasharray': v ? null : '2 4', opacity: v ? .6 : 1 }), sv('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, compact(v)));
    for (let t = 600; t <= FLAT; t += 60) g.append(sv('text', { x: x(t), y: H - 8, 'text-anchor': 'middle' }, `${t / 60 > 12 ? t / 60 - 12 : t / 60}${t === 600 ? ' am' : t === 720 ? ' pm' : ''}`));
    g.append(sv('path', { d: area, fill: 'var(--gain-wash)', 'clip-path': 'url(#mu)' }), sv('path', { d: area, fill: 'var(--loss-wash)', 'clip-path': 'url(#md)' }), ...(line ? [sv('path', { d: linePath(line, x, y), fill: 'none', stroke: 'var(--act)', 'stroke-width': 2, 'stroke-linejoin': 'round' })] : now != null ? [sv('line', { x1: x(end), x2: x(end), y1: y(s), y2: y(now), stroke: 'var(--act)', 'stroke-width': 2, 'stroke-dasharray': '3 3' })] : []), sv('path', { d: linePath(pts, x, y), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    const hair = sv('g', { visibility: 'hidden' }, sv('line', { y1: 8, y2: H - 26, stroke: 'var(--lamp)', 'stroke-width': 2 }), sv('circle', { r: 4, fill: 'var(--ink)' }), sv('circle', { r: 5.5, fill: 'var(--lamp)', stroke: 'var(--panel)', 'stroke-width': 2 })); g.append(hair); let cur = null;
    const show = m => { cur = m = clamp(m, OPEN, end); const v = tell(m); hair.setAttribute('visibility', 'visible'); hair.setAttribute('transform', `translate(${x(m)} 0)`); hair.children[1].setAttribute('cy', y(shut(m))); hair.children[2].setAttribute('cy', y(v ?? shut(m))); }, hide = () => { cur = null; hair.setAttribute('visibility', 'hidden'); tell(null); };
    const move = e => show(OPEN + (at(g, e, w, H)[0] - L) / (w - L - R) * (CLOSE - OPEN)); g.addEventListener('pointermove', move); g.addEventListener('pointerdown', move); g.addEventListener('pointerleave', hide); g.addEventListener('blur', hide);
    g.addEventListener('keydown', e => { const k = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (k) { e.preventDefault(); show((cur ?? end) + k); } else if (e.key === 'Escape') hide(); });
    return g;
  });
  tell(null); return h('div', { class: 'plot' }, box, h('div', { class: 'key' }, lk, ck, when));
}
function dayChart(M, chain, trades) {
  const pts = chain.series.map(s => ({ m: mins(s[0]), v: s[1], iv: s[2] })), read = h('div', { class: 'play soft', style: 'min-height:21px' });
  const val = m => { let b = pts[0]; for (const p of pts) { if (p.m > m) break; b = p; } return b.v; };
  const rest = () => { read.textContent = trades.length ? 'Each triangle is a trade: up for a call, down for a put. Tap one to open it.' : 'Trades on this index will be drawn on the line.'; };
  const box = plot(w => {
    const H = w > 700 ? 300 : 240, L = 58, R = 16, ys = pts.map(p => p.v).concat(chain.prev_close || []), lo0 = Math.min(...ys), hi0 = Math.max(...ys), pd = (hi0 - lo0) * .12 || 10, lo = lo0 - pd, hi = hi0 + pd;
    const x = m => L + (clamp(m, OPEN, CLOSE) - OPEN) / (CLOSE - OPEN) * (w - L - R), y = v => 14 + (hi - v) / (hi - lo) * (H - 44);
    const g = sv('svg', { class: 'drag', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': `${idxName(chain.key)} through the day with ${many(trades.length, 'trade')}. The list below has every value.` });
    for (const v of niceTicks(lo, hi, 4)) g.append(sv('line', { x1: L, x2: w - R, y1: y(v), y2: y(v), stroke: 'var(--line)', opacity: .6 }), sv('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, v.toLocaleString('en-IN')));
    for (let t = 600; t <= FLAT; t += 60) g.append(sv('text', { x: x(t), y: H - 8, 'text-anchor': 'middle' }, `${t / 60 > 12 ? t / 60 - 12 : t / 60}${t === 600 ? ' am' : t === 720 ? ' pm' : ''}`));
    if (chain.prev_close) g.append(sv('line', { x1: L, x2: w - R, y1: y(chain.prev_close), y2: y(chain.prev_close), stroke: 'var(--soft)', 'stroke-dasharray': '2 4' }), sv('text', { x: w - R, y: y(chain.prev_close) - 6, 'text-anchor': 'end' }, 'Yesterday’s close'));
    g.append(sv('path', { d: pts.map((p, i) => (i ? 'L' : 'M') + x(p.m).toFixed(1) + ' ' + y(p.v).toFixed(1)).join(''), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    const hair = sv('g', { visibility: 'hidden' }, sv('line', { y1: 8, y2: H - 26, stroke: 'var(--lamp)', 'stroke-width': 2 }), sv('circle', { r: 5, fill: 'var(--lamp)' })); g.append(hair);
    const marks = trades.map(t => {
      const X = x(t.a), Y = y(val(t.a)), up = t.side === 'UP', s = 7, off = up ? 15 : -15, win = t.net > 0, col = t.open ? 'var(--act)' : !t.funded ? 'var(--soft)' : win ? 'var(--gain)' : 'var(--loss)', X2 = x(t.b ?? pts.at(-1).m), Y2 = y(val(t.b ?? 9999));
      const e = sv('g', { class: 'bar' }, sv('line', { x1: X, y1: Y, x2: X2, y2: Y2, stroke: col, 'stroke-width': 2, 'stroke-dasharray': t.funded ? null : '3 3' }), sv('circle', { cx: X2, cy: Y2, r: 4, fill: 'var(--panel)', stroke: col, 'stroke-width': 2 }),
        sv('path', { d: `M${X} ${Y + off - (up ? s : -s)}l${s} ${up ? 2 * s : -2 * s}h${-2 * s}z`, fill: t.open || (win && t.funded) ? col : 'var(--panel)', stroke: col, 'stroke-width': 1.8, 'stroke-linejoin': 'round' }));
      g.append(e); return { t, X, Y: Y + off, e };
    });
    const near = e => { const [px_, py] = at(g, e, w, H); let b = null, bd = 26 ** 2; for (const k of marks) { const d = (k.X - px_) ** 2 + (k.Y - py) ** 2; if (d < bd) { bd = d; b = k; } } return [b, px_]; };
    const show = e => {
      const [k, X] = near(e); for (const q of marks) q.e.classList.toggle('wait', !!k && q !== k);
      if (k) { hair.setAttribute('visibility', 'hidden'); read.textContent = `${contract(k.t)}, ${nameOf(k.t.strategy)}, ${k.t.funded ? '' : 'followed without money, '}${sinr(k.t.net)}`; g.style.cursor = 'pointer'; return; }
      g.style.cursor = 'crosshair'; const m = OPEN + (X - L) / (w - L - R) * (CLOSE - OPEN); let p = pts[0]; for (const q of pts) if (Math.abs(q.m - m) < Math.abs(p.m - m)) p = q;
      hair.setAttribute('visibility', 'visible'); hair.setAttribute('transform', `translate(${x(p.m)} 0)`); hair.children[1].setAttribute('cy', y(p.v));
      read.textContent = `${clock(p.m)}: ${idxName(chain.key)} ${px(p.v)}${p.iv ? `, implied volatility ${(p.iv * 100).toFixed(1)}%` : ''}`;
    };
    g.addEventListener('pointermove', show); g.addEventListener('pointerdown', show); g.addEventListener('pointerleave', () => { hair.setAttribute('visibility', 'hidden'); for (const q of marks) q.e.classList.remove('wait'); rest(); });
    g.addEventListener('click', e => { const [k] = near(e); if (k) openTrade(k.t, trades); });
    return g;
  });
  rest();
  return [h('div', { class: 'plot' }, box, h('div', { class: 'key' }, [['Won', 'gain', 1], ['Lost', 'loss', 0], ['Open', 'act', 1], ['Followed without money', 'soft', 0]].map(([t, c, f]) => h('span', null, h('b', { style: `border-color:var(--${c});background:${f ? `var(--${c})` : 'transparent'}` }), t)))), read];
}
function ladder(t) {   // where the trade is closed, the entry, the best price so far and the price now, in units of risk
  if (t.entry == null || !t.risk) return null;
  const r = p => (p - t.entry) * t.qty / t.risk, now = r(t.last ?? t.entry), floor = r(t.floor ?? 0), best = Math.max(now, r(t.best ?? t.entry)), lo = Math.min(-1.05, now, floor) - .1, hi = Math.max(3, best + .5), W = 340, x = v => 8 + (v - lo) / (hi - lo) * (W - 16), win = now >= 0;
  return h('div', { class: 'lad' }, sv('svg', { viewBox: `0 0 ${W} 26`, role: 'img', 'aria-label': `Now ${fr(now)}, closes at ${fr(floor)}, best so far ${fr(best)}` },
    sv('line', { x1: x(floor), x2: W - 4, y1: 13, y2: 13, stroke: 'var(--line)', 'stroke-width': 6, 'stroke-linecap': 'round' }), sv('line', { x1: x(0), x2: x(now), y1: 13, y2: 13, stroke: win ? 'var(--gain)' : 'var(--loss)', 'stroke-width': 6 }),
    sv('line', { x1: x(floor), x2: x(floor), y1: 4, y2: 22, stroke: floor > 0 ? 'var(--ink)' : 'var(--loss)', 'stroke-width': 3, 'stroke-linecap': 'round' }), sv('line', { x1: x(0), x2: x(0), y1: 6, y2: 20, stroke: 'var(--soft)', 'stroke-width': 2 }),
    sv('circle', { cx: x(best), cy: 13, r: 4, fill: 'none', stroke: 'var(--soft)', 'stroke-width': 2 }), sv('circle', { cx: x(now), cy: 13, r: 7, fill: 'var(--lamp)', stroke: 'var(--panel)', 'stroke-width': 2.5 })),
  h('div', { class: 'ends' }, [[floor, `Closes at ${px(t.floor)} (${fr(floor)})`], [0, 'Entry ' + px(t.entry)], [now, 'Now ' + px(t.last)]].sort((a, b) => a[0] - b[0]).map(q => h('span', { text: q[1] }))));
}
function openRows(M) {
  if (!M.open.length) return null;
  return h('section', null, head('Open now'), h('ul', { class: 'rows' }, M.open.map(t => h('li', null, h('button', { type: 'button', class: 'op', onclick: () => openTrade(t, M.open) },
    h('div', { class: 'l1' }, h('span', { class: 'nm' }, h('span', { text: contract(t) }), h('small', { text: t.funded ? '' : 'followed only' })), h('span', { class: 'amt ' + cls(Math.round(t.net)), text: sinr(t.net) })), h('div', { class: 'sub', text: `${code(t.strategy)} ${nameOf(t.strategy)}` }), ladder(t))))));
}
const pill = s => s.st ? h('span', { class: 'pill ' + LEVEL[s.st.level][1], text: LEVEL[s.st.level][0] }) : null;
function vToday(M, day) {
  const last = M.sessions.at(-1), st = M.status;
  if (!last) return { stage: [h('div', { class: 'sum', text: '₹0' }), h('div', { class: 'cap', text: 'The first F&O session fills this page in. Until then, the strategies are on the Strategies page.' })], body: [] };
  day = day && M.sessions.includes(day) ? day : last;
  const isNow = st && st.date === day, done = M.all.filter(t => t.date === day), paid = done.filter(t => t.funded), opens = isNow ? M.open : [], net = sum(paid, t => t.net) + sum(opens.filter(t => t.funded), t => t.net);
  const i = M.sessions.indexOf(day), to = d => go(d === last ? '#/today' : '#/day/' + d), big = h('div', { class: 'sum ' + cls(Math.round(net)), text: sinr(net) }), follow = done.length - paid.length;
  const live = opens.filter(t => t.funded), until = isNow && running(M) ? clamp(mins((st.updated || '').slice(11, 19)), OPEN, CLOSE) : Math.max(FLAT, ...paid.map(t => Math.min(t.b, CLOSE)));
  const cap = paid.length || opens.length ? `${paid.length ? `${many(paid.length, 'funded trade')} closed${opens.length ? `, ${opens.length} open` : ''}, after ${inr(sum(paid, t => t.costs))} in charges.` : `${many(opens.length, 'trade')} open, none closed yet.`}${follow ? ` ${many(follow, 'more signal')} followed without money.` : ''}` : `No funded trades${follow ? `. ${many(follow, 'signal')} followed without money.` : isNow && running(M) ? ' yet.' : ' in this session.'}`;
  const chains = isNow ? (st.chains || []).filter(c => c.series.length > 1) : [], pick = chains.find(c => c.key === S.under) || chains[0], here = pick ? done.concat(opens).filter(t => t.under === pick.key && t.a != null) : [];
  const stage = [day === last ? null : h('div', { class: 'status' }, h('a', { href: '#/today', text: 'Go to the latest session' })),
    h('div', { class: 'head' }, big, h('div', { class: 'day' }, h('button', { class: 'ico', type: 'button', 'aria-label': 'Previous session', disabled: i <= 0, onclick: () => to(M.sessions[i - 1]) }, icon('left')), h('span', { text: dayName(day) }), h('button', { class: 'ico', type: 'button', 'aria-label': 'Next session', disabled: i >= M.sessions.length - 1, onclick: () => to(M.sessions[i + 1]) }, icon('right'))), h('div', { class: 'cap', text: (paid.length || opens.length ? ofCap(net, M.capital) + ' of capital. ' : '') + cap })),
    paid.length || live.length ? moneyChart(paid, until, liveLine(M.curves[day] || [], paid.concat(live), OPEN, until, net, 25), live.length ? net : null) : null,
    pick ? dayChart(M, pick, here) : null, chains.length > 1 ? h('div', { class: 'tools' }, seg(chains.map(c => [c.key, idxName(c.key)]), pick.key, v => { S.under = v; render(); }, 'Chart')) : null];
  const waits = isNow ? M.strategies.filter(s => s.st && s.st.note) : [];
  return { stage, body: [h('div', { class: waits.length ? 'two' : '' }, waits.length ? h('div', { class: 'side' }, openRows(M), h('section', null, head('What each strategy sees'), h('ul', { class: 'rows' }, waits.map(s => h('li', null, h('a', { class: 'op', style: 'color:inherit;text-decoration:none', href: '#/s/' + s.id }, h('div', { class: 'l1' }, h('span', { style: 'font-weight:600', text: s.name }), pill(s)), h('div', { class: 'small soft', style: 'margin-top:3px', text: s.st.note })))))) ) : openRows(M),
    h('div', null, tradeSection(done, 'Closed trades', isNow && running(M) ? 'Nothing has closed yet. Trades land here as they finish.' : 'No trades closed in this session.', { day: false })))] };
}

/* ---------- trades ---------- */
function tradeRow(t, list, day) {
  return h('li', { class: S.fresh && S.fresh.has(t.key) ? 'fresh' : '' }, h('button', { type: 'button', class: 'row trow', onclick: () => openTrade(t, list) }, h('span', { class: 'grow' }, h('span', { class: 'nm' }, h('span', { text: contract(t) }), t.funded ? null : h('small', { text: 'followed only' })),
    h('div', { class: 'sub', text: [day ? dshort(t.date) : null, clock(t.a), nameOf(t.strategy)].filter(Boolean).join(', ') })), rbar(t.r), h('span', { class: 'amt ' + (t.funded ? cls(Math.round(t.net)) : 'soft'), text: t.funded ? sinr(t.net) : fr(t.r) })));
}
function tradeSection(all, title, empty, { day = true, strat = true } = {}) {
  const box = h('div'), ctl = h('div', { class: 'ctl' }), ids = [...new Set(all.map(t => t.strategy))].sort(), some = all.some(t => t.funded) && all.some(t => !t.funded); let n = 25;
  const draw = () => {
    const id = strat && ids.includes(S.strat) ? S.strat : '', ts = all.filter(t => (!id || t.strategy === id) && (!some || S.money === 'all' || (S.money === 'paid') === t.funded)).reverse(), s = stats(ts);
    const e = h('select', { 'aria-label': 'Strategy', onchange: () => { S.strat = e.value; n = 25; draw(); } }, h('option', { value: '', text: 'All strategies' }), ids.map(i => h('option', { value: i, text: nameOf(i) }))); e.value = id;
    ctl.replaceChildren(...[some ? seg([['all', 'All'], ['paid', 'Funded'], ['free', 'Followed']], S.money, v => { S.money = v; n = 25; draw(); }, 'Money') : null, strat && ids.length > 1 ? e : null].filter(Boolean));
    box.replaceChildren(...(ts.length ? [ts.length > 1 ? h('div', { class: 'soft small', style: 'margin-bottom:8px', text: `${many(s.n, 'trade')}, ${s.wins} won, ${fr(s.avg)} on average` }) : null, h('ul', { class: 'rows' }, ts.slice(0, n).map(t => tradeRow(t, ts, day))),
      ts.length > n ? h('button', { type: 'button', class: 'btn', style: 'margin-top:14px', text: `Show ${Math.min(25, ts.length - n)} more`, onclick: () => { n += 25; draw(); } }) : null] : [h('div', { class: 'empty', text: all.length ? 'No trades match.' : empty })]).filter(Boolean));
  };
  draw(); return h('section', null, h('div', { class: 'sh' }, h('h2', { text: title }), ctl), box);
}
function openTrade(t, list) {
  const dl = h('dl', { class: 'dl' }), add = (k, v, c) => dl.append(h('dt', { text: k }), h('dd', { class: c || '' }, v)), i = list.indexOf(t), hop = d => openTrade(list[i + d], list);
  if (!t.funded) add('No money on it because', t.skip || '—');
  add('Strategy', h('a', { href: '#/s/' + t.strategy, text: nameOf(t.strategy), onclick: e => { e.preventDefault(); leave('#/s/' + t.strategy); } })); if (t.reason) add('Signal', t.reason);
  add('Bought', `${px(t.entry)} at ${clock(t.a)}`); if (t.open) { add('Price now', px(t.last)); add('Closes at', px(t.floor)); } else { add('Sold', `${px(t.exit)} at ${clock(t.b)}`); add('How it ended', exitName(t.exitReason)); add('Held for', span(t.b - t.a)); }
  add('Size', `${many(t.lots, 'lot')}, ${inr(t.entry * t.qty)} of premium`); add('Expiry', dlong(t.expiry)); add('Planned risk', inr(t.risk)); if (t.bestR != null) add('Best point', fr(t.bestR));
  if (!t.open) { add('Before charges', sinr(t.gross), cls(Math.round(t.gross))); add('Charges', inr(t.costs)); }
  sheet(contract(t), `${dayName(t.date)}${t.funded ? '' : ', followed only'}`, h('div', null, h('div', { class: 'big ' + cls(Math.round(t.net)), text: sinr(t.net) }), h('div', { class: 'soft', text: `${fr(t.r)}, ${t.net > 0 ? 'made' : 'lost'} ${Math.abs(t.r).toFixed(2)} times the planned risk` }), t.open ? h('div', { style: 'margin-top:20px' }, ladder(t)) : null, dl,
    list.length > 1 ? h('div', { class: 'pager' }, h('button', { type: 'button', class: 'btn', disabled: i <= 0, onclick: () => hop(-1) }, icon('left'), 'Previous'), h('button', { type: 'button', class: 'btn', disabled: i >= list.length - 1, onclick: () => hop(1) }, 'Next', icon('right'))) : null));
}

/* ---------- strategies: who pays and who earns ---------- */
function payChart(M) {
  const list = [...M.strategies].sort((a, b) => b.net - a.net), total = sum(list, s => s.net);
  return plot(w => {
    const wide = w > 640, L = wide ? 270 : 16, R = 92, RH = wide ? 32 : 46, rows = list.map(s => ({ id: s.id, name: s.name, v: s.net, n: s.nf })).concat({ name: 'All together', v: total, total: true }), H = rows.length * RH + 26;
    const top = Math.max(1, ...rows.map(r => r.v)), bot = Math.min(0, ...rows.map(r => r.v)), z = L + -bot / (top - bot) * (w - L - R), x = v => z + v / (top - bot) * (w - L - R);
    const g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': `Result of each strategy. Together ${sinr(total)}. The list below has every value.` });
    if (wide) g.append(sv('line', { x1: z, x2: z, y1: 8, y2: H - 8, stroke: 'var(--soft)', 'stroke-width': 1 }));
    rows.forEach((r, i) => {
      const y = 10 + i * RH + (r.total ? 8 : 0), by = wide ? y + 5 : y + 20, a = Math.min(z, x(r.v)), ww = Math.abs(x(r.v) - z), win = r.v > 0, col = r.total ? 'var(--ink)' : win ? 'var(--gain)' : 'var(--loss)';
      const e = sv('g', { class: 'bar', role: r.id ? 'link' : null, tabindex: r.id ? 0 : null, 'aria-label': `${r.name}, ${sinr(r.v)}` }, sv('rect', { x: 0, y: y - 2, width: w, height: RH, fill: 'transparent' }));
      if (r.total) g.append(sv('line', { x1: 16, x2: w - 16, y1: y - 5, y2: y - 5, stroke: 'var(--line)' }));
      e.append(sv('text', { x: wide ? L - 14 : 16, y: wide ? y + 19 : y + 13, 'text-anchor': wide ? 'end' : 'start', style: `font-size:14px;fill:var(--ink);font-weight:${r.total ? 700 : 400}` }, r.name));
      if (!wide) e.append(sv('line', { x1: z, x2: z, y1: by - 2, y2: by + 18, stroke: 'var(--soft)', 'stroke-width': 1 }));
      if (r.v) e.append(sv('rect', { x: win ? a + 1 : a, y: by, width: Math.max(3, ww - 1), height: 16, rx: 4, fill: r.total ? col : win ? col : 'var(--loss-wash)', stroke: win || r.total ? 'none' : col, 'stroke-width': 1.5 }));
      e.append(sv('text', { x: w - 14, y: by + 13, 'text-anchor': 'end', style: `font-size:14px;font-weight:600;fill:${r.total ? 'var(--ink)' : win ? 'var(--gain-ink)' : r.v < 0 ? 'var(--loss-ink)' : 'var(--soft)'}` }, r.v || r.total ? sinr(r.v) : 'No trades'));
      if (r.id) { const f = () => go('#/s/' + r.id); e.addEventListener('click', f); e.addEventListener('keydown', k => { if (k.key === 'Enter') f(); }); }
      g.append(e);
    });
    return g;
  });
}
const riskNow = (M, s) => s.st ? s.st.risk_pct ? `risks ${inr(M.capital * s.st.risk_pct / 100)} a trade` : 'no money on it' : '';
function progress(n) { const X = v => clamp(v, 0, 100) * 10; return sv('svg', { viewBox: '0 0 1000 12', height: 12, preserveAspectRatio: 'none', style: 'display:block;width:100%', role: 'img', 'aria-label': `${n} of 100 trades` }, sv('rect', { x: 0, y: 4, width: 1000, height: 4, fill: 'var(--line)' }), sv('rect', { x: 0, y: 4, width: X(n), height: 4, fill: 'var(--act)' }), [12, 30, 99.8].map(v => sv('rect', { x: X(v) - 1, y: 0, width: 2, height: 12, fill: 'var(--soft)' }))); }
function vStrategies(M) {
  const net = sum(M.strategies, s => s.net), up = M.strategies.filter(s => s.net > 0), dn = M.strategies.filter(s => s.net < 0), body = h('div'), common = (DOC.data || {}).common || {};
  const draw = () => {
    const key = { net: (a, b) => b.net - a.net, avg: (a, b) => (b.s.n ? b.s.avg : -99) - (a.s.n ? a.s.avg : -99), id: (a, b) => a.id < b.id ? -1 : 1 }[S.sort];
    body.replaceChildren(h('div', { class: 'sh' }, h('h2', { text: 'Every strategy' }), seg([['net', 'By money'], ['avg', 'By average'], ['id', 'By number']], S.sort, v => { S.sort = v; draw(); }, 'Order')),
      h('ul', { class: 'rows' }, [...M.strategies].sort(key).map(s => h('li', null, h('a', { class: 'row srow', href: '#/s/' + s.id }, h('span', { class: 'grow' }, h('span', { class: 'nm', style: 'display:flex;gap:9px;align-items:center;flex-wrap:wrap' }, h('span', { text: s.name }), pill(s)), h('div', { class: 'sub', text: [code(s.id), many(s.s.n, 'trade'), riskNow(M, s)].filter(Boolean).join(', ') })),
        h('span', { style: 'text-align:right' }, h('div', { class: 'amt ' + cls(Math.round(s.net)), text: s.nf ? sinr(s.net) : '—' }), h('div', { class: 'sub', text: s.s.n ? `${fr(s.s.avg)} average` : '' })), h('span', { class: 'full', style: 'padding-top:4px' }, progress(s.s.n)))))),
      h('p', { class: 'soft small note', text: 'The bar counts trades. The marks are 12 (trial over), 30 (first kill check) and 100 (pass or stop).' }));
  };
  draw();
  return { stage: [h('div', { class: 'status', text: 'Who pays, and who earns' }), h('div', { class: 'sum mid ' + cls(Math.round(net)), text: sinr(net) }), h('div', { class: 'cap', text: M.paid.length ? `${ofCap(net, M.capital)} of capital. ${up.length} of ${M.strategies.length} strategies made ${inr(sum(up, s => s.net))}. ${dn.length ? `${dn.length} lost ${inr(-sum(dn, s => s.net))}.` : 'None has lost money.'} One good strategy has to outweigh all the bad ones, so the money follows the results.` : 'No funded trades yet. They all start on trial with the same small risk, and the money then follows the results.' }), h('div', { class: 'plot' }, payChart(M))],
    body: [h('section', null, body), Object.keys(common).length ? h('section', null, h('h2', { text: 'How the money is managed' }), h('dl', { class: 'dl read' }, Object.entries(common).flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]))) : null] };
}
function vStrategy(M, id) {
  const s = M.strategies.find(x => x.id === id), back = h('div', { class: 'status' }, h('a', { href: '#/strategies', text: 'All strategies' }));
  if (!s) return { stage: [back, h('div', { class: 'sum mid', text: 'Not found' })], body: [] };
  const d = s.doc || {}, q = s.s, read = [['The idea', d.idea], ['Watches', d.watches], ['Gets in', d.entry], ['Wrong if', d.invalid], ['Fails when', d.fails_when]].filter(x => x[1]);
  let run = 0; const pts = s.trades.map((t, i) => { run += t.r; return { x: 'Trade ' + (i + 1), y: run, say: `after trade ${i + 1}, ${dshort(t.date)}`, t }; }), line = pts.length > 1 ? lineView(pts, { fmt: fr, base: 0, tick: v => `${sgn(v)}${Math.abs(v)}R`, label: `Running total of ${s.name} in units of risk`, onpick: p => openTrade(p.t, s.trades) }) : null;
  return { stage: [back, h('div', { class: 'sum mid', style: 'white-space:normal;font-size:clamp(32px,8vw,56px);line-height:1', text: s.name }), h('div', { class: 'cap' }, pill(s), ' ', s.st ? `${s.st.why}. ${riskNow(M, s).replace(/^./, c => c.toUpperCase())}.` : ''), line ? h('div', { class: 'plot' }, line.box) : null, line ? line.out : null],
    body: [s.st && s.st.note && running(M) ? h('section', null, h('h2', { text: 'Right now' }), h('p', { class: 'note', text: s.st.note })) : null, read.length ? h('section', null, h('h2', { text: 'How it works' }), h('dl', { class: 'dl read' }, read.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]))) : null,
      q.n ? h('section', null, facts([['Money', s.nf ? sinr(s.net) : '—', cls(Math.round(s.net)), many(s.nf, 'funded trade')], ['Average trade', fr(q.avg), cls(q.avg), `${fr(q.total)} in total`], ['Won', Math.round(q.wins / q.n * 100) + '%', '', `${fr(q.avgWin)} win, ${fr(q.avgLoss)} loss`], ['Won for each ₹1 lost', q.pf === Infinity ? 'No losses' : '₹' + q.pf.toFixed(2)]])) : null,
      tradeSection(s.trades, 'Trades', 'No trades yet.', { strat: false }), d.settings ? h('section', null, h('details', { class: 'fold', 'data-k': 'set' }, h('summary', { text: 'Exact settings' }), h('dl', { class: 'dl' }, Object.entries(d.settings).flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v == null ? 'none' : String(v) })])))) : null] };
}

/* ---------- options: who is positioned where ---------- */
function vOptions(M) {
  const st = M.status, chains = ((st || {}).chains || []).filter(c => Object.keys(c.oi || {}).length), c = chains.find(x => x.key === S.under) || chains[0];
  if (!c) return { stage: [h('div', { class: 'sum mid', text: 'No option prices yet' }), h('div', { class: 'cap', text: 'They appear here while the server is running, from 9:15 am on weekdays.' })], body: [] };
  const step = c.index ? (c.key === 'SENSEX' ? 100 : 50) : null, all = Object.entries(c.oi).map(([k, v]) => ({ k: +k, c: v[0], p: v[1] })).sort((a, b) => a.k - b.k), near = [...all].sort((a, b) => Math.abs(a.k - c.spot) - Math.abs(b.k - c.spot)).slice(0, 17).sort((a, b) => b.k - a.k);
  const read = h('div', { class: 'play soft', style: 'min-height:21px' }), rest = () => { read.textContent = 'Open interest: contracts still open at each strike. Point at a row to see the numbers.'; }; rest();
  const chart = plot(w => {
    const RH = 22, mid = w / 2, G = 38, H = near.length * RH + 34, top = Math.max(1, ...near.flatMap(r => [r.c, r.p])), len = v => v / top * (mid - G - 16), g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': 'Open interest in calls and puts by strike' });
    g.append(sv('text', { x: mid - G, y: 16, 'text-anchor': 'end', style: 'fill:var(--ink)' }, 'Puts'), sv('text', { x: mid + G, y: 16, style: 'fill:var(--ink)' }, 'Calls'));
    near.forEach((r, i) => { const y = 26 + i * RH, e = sv('g', { class: 'bar' }, sv('rect', { x: 0, y, width: w, height: RH, fill: 'transparent' }), sv('rect', { x: mid - G - len(r.p), y: y + 3, width: Math.max(1, len(r.p)), height: RH - 7, rx: 3, fill: 'var(--lamp)' }), sv('rect', { x: mid + G, y: y + 3, width: Math.max(1, len(r.c)), height: RH - 7, rx: 3, fill: 'var(--act)' }), sv('text', { x: mid, y: y + 14, 'text-anchor': 'middle' }, r.k.toLocaleString('en-IN')));
      const s = () => { read.textContent = `${r.k.toLocaleString('en-IN')}: ${short(r.p)} in puts, ${short(r.c)} in calls`; }; e.addEventListener('pointerenter', s); e.addEventListener('pointerdown', s); g.append(e); });
    const j = near.findIndex(r => r.k <= c.spot), y = 26 + (j < 0 ? near.length : j ? j - (c.spot - near[j].k) / (near[j - 1].k - near[j].k) + .5 : 0) * RH;
    g.append(sv('line', { x1: 16, x2: w - 16, y1: y, y2: y, stroke: 'var(--ink)', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }), sv('text', { x: w - 16, y: y - 5, 'text-anchor': 'end', style: 'fill:var(--ink);font-weight:600' }, px(c.spot)));
    g.addEventListener('pointerleave', rest); return g;
  });
  const small = (title, i, fmt, say) => { const p = c.series.filter(s => s[i] != null).map(s => ({ x: clock(mins(s[0])), y: s[i], say: clock(mins(s[0])) })); if (p.length < 3) return null; const v = lineView(p, { fmt, base: p[0].y, tick: fmt, height: 150, label: title, flat: true }); return h('section', null, h('h2', { text: title }), h('p', { class: 'soft small note', style: 'margin:4px 0 8px', text: say }), h('div', { class: 'plot', style: 'margin-top:0' }, v.box), v.out); };
  const p1 = i => { const v = c.series.map(q => q[i]).filter(x => x != null), n = Math.max(...v) - Math.min(...v) < .006 ? 2 : 1; return x => (x * 100).toFixed(n) + '%'; }, sp1 = x => sgn(+x.toFixed(1)) + Math.abs(x).toFixed(1);
  return { stage: [h('div', { class: 'status' }, h('span', { class: 'dot' + (running(M) ? ' on' : '') }), h('span', { text: `Prices at ${clock(statusAt(M))}${isToday(M) ? '' : ' on ' + dayName(st.date)}` })), h('div', { class: 'sum mid' }, px(c.spot), h('small', { text: idxName(c.key) })),
    h('div', { class: 'cap', text: `Options expire ${dayName(c.expiry)}, ${c.days_left ? many(c.days_left, 'session') + ' after this one' : 'the same day'}.${st.vix ? ` India VIX ${st.vix.toFixed(2)}.` : ''}` }), chains.length > 1 ? h('div', { class: 'tools' }, seg(chains.map(x => [x.key, idxName(x.key)]), c.key, v => { S.under = v; render(); }, 'Underlying')) : null, h('div', { class: 'plot' }, chart), read],
    body: [h('div', { class: 'two even' }, small('Implied volatility', 2, p1(2), 'The size of move the options are charging for.'), small('Option-implied level over the index', 3, sp1, 'In points. Rising means the options lean up, falling means they lean down.')), h('div', { class: 'two even' }, small('Extra price of downside puts', 4, p1(4), 'Compared with options at the current price. Higher means more fear.'), small('Bid-ask gap near the money', 5, x => (x * 100).toFixed(2) + '%', 'Market makers widen this when they expect trouble.'))] };
}

/* ---------- history and logs ---------- */
async function vLogs(M, name) {
  const logs = M.logs.filter(l => /^fno_\d{4}-\d\d-\d\d\.log$/.test(l.name)).sort((a, b) => a.name < b.name ? 1 : -1);
  if (name) {
    const l = logs.find(x => x.name === name), text = (name === 'live' ? M.tail : l ? await S.src.text(l.path) : '') || '', lines = text.split('\n').filter(Boolean), pre = h('pre', { class: 'log', tabindex: 0 });
    const draw = () => pre.replaceChildren(...lines.filter(x => x.toLowerCase().includes(S.logq.toLowerCase())).slice(-3000).map(x => h('span', { class: /ERROR|CRITICAL/.test(x) ? 'e' : /WARNING/.test(x) ? 'w' : /BOUGHT|SOLD|TAKEN|TRACKED/.test(x) ? 't' : '', text: x }))); draw();
    return { stage: [h('div', { class: 'status' }, h('a', { href: '#/logs', text: 'All logs' })), h('div', { class: 'sum mid', text: name === 'live' ? 'Today, live' : dayName(name.slice(4, 14)) })], body: [h('section', null, h('input', { type: 'search', class: 'find', placeholder: 'Search the log', 'aria-label': 'Search the log', value: S.logq, oninput: e => { S.logq = e.target.value; draw(); } }), pre)] };
  }
  const row = (href, t, sub) => h('li', null, h('a', { class: 'row srow', href }, h('span', { class: 'nm', text: t }), h('span', { class: 'soft small', text: sub })));
  return { stage: [h('div', { class: 'status', text: 'Server' }), h('div', { class: 'sum mid', text: 'Logs' }), h('div', { class: 'cap', text: 'What the F&O book did, line by line.' })], body: [h('section', null, M.tail || logs.length ? h('ul', { class: 'rows' }, M.tail && isToday(M) ? row('#/logs/live', 'Today, live', 'last 300 lines') : null, logs.map(l => row('#/logs/' + l.name, dayName(l.name.slice(4, 14)), l.size ? Math.max(1, Math.round(l.size / 1024)) + ' KB' : ''))) : h('div', { class: 'empty', text: 'Logs appear after the first session.' }))] };
}

/* ---------- sample data: made up here, generic names, no real rules ---------- */
function demoFiles() {
  let seed = 77; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, r2 = v => Math.round(v * 100) / 100;
  const ids = Array.from({ length: 10 }, (_, i) => `f${String(i + 1).padStart(2, '0')}_sample`), names = ids.map((_, i) => 'Sample strategy ' + 'ABCDEFGHIJ'[i]), days = [], end = Date.parse(istToday());
  for (let i = 0; days.length < 45; i++) { const d = new Date(end - i * 864e5); if (d.getUTCDay() % 6) days.unshift(d.toISOString().slice(0, 10)); }
  const F = ['date', 'id', 'strategy', 'version', 'funded', 'under', 'side', 'strike', 'expiry', 'lots', 'qty', 'entry_time', 'entry_price', 'exit_time', 'exit_price', 'exit_reason', 'best_price', 'iv', 'gross', 'costs', 'net', 'risk', 'r_net', 'best_r', 'reason', 'skip_reason'], rows = [], tm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}:05`, tally = ids.map(() => ({ n: 0, r: 0, net: 0 })), risk = i => i === 3 ? (tally[3].n > 14 ? .9 : tally[3].n > 11 ? .45 : .2) : tally[i].r > (tally[i].n < 12 ? -6 : 1.5) ? .2 : 0;
  const trade = (d, i, k, m0) => {
    const u = rnd() < .55 ? 'NIFTY' : 'SENSEX', lot = u === 'NIFTY' ? 65 : 20, up = rnd() < .5, x = rnd(), good = i === 3, R = x < .45 ? -1.03 : x < .7 - (good ? .1 : 0) ? -.35 : .2 - Math.log(1 - rnd()) * (good ? 3.1 : 1.1), pc = risk(i), fund = pc > 0, e = r2(40 + rnd() * 90), rk0 = e * .35 * lot, lots = Math.max(1, Math.floor(5e5 * (pc || .2) / 100 / rk0)), q = lots * lot, rk = e * .35 * q, cost = 52 + e * q * .0024, net = R * rk, ex = r2(Math.max(.05, e + (net + cost) / q)), hold = 8 + rnd() * 70, a = m0 ?? 580 + rnd() * 260, best = Math.max(R, R > 1.5 ? R * 1.6 : rnd());
    tally[i].n++; tally[i].r += R; if (fund) tally[i].net += net;
    rows.push([d, `${d}-${k}`, ids[i], '1.0', fund ? 1 : 0, u, up ? 'UP' : 'DOWN', (u === 'NIFTY' ? 25500 : 83200) + (up ? 1 : -1) * (u === 'NIFTY' ? 100 : 300), new Date(Date.parse(d) + (u === 'NIFTY' ? 9 - new Date(d).getUTCDay() : 11 - new Date(d).getUTCDay()) % 7 * 864e5).toISOString().slice(0, 10), lots, q, tm(a), e, tm(Math.min(900, a + hold)), ex, R > 1.5 ? 'trailing_stop' : R < -1 ? 'stop' : R < 0 ? 'time' : 'square_off', r2(e + best * rk / q), r2(.085 + rnd() * .085), r2(net + cost), r2(cost), r2(net), r2(rk), r2(R), r2(best), 'sample signal', fund ? '' : 'on the bench']);
  };
  days.forEach((d, j) => { let k = 0; ids.forEach((_, i) => { if (rnd() < (i > 7 ? .18 : .36)) trade(d, i, ++k, j === 44 ? 600 + k * 38 : null); }); });
  const mkChain = (key, s0, step, vol) => { const series = []; let s = s0 * (1 + .001), b = 12, iv = .128; for (let m = 556; m <= 812; m++) { s += (rnd() - .485) * vol; b += (rnd() - .5) * 1.4 - (b - 12) * .06; iv += (rnd() - .5) * .0009; series.push([tm(m).slice(0, 5), r2(s), iv, r2(b), .09 + Math.sin(m / 40) * .02 + rnd() * .006, .0035 + rnd() * .0012]); } const oi = {}, base = Math.round(s / step) * step; for (let i = -10; i <= 10; i++) oi[base + i * step] = [Math.round((i > 0 ? 9 - Math.abs(i - 3) * .9 : 2.2 + rnd()) * 1e6 * (i % 2 ? .6 : 1)), Math.round((i < 0 ? 8.5 - Math.abs(i + 2) * .9 : 2 + rnd()) * 1e6 * (i % 2 ? .6 : 1))]; return { key, index: true, expiry: days.at(-1), days_left: 2, spot: r2(s), prev_close: s0, series, oi }; };
  const st = ids.map((id, i) => { const t = tally[i], pc = risk(i); return { strategy: id, name: names[i], level: i === 3 && pc > .2 ? 'pressing' : pc ? 'trial' : 'bench', risk_pct: pc, why: `${t.n} trades averaging ${fr(t.r / t.n)}`, note: ['Waiting for a quiet hour', 'Waiting for the first signal', 'Armed: watching for a break', 'In a trade'][i % 4] }; });
  const chains = [mkChain('NIFTY', 25480, 50, 9), mkChain('SENSEX', 83150, 100, 29)], S1 = Math.round(chains[0].spot / 50) * 50 + 50;
  const status = { updated: `${days.at(-1)}T13:32:10`, date: days.at(-1), state: 'running', capital: 5e5, halted: '', vix: 13.2, chains, strategies: st, open: [{ id: 'o1', strategy: ids[3], funded: true, under: 'NIFTY', side: 'UP', strike: S1, expiry: days.at(-1), lots: 2, qty: 130, entry_time: '12:41:05', entry_price: 84.2, mark: 171.5, best_price: 182, floor: 133.1, risk: 3831, pnl: 11349, r_open: 2.96, reason: 'sample signal' }] };
  const curves = Object.fromEntries(days.map((d, j) => [d, demoLine(rows.filter(r => r[0] === d && r[4]).map(r => ({ a: mins(r[11]), b: mins(r[13]), net: r[20] })).concat(j === days.length - 1 ? [{ a: 761, b: null, net: 11349 }] : []), OPEN, j === days.length - 1 ? 812.2 : FLAT, 1)]));
  return new MemorySource({ 'journal/fno/pnl_curve.json': JSON.stringify(curves), 'journal/fno/status.json': JSON.stringify(status), 'journal/fno/trades.csv': [F.join(','), ...rows.map(r => r.join(','))].join('\n'), 'docs/fno_strategies.json': JSON.stringify({ common: {}, strategies: ids.map((id, i) => ({ id, name: names[i], idea: 'The real rules live in your private repo and show up here once you connect.' })) }) }, null);
}
async function fetchRaw(src, refs) {
  const main = refs.main || src.ref, live = refs['live-fno'], T = (p, r = main) => src.text(p, r), B = 'journal/fno/';
  const [a, b] = await Promise.all([T(B + 'status.json'), live ? T(B + 'status.json', live) : null]), upd = t => (json(t) || {}).updated || '', use = !!(live && b && upd(b) >= upd(a)), J = use ? live : main;
  const [trades, doc, logs, commit, tail] = await Promise.all([T(B + 'trades.csv', J), T('docs/fno_strategies.json'), src.list('logs', main).catch(() => []), src.lastCommit(), use ? T(B + 'log_tail.txt', live) : null]), curves = await T(B + 'pnl_curve.json', J) || (use ? await T(B + 'pnl_curve.json') : null);
  return { curves, status: use ? b : a, trades, doc, logs, commit, tail, fromLive: use, refs: { main, live } };
}

/* ---------- what this book hands to the shared pages ---------- */
const DTE = ['Expiry day', '1 day', '2 to 3 days', '4 to 7 days', 'Over a week'], dte = t => { const n = t.expiry ? Math.round((Date.parse(t.expiry) - Date.parse(t.date)) / 864e5) : null; return n == null || isNaN(n) ? null : DTE[n <= 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 7 ? 3 : 4]; };
const IVS = [[.1, 'Below 10%'], [.12, '10 to 12%'], [.15, '12 to 15%'], [.2, '15 to 20%'], [Infinity, 'Above 20%']];
const APP = { ...INDIA, id: 'fno', branch: 'live-fno', probe: 'journal/fno/status.json', demo: demoFiles,
  tabs: [['', 'Overview'], ['today', 'Today'], ['detailed', 'Detailed'], ['strategies', 'Strategies'], ['sides', 'Calls & puts'], ['risk', 'Risk'], ['wins', 'Wins vs losses'], ['compare', 'Compare'], ['behaviour', 'Market behavior'], ['calendar', 'Calendar'], ['options', 'Option chain']],
  views: { today: vToday, day: vToday, strategies: vStrategies, s: vStrategy, options: vOptions, logs: vLogs }, home: { day: 'today', s: 'strategies' },
  load: async (src, refs) => build(await fetchRaw(src, refs)), status: statusLine, ago: M => agoText(M.status), tag: (M, el) => { el.textContent = 'Paper'; },
  foot: M => `Paper money. ${M.fromLive ? 'Trades and prices come from the live feed, about a minute behind. ' : ''}Times are Indian time.`,
  extra: { label: 'Money', keys: [['paid', 'With money on it'], ['free', 'Followed without money'], ['all', 'With and without money']] },
  trades(M) { const k = F.extra || 'paid', c = M.shape ??= {}; return c[k] ??= M.all.filter(t => k === 'all' || (k === 'paid') === t.funded).map(t => ({ d: t.date, a: t.a, dur: t.a != null && t.b != null ? t.b - t.a : null, sym: contract(t), strat: t.strategy, side: t.side, gross: t.gross, costs: t.costs, net: t.net, r: t.r, exit: exitName(t.exitReason), free: !t.funded, raw: t })); },
  capital: M => M.capital, overall: M => M.now - M.capital, day: d => '#/day/' + d, none: M => { const n = M.all.filter(t => !t.funded).length; return `The numbers fill in as soon as the first trade with money on it closes.${n ? ` ${many(n, 'signal')} without money ${n === 1 ? 'is' : 'are'} under “Followed without money”, in the first filter at the top.` : ''}`; },
  dim: { one: 'Strategy', many: 'strategies', name: nameOf, short: id => code(id) || nameOf(id), go: id => '#/s/' + id },
  sym: { one: 'Contract', many: 'Index & contract' }, symGroup: { name: 'Index', of: t => idxName(t.raw.under) },
  sides: { one: 'Option', all: 'Calls and puts', vs: 'Call vs put', keys: [['UP', 'Call', 'act'], ['DOWN', 'Put', 'pink']], bucket: { title: 'Days to expiry', sub: 'Calendar days from the trade to the option’s expiry', pin: 'At entry', noun: 'Days to expiry', order: DTE, of: t => dte(t.raw) } },
  dur: span, durs: [[5, 'Up to 5 min'], [15, '5 to 15 min'], [30, '15 to 30 min'], [60, '30 to 60 min'], [Infinity, 'Over an hour']], intraday: true,
  behave: [{ title: 'Implied volatility at entry', sub: 'How much movement the option was charging for', pin: 'A year’s volatility', noun: 'Implied volatility', order: IVS.map(x => x[1]), of: t => t.raw.iv ? IVS.find(x => t.raw.iv < x[0])[1] : null }, { ...bestReached([[.5, 'Under 0.5R'], [1, '0.5 to 1R'], [2, '1 to 2R'], [4, '2 to 4R'], [Infinity, 'Over 4R']], t => t.bestR) }],
  goals(M) { const s = [...M.strategies].sort((a, b) => b.s.n - a.s.n)[0]; return s && s.s.n ? [['Closest to the 100-trade check', `${s.s.n} / 100`, s.s.n / 100, s.name]] : []; },
  openNow: M => M.open.map(t => ({ sym: contract(t), strat: t.strategy, side: t.side, entry: t.entry, last: t.last, r: t.r, net: t.funded ? t.net : 0, free: !t.funded, raw: t })),
  known: M => M.all.concat(M.open), toast: t => t.open ? `Bought ${contract(t)}` : `${contract(t)} closed, ${sinr(t.net)}` };
