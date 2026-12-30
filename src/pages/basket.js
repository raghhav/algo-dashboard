/* ---------- the basket ---------- */
const TIER = { mid: 'Mid cap', small: 'Small cap', micro: 'Micro cap' };
const EXIT = { first_stop: 'Hit its first stop', climbing_stop: 'Fell back to its climbing stop', review: 'Too slow, slot given to a new draw' };
const perc = (n, d = 1) => pct(n, d);
function mk(r) {
  const t = { id: r.id, version: r.version, sym: r.sym, tier: r.tier, industry: r.industry, qty: num(r.qty), entry: num(r.entry_price), entryDate: r.entry_date, exitDate: r.date, exit: num(r.exit_price), exitReason: r.exit_reason,
    sessions: num(r.sessions) || 0, stopPct: num(r.stop_pct), best: num(r.best_price), bestR: num(r.best_r), gross: num(r.gross) || 0, costs: num(r.costs) || 0, net: num(r.net) || 0, risk: num(r.risk), r: num(r.r_net) || 0 };
  t.key = `${r.date} ${r.exit_time} ${r.id}`;
  return t;
}
const stats = ts => { const w = ts.filter(t => t.r > 0), l = ts.filter(t => t.r <= 0), sw = sum(w, t => t.r), sl = -sum(l, t => t.r); return { n: ts.length, wins: w.length, losses: l.length, net: sum(ts, t => t.net), avg: ts.length ? sum(ts, t => t.r) / ts.length : 0, pf: sl ? sw / sl : w.length ? Infinity : 0, costs: sum(ts, t => t.costs), avgWin: w.length ? sw / w.length : null, avgLoss: l.length ? -sl / l.length : null }; };
function build(raw) {
  const status = json(raw.status), luck = json(raw.luck), doc = json(raw.doc) || {}, all = parseCSV(raw.trades).map(mk).sort((a, b) => a.key < b.key ? -1 : 1), capital = (status || {}).capital || 2e7;
  const open = ((status || {}).open || []).map(p => ({ ...p, open: true, entryDate: p.entry_date, stopPct: p.stop_pct, net: p.pnl, now: (p.last - p.entry) / p.one_r, floorR: (p.floor - p.entry) / p.one_r, bestR: (p.best - p.entry) / p.one_r, key: 'open ' + p.id }));
  const days = parseCSV(raw.daily).map(r => ({ date: r.date, equity: num(r.equity), open: num(r.open), breadth: num(r.breadth), closed: num(r.closed_today) }));
  if (status && status.equity != null && !days.some(d => d.date === status.date)) days.push({ date: status.date, equity: status.equity, open: open.length, breadth: status.breadth, closed: 0 });
  const picks = parseCSV(raw.picks), draws = [...new Set(picks.map(p => p.date))].sort().reverse().map(d => ({ date: d, rows: picks.filter(p => p.date === d) }));
  let peak = capital, fall = 0; for (const d of days) { peak = Math.max(peak, d.equity); fall = Math.max(fall, peak - d.equity); }
  return { status, luck, doc, all, open, days, draws, capital, fall, now: status ? status.equity : days.length ? days.at(-1).equity : capital, logs: raw.logs || [], tail: raw.tail, fromLive: raw.fromLive, s: stats(all) };
}
const S = { src: null, M: null, raw: null, demo: false, checked: false, refsKey: '', stale: false, fresh: null, logq: '', variant: 'same' };
const isToday = M => !!M.status && (S.demo || M.status.date === istToday());
const running = M => isToday(M) && M.status.state === 'running';
const agoText = st => { const s = Math.max(0, Math.round((istNow() - new Date(st.updated.slice(0, 19))) / 1000)); return `Watching the stops, updated ${s < 120 ? s + ' seconds' : Math.round(s / 60) + ' minutes'} ago`; };
function statusLine(M) {
  const st = M.status, o = (t, k, on) => h('div', { class: 'status ' + (k || '') }, h('span', { class: 'dot' + (on ? ' on' : '') }), h('span', { text: t }));
  if (S.demo) return o('A sample basket, made up in your browser.', '', true);
  if (!st) return o('The basket has not started yet. The server starts it at 8:35 am on weekdays.');
  if (st.blocked) return o('Not buying anything new: ' + st.blocked, 'bad');
  if (st.date !== istToday()) return o('Not running now. The server starts at 8:35 am on weekdays.');
  if (st.state === 'running') { const ago = Math.round((istNow() - new Date(st.updated.slice(0, 19))) / 60000); return ago > 15 ? o(`No update for ${span(ago)}. The server may have stopped, so check Logs.`, 'bad') : h('div', { class: 'status' }, h('span', { class: 'dot on' }), h('span', { id: 'ago', text: agoText(st) })); }
  return o(st.state === 'finished' ? 'Session finished. The shares are held overnight.' + (st.note ? ` Note: ${st.note}.` : '') : st.note ? 'Stopped: ' + st.note : st.state.replace(/^./, c => c.toUpperCase()), st.state === 'stopped' ? 'bad' : '');
}

/* ---------- the basket page: every share between its stop and its best price ---------- */
function board(M) {
  const list = [...M.open].sort((a, b) => b.now - a.now), read = h('div', { class: 'play soft', style: 'min-height:21px' }), rest = () => { read.textContent = '1R is the planned loss on a share. Point at one for its numbers, or tap it to open it.'; }; rest();
  const box = plot(w => {
    const wide = w > 640, RH = wide ? 27 : 40, L = wide ? 132 : 14, R = 74, T = 26, H = T + list.length * RH + 8, lo = Math.min(-1.15, ...list.map(p => p.now)), hi = Math.max(3, ...list.map(p => p.bestR)) + .25, x = v => L + (clamp(v, lo, hi) - lo) / (hi - lo) * (w - L - R);
    const g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': `${many(list.length, 'share')} by how far each has moved, in units of the planned loss. The list below has every value.` });
    for (const v of niceTicks(-1, hi, wide ? 7 : 4).filter(v => Number.isInteger(v))) g.append(sv('line', { x1: x(v), x2: x(v), y1: T - 6, y2: H - 6, stroke: v ? 'var(--line)' : 'var(--soft)', opacity: v ? .6 : 1 }), sv('text', { x: x(v), y: 14, 'text-anchor': 'middle' }, v ? `${sgn(v)}${Math.abs(v)}R` : 'Entry'));
    list.forEach((p, i) => {
      const y = T + i * RH, cy = wide ? y + RH / 2 : y + 27, win = p.now >= 0, a = Math.min(x(0), x(p.now)), ww = Math.abs(x(p.now) - x(0));
      const e = sv('g', { class: 'bar', role: 'button', tabindex: 0, 'aria-label': `${p.sym}, now ${fr(p.now)}, stop at ${fr(p.floorR)}` }, sv('rect', { x: 0, y, width: w, height: RH, fill: 'transparent' }),
        sv('text', { x: wide ? L - 12 : 14, y: wide ? cy + 5 : y + 14, 'text-anchor': wide ? 'end' : 'start', style: 'font-size:14px;fill:var(--ink)' }, p.sym),
        sv('line', { x1: x(p.floorR), x2: x(p.bestR), y1: cy, y2: cy, stroke: 'var(--line)', 'stroke-width': 3, 'stroke-linecap': 'round' }),
        ww > 1 ? sv('rect', { x: a, y: cy - 4, width: ww, height: 8, rx: 3, fill: win ? 'var(--gain)' : 'var(--loss-wash)', stroke: win ? 'none' : 'var(--loss)', 'stroke-width': 1.5 }) : null,
        sv('line', { x1: x(p.floorR), x2: x(p.floorR), y1: cy - 8, y2: cy + 8, stroke: p.floorR >= 0 ? 'var(--ink)' : 'var(--loss)', 'stroke-width': 3, 'stroke-linecap': 'round' }),
        p.bestR > p.now + .15 ? sv('circle', { cx: x(p.bestR), cy, r: 4, fill: 'var(--panel)', stroke: 'var(--soft)', 'stroke-width': 2 }) : null,
        sv('circle', { cx: x(p.now), cy, r: 6, fill: 'var(--lamp)', stroke: 'var(--panel)', 'stroke-width': 2 }),
        sv('text', { x: w - 12, y: cy + 5, 'text-anchor': 'end', style: `font-size:13.5px;fill:var(${win ? '--gain-ink' : '--loss-ink'})` }, fr(p.now)));
      const say = () => { for (const q of g.querySelectorAll('.bar')) q.classList.toggle('past', q !== e); read.textContent = `${p.sym}: ${sinr(p.net)}, now ${px(p.last)}. Sold if it falls to ${px(p.floor)} (${fr(p.floorR)}). Best so far ${fr(p.bestR)}.`; };
      e.addEventListener('pointerenter', say); e.addEventListener('focus', say); e.addEventListener('click', () => openTrade(p, list)); e.addEventListener('keydown', k => { if (k.key === 'Enter') openTrade(p, list); }); g.append(e);
    });
    g.addEventListener('pointerleave', () => { for (const q of g.querySelectorAll('.bar')) q.classList.remove('past'); rest(); });
    return g;
  });
  const key = (st, t) => h('span', null, h('b', { style: st }), t);
  return [h('div', { class: 'plot' }, box, h('div', { class: 'key' }, h('span', null, h('b', { class: 'o', style: 'background:var(--lamp);border-color:var(--lamp)' }), 'Now'), key('width:3px;height:14px;background:var(--loss);border-color:var(--loss);border-width:0', 'Stop, still below the entry'), key('width:3px;height:14px;background:var(--ink);border-width:0', 'Stop, now at or above the entry'), h('span', null, h('b', { class: 'o', style: 'border-color:var(--soft)' }), 'Best so far'))), read];
}
function breadthBar(st) {
  const steps = [...(st.breadth_steps || [])].sort((a, b) => a.from - b.from), now = st.breadth, cur = now == null ? null : [...steps].reverse().find(s => now >= s.from);
  return h('div', null, plot(w => {
    const X = v => 6 + clamp(v, 0, 100) / 100 * (w - 12), g = sv('svg', { viewBox: `0 0 ${w} 64`, height: 64, role: 'img', 'aria-label': now == null ? 'No reading today' : `${now.toFixed(0)}% of shares are rising` });
    steps.forEach((s, i) => { const to = steps[i + 1] ? steps[i + 1].from : 100, on = s === cur; g.append(sv('rect', { x: X(s.from) + (i ? 1 : 0), y: 22, width: X(to) - X(s.from) - 2, height: 12, rx: 3, fill: on ? 'var(--act)' : 'var(--line)' }), sv('text', { x: (X(s.from) + X(to)) / 2, y: 54, 'text-anchor': 'middle', style: on ? 'fill:var(--ink);font-weight:600' : '' }, s.new ? (w > 300 && to - s.from > 15 ? `up to ${s.new} new` : `${s.new}`) : 'none')); });
    if (now != null) g.append(sv('circle', { cx: X(now), cy: 28, r: 8, fill: 'var(--lamp)', stroke: 'var(--bg)', 'stroke-width': 2.5 }), sv('text', { x: clamp(X(now), 20, w - 20), y: 13, 'text-anchor': 'middle', style: 'fill:var(--ink);font-weight:600' }, now.toFixed(0) + '%'));
    return g;
  }), h('p', { class: 'small soft', style: 'margin:6px 0 0', text: st.plan_problem ? 'No reading today: ' + st.plan_problem : 'How many mid, small and micro caps are in a rising trend. It decides how many new shares may be bought.' }));
}
function vToday(M) {
  const st = M.status;
  if (!st) return { stage: [h('div', { class: 'sum', text: '₹0' }), h('div', { class: 'cap', text: 'The first session fills this page in. The rules are on the Rules page.' })], body: [] };
  const chg = M.now - M.capital, k = st.standing || {}, lv = { testing: ['Paper test', ''], passed: ['Passed the paper test', 'good'], stopped: ['Stopped', 'bad'] }[k.level] || ['', ''];
  const up = M.open.filter(p => p.net > 0).length, safe = M.open.filter(p => p.floorR >= 0).length;
  const stage = [h('div', { class: 'head' }, h('div', { class: 'sum ' + cls(Math.round(chg)), text: sinr(chg) }), h('div', { class: 'day' }, h('span', { text: dayName(st.date) })), h('div', { class: 'cap' }, `${ofCap(chg, M.capital)} since the start, `, h('span', { class: cls(Math.round(st.day_pnl)), text: sinr(st.day_pnl) }), ` in this session. ${M.open.length ? `${many(M.open.length, 'share')} held, ${up} in profit.` : 'No shares held yet.'}`)), M.open.length ? board(M) : null];
  const side = h('div', { class: 'side' }, h('section', null, head('Market check'), breadthBar(st)), h('section', null, facts([['Next draw', st.next_draw <= st.date ? 'Today' : dshort(st.next_draw), '', st.next_draw <= st.date ? 'later in this session' : 'the next draw day'], ['Free slots', String(st.slots - M.open.length), '', `of ${st.slots}`], ['Cash', inr(st.cash), '', `${Math.round(st.cash / st.equity * 100)}% of the book`], ['Can be drawn', st.can_draw ? qty(st.can_draw) : '—', '', 'shares today']])),
    h('section', null, h('div', { class: 'sh' }, h('h2', { text: 'The test so far' }), h('span', { class: 'pill ' + lv[1], text: lv[0] })), h('p', { class: 'note', style: 'margin:0 0 10px', text: k.why ? k.why + '.' : '' }), progress(k.closed || 0), h('p', { class: 'small soft', style: 'margin:6px 0 0', text: 'Closed trades out of 100. The first mark is the first check.' })),
    (st.log || []).length ? h('section', null, head('Today'), h('ul', { class: 'rows' }, [...st.log].reverse().slice(0, 12).map(l => h('li', null, h('div', { style: 'padding:9px 0;font-size:14.5px' }, h('span', { class: 'soft', text: clock(mins(l[0])) + '  ' }), l[1]))))) : null);
  return { stage, body: [h('div', { class: 'two' }, side, h('div', null, h('section', null, head('Shares held'), M.open.length ? h('ul', { class: 'rows' }, [...M.open].sort((a, b) => b.net - a.net).map((p, i, l) => tradeRow(p, l))) : h('div', { class: 'empty', text: 'The first weekly draw fills the basket, a few shares at a time.' }), M.open.length ? h('p', { class: 'small soft note', text: `${safe} of ${M.open.length} have a stop at or above the entry price, so only a gap or charges can turn them into a loss.` }) : null), tradeSection(M.all.slice(-8), 'Last sold', 'Nothing has been sold yet.')))] };
}
function progress(n) { const X = v => clamp(v, 0, 100) * 10; return sv('svg', { viewBox: '0 0 1000 12', height: 12, preserveAspectRatio: 'none', style: 'display:block;width:100%', role: 'img', 'aria-label': `${n} of 100 trades closed` }, sv('rect', { x: 0, y: 4, width: 1000, height: 4, fill: 'var(--line)' }), sv('rect', { x: 0, y: 4, width: X(n), height: 4, fill: 'var(--act)' }), [30, 99.8].map(v => sv('rect', { x: X(v) - 1, y: 0, width: 2, height: 12, fill: 'var(--soft)' }))); }

/* ---------- shares and trades ---------- */
function tradeRow(t, list) {
  return h('li', { class: S.fresh && S.fresh.has(t.key) ? 'fresh' : '' }, h('button', { type: 'button', class: 'row trow', onclick: () => openTrade(t, list) }, h('span', { class: 'grow' }, h('span', { class: 'nm' }, h('span', { text: t.sym }), h('small', { text: TIER[t.tier] || t.tier })),
    h('div', { class: 'sub', text: t.open ? `since ${dshort(t.entryDate)}, ${t.industry}` : `${dshort(t.entryDate)} to ${dshort(t.exitDate)}, ${EXIT[t.exitReason] || t.exitReason}` })), rbar(t.r), h('span', { class: 'amt ' + cls(Math.round(t.net)), text: sinr(t.net) })));
}
function tradeSection(all, title, empty) {
  const box = h('div'); let n = 25; const ts = [...all].reverse();
  const draw = () => box.replaceChildren(...(ts.length ? [h('ul', { class: 'rows' }, ts.slice(0, n).map(t => tradeRow(t, ts))), ts.length > n ? h('button', { type: 'button', class: 'btn', style: 'margin-top:14px', text: `Show ${Math.min(25, ts.length - n)} more`, onclick: () => { n += 25; draw(); } }) : null] : [h('div', { class: 'empty', text: empty })]).filter(Boolean));
  draw(); return h('section', null, head(title), box);
}
function openTrade(t, list) {
  const dl = h('dl', { class: 'dl' }), add = (k, v, c) => dl.append(h('dt', { text: k }), h('dd', { class: c || '' }, v)), i = list.indexOf(t), hop = d => openTrade(list[i + d], list);
  add('Bought', `${qty(t.qty)} at ${px(t.entry)}, ${dshort(t.entryDate)}`);
  if (t.open) { add('Price now', px(t.last)); add('Sold if it falls to', `${px(t.floor)} (${fr(t.floorR)})`); add('Value now', inr(t.last * t.qty)); } else { add('Sold', `${px(t.exit)}, ${dshort(t.exitDate)}`); add('How it ended', EXIT[t.exitReason] || t.exitReason); }
  add('Held for', many(t.sessions, 'session')); add('First stop', `${(t.stopPct || 0).toFixed(1)}% below the entry`); add('Planned risk', inr(t.risk)); add('Best point', fr(t.bestR)); add('Industry', t.industry);
  if (!t.open) { add('Before charges', sinr(t.gross), cls(Math.round(t.gross))); add('Charges', inr(t.costs)); } if (t.note) add('Note', t.note);
  sheet(t.sym, TIER[t.tier] || '', h('div', null, h('div', { class: 'big ' + cls(Math.round(t.net)), text: sinr(t.net) }), h('div', { class: 'soft', text: `${fr(t.r)}, ${t.net > 0 ? 'made' : 'lost'} ${Math.abs(t.r).toFixed(2)} times the planned risk` }), dl,
    list.length > 1 ? h('div', { class: 'pager' }, h('button', { type: 'button', class: 'btn', disabled: i <= 0, onclick: () => hop(-1) }, icon('left'), 'Previous'), h('button', { type: 'button', class: 'btn', disabled: i >= list.length - 1, onclick: () => hop(1) }, 'Next', icon('right'))) : null));
}

/* ---------- luck: this basket against other random draws under the same rules ---------- */
function fan(M) {
  const P = M.luck.path, mine = new Map(M.days.map(d => [d.date, (d.equity / M.capital - 1) * 100])), pts = P.map(([d, lo, mid, hi]) => ({ d, lo, mid, hi, me: mine.get(d) ?? null })), read = h('div', { class: 'cap' });
  const tell = p => read.replaceChildren(h('b', { text: dshort(p.d) }), ': ', h('span', { text: `this basket ${perc(p.me)}, the middle test basket ${perc(p.mid)}, most between ${perc(p.lo)} and ${perc(p.hi)}` })); tell(pts.at(-1));
  const box = plot(w => {
    const H = w > 700 ? 300 : 240, L = 50, R = w > 640 ? 110 : 16, v = pts.flatMap(p => [p.lo, p.hi, p.me]).filter(x => x != null).concat(0), lo0 = Math.min(...v), hi0 = Math.max(...v), pd = (hi0 - lo0) * .1 || 1, lo = lo0 - pd, hi = hi0 + pd, x = i => L + (pts.length < 2 ? .5 : i / (pts.length - 1)) * (w - L - R), y = a => 12 + (hi - a) / (hi - lo) * (H - 40);
    const path = (k, on = pts) => on.map((p, i) => [x(pts.indexOf(p)), p[k], i]).filter(q => q[1] != null).map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + y(q[1]).toFixed(1)).join('');
    const g = sv('svg', { class: 'drag', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': 'Return of this basket against 100 test baskets over time' });
    for (const t of niceTicks(lo, hi, 4)) g.append(sv('line', { x1: L, x2: w - R, y1: y(t), y2: y(t), stroke: t ? 'var(--line)' : 'var(--soft)', opacity: t ? .6 : 1 }), sv('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, `${sgn(t)}${Math.abs(t)}%`));
    g.append(sv('path', { d: pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.hi).toFixed(1)).join('') + [...pts].reverse().map((p, i) => 'L' + x(pts.length - 1 - i).toFixed(1) + ' ' + y(p.lo).toFixed(1)).join('') + 'Z', fill: 'var(--act)', opacity: .18 }),
      sv('path', { d: path('mid'), fill: 'none', stroke: 'var(--act)', 'stroke-width': 2, 'stroke-dasharray': '5 4' }), sv('path', { d: path('me'), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
    const e = pts.at(-1), me = [...pts].reverse().find(p => p.me != null);
    if (R > 50 && me) { let a = y(me.me), b = y(e.mid); if (Math.abs(a - b) < 16) { const s = a <= b ? -1 : 1, m = (a + b) / 2; a = m + s * 8; b = m - s * 8; } g.append(sv('text', { x: w - R + 8, y: a + 4, style: 'fill:var(--ink);font-weight:600' }, 'This basket'), sv('text', { x: w - R + 8, y: b + 4 }, 'Middle test')); }
    g.append(sv('text', { x: L, y: H - 6 }, dshort(pts[0].d)), pts.length > 1 ? sv('text', { x: w - R, y: H - 6, 'text-anchor': 'end' }, dshort(e.d)) : null || '');
    const hair = sv('line', { y1: 6, y2: H - 24, stroke: 'var(--lamp)', 'stroke-width': 2, visibility: 'hidden' }); g.append(hair);
    const over = ev => { const i = clamp(Math.round((at(g, ev, w, H)[0] - L) / (w - L - R) * (pts.length - 1)), 0, pts.length - 1); hair.setAttribute('visibility', 'visible'); hair.setAttribute('x1', x(i)); hair.setAttribute('x2', x(i)); tell(pts[i]); };
    g.addEventListener('pointermove', over); g.addEventListener('pointerdown', over); g.addEventListener('pointerleave', () => { hair.setAttribute('visibility', 'hidden'); tell(pts.at(-1)); });
    return g;
  });
  return [h('div', { class: 'plot' }, box, h('div', { class: 'key' }, h('span', null, h('b', { style: 'height:3px;background:var(--ink);border:0' }), 'This basket'), h('span', null, h('b', { style: 'height:0;border-width:0 0 2px;border-style:dashed;border-color:var(--act)' }), 'Middle test basket'), h('span', null, h('b', { style: 'background:var(--act);opacity:.35;border:0' }), 'Where 8 in 10 test baskets are'))), read];
}
function strip(v, mine) {   // every test basket's return as a stack of dots, with this basket marked
  return plot(w => {
    const xs = v.returns, all = xs.concat(mine ?? [], 0), lo0 = Math.min(...all), hi0 = Math.max(...all), pd = (hi0 - lo0) * .04 || 1, lo = lo0 - pd, hi = hi0 + pd, r = 4.5, cols = Math.max(8, Math.floor((w - 28) / (2 * r + 2))), X = a => 14 + (a - lo) / (hi - lo) * (w - 28), bins = {};
    for (const a of xs) { const b = Math.round((X(a) - 14) / (w - 28) * cols); (bins[b] ??= []).push(a); }
    const top = Math.max(...Object.values(bins).map(b => b.length)), H = top * (2 * r + 2) + 58, base = H - 26, g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': `${v.baskets} test baskets from ${perc(xs[0])} to ${perc(xs.at(-1))}` });
    g.append(sv('line', { x1: 14, x2: w - 14, y1: base + 1, y2: base + 1, stroke: 'var(--line)' }));
    for (const t of niceTicks(lo, hi, w > 500 ? 6 : 4)) g.append(sv('text', { x: X(t), y: H - 6, 'text-anchor': 'middle' }, `${sgn(t)}${Math.abs(t)}%`));
    for (const [b, ys] of Object.entries(bins)) ys.forEach((a, i) => { const c = sv('circle', { cx: 14 + b / cols * (w - 28), cy: base - r - 1 - i * (2 * r + 2), r, fill: a > 0 ? 'var(--gain)' : 'transparent', stroke: a > 0 ? 'var(--gain)' : 'var(--loss)', 'stroke-width': 1.5 }); c.append(sv('title', null, perc(a))); g.append(c); });
    if (mine != null) g.append(sv('line', { x1: X(mine), x2: X(mine), y1: 18, y2: base, stroke: 'var(--lamp)', 'stroke-width': 2.5 }), sv('text', { x: clamp(X(mine), 48, w - 48), y: 12, 'text-anchor': 'middle', style: 'fill:var(--ink);font-weight:600' }, `This basket ${perc(mine)}`));
    return g;
  });
}
function vLuck(M) {
  const L = M.luck; if (!L || !L.variants) return { stage: [h('div', { class: 'status', text: 'Was it the rules, or the draw?' }), h('div', { class: 'sum mid', text: 'Not yet' }), h('div', { class: 'cap', text: 'The day after the first draw, 100 other random baskets start running under the same rules, so you can see how much of the result was luck.' })], body: [] };
  const same = L.variants[0], day = [...M.days].reverse().find(d => d.date <= L.through), mine = day ? (day.equity / M.capital - 1) * 100 : null, below = mine == null ? null : Math.round(same.returns.filter(r => r < mine).length / same.returns.length * 100);
  const word = below == null ? '' : below >= 80 ? 'A lucky draw so far: judge the rules by the middle basket, not by this one.' : below <= 20 ? 'An unlucky draw so far: the same rules did better with most other draws.' : 'This draw is close to typical, so its result says something about the rules.';
  const cur = L.variants.find(v => v.id === S.variant) || same;
  return { stage: [h('div', { class: 'status', text: 'Was it the rules, or the draw?' }), h('div', { class: 'sum mid' }, below == null ? '—' : `${below} of 100`), h('div', { class: 'cap', text: below == null ? '' : `random baskets with the same rules did worse than this one. ${word}` }), L.path && L.path.length > 1 ? fan(M) : null],
    body: [h('section', null, h('div', { class: 'sh' }, h('h2', { text: 'Each dot is one test basket' }), seg(L.variants.map(v => [v.id, { same: 'Same rules', rising: 'Rising only', always: 'Always buying' }[v.id] || v.name]), cur.id, v => { S.variant = v; render(); }, 'Rules')), h('p', { class: 'small soft', style: 'margin:0 0 4px', text: cur.name + '. Filled dots made money.' }), strip(cur, cur === same ? mine : null)),
      h('section', null, h('h2', { text: 'Would another rule have done better?' }), h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['Rules', 'Middle basket', '8 in 10 between', 'In profit', 'Average trade, open ones too', 'Closed trades won'].map((t, i) => h('th', { class: i ? 'n' : '', text: t })))), h('tbody', null, L.variants.map(v => h('tr', null, h('td', { style: 'white-space:normal;min-width:180px', text: v.name }), h('td', { class: 'n ' + cls(v.median), text: perc(v.median) }), h('td', { class: 'n', text: `${perc(v.p10)} to ${perc(v.p90)}` }), h('td', { class: 'n', text: v.in_profit + '%' }), h('td', { class: 'n', text: fr(v.avg_r) }), h('td', { class: 'n', text: v.win_pct == null ? '—' : v.win_pct.toFixed(0) + '%' })))))),
        h('p', { class: 'small soft note', text: `Prices up to ${dlong(L.through)}. Test baskets start on the day of the first real draw, never earlier, and pay the same charges. All of them live through the same market, so a good market lifts every one.` }))] };
}

/* ---------- draws, history, rules, logs ---------- */
function vDraws(M) {
  const last = M.draws[0], n = d => d.rows.filter(r => r.status === 'bought').length;
  return { stage: [h('div', { class: 'status', text: 'What chance picked' }), h('div', { class: 'sum mid', text: many(sum(M.draws, n), 'share') }), h('div', { class: 'cap', text: last ? `bought in ${many(M.draws.length, 'draw')}. The latest was on ${dayName(last.date)}.` : 'No draw yet.' })],
    body: [M.draws.length ? h('section', null, M.draws.map((d, i) => h('details', { class: 'fold', open: i === 0 }, h('summary', { text: `${dayName(d.date)}: ${n(d)} bought${d.rows.length - n(d) ? `, ${d.rows.length - n(d)} skipped` : ''}` }), h('ul', { class: 'rows', style: 'margin-bottom:14px' }, d.rows.map(r => h('li', null, h('div', { class: 'row srow' }, h('span', { class: 'grow' }, h('span', { class: 'nm' + (r.status === 'bought' ? '' : ' soft') }, h('span', { text: r.sym }), h('small', { text: TIER[r.tier] || r.tier })), h('div', { class: 'sub', style: 'white-space:normal', text: r.status === 'bought' ? r.industry : 'Skipped: ' + r.reason })), h('span', { class: r.status === 'bought' ? 'amt' : 'soft', text: r.status === 'bought' ? `${qty(num(r.qty))} at ${px(num(r.price))}` : `drawn ${r.number}` })))))))) : null,
      h('p', { class: 'small soft note', style: 'margin-top:18px', text: 'The order comes from a random number fixed by the date and the version, and the full list of each week is saved. Anyone can repeat a draw and get the same names.' })] };
}
function vRules(M) {
  const r = M.doc.rules || {}, lad = M.doc.ladder || [];
  const chart = lad.length ? plot(w => {
    const H = 230, L = 46, R = 16, hi = 14, x = v => L + (v + 1) / (hi + 1) * (w - L - R), y = v => 12 + (11 - v) / 12.4 * (H - 44), fl = b => lad.reduce((f, [a, s]) => b >= a ? Math.max(f, s * b) : f, -1), g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': 'Where the stop sits for each best price reached. The rule in words is below.' });
    for (const v of [0, 5, 10]) g.append(sv('line', { x1: L, x2: w - R, y1: y(v), y2: y(v), stroke: v ? 'var(--line)' : 'var(--soft)', opacity: v ? .6 : 1 }), sv('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, v ? `+${v}R` : 'Entry'));
    let d = ''; for (let b = 0, p = null; b <= hi + .001; b += .05) { const f = fl(b); d += p == null ? `M${x(b)} ${y(f)}` : f > p + .3 ? `L${x(b)} ${y(p)}L${x(b)} ${y(f)}` : `L${x(b)} ${y(f)}`; p = f; }
    g.append(sv('path', { d, fill: 'none', stroke: 'var(--lamp)', 'stroke-width': 3, 'stroke-linejoin': 'round' })); for (const [a, s] of lad) g.append(sv('circle', { cx: x(a), cy: y(s * a), r: 5, fill: 'var(--lamp)', stroke: 'var(--panel)', 'stroke-width': 2 }), sv('text', { x: x(a) - 8, y: y(s * a) - 9, 'text-anchor': 'end', style: 'fill:var(--ink)' }, s ? `keeps ${fr(s * a).replace('.00', '')}` : 'no loss'));
    for (const v of [0, 2, 4, 8, 12]) g.append(sv('text', { x: x(v), y: H - 8, 'text-anchor': 'middle' }, v ? `+${v}R` : 'Entry')); return g;
  }) : null;
  return { stage: [h('div', { class: 'status', text: M.doc.version ? `Version ${M.doc.version}` : 'Rules' }), h('div', { class: 'sum mid', text: 'The rules' }), h('div', { class: 'cap', text: 'Where the stop sits (up) for the best price a share has reached (across). 1R is the planned loss.' }), chart ? h('div', { class: 'plot' }, chart) : null], body: [h('section', null, Object.keys(r).length ? h('dl', { class: 'dl read' }, Object.entries(r).flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })])) : h('div', { class: 'empty', text: 'The rules live in your private repo and show up here once you connect.' }))] };
}
async function vLogs(M, name) {
  const logs = M.logs.filter(l => /^basket_\d{4}-\d\d-\d\d\.log$/.test(l.name)).sort((a, b) => a.name < b.name ? 1 : -1);
  if (name) {
    const l = logs.find(x => x.name === name), text = (name === 'live' ? M.tail : l ? await S.src.text(l.path) : '') || '', lines = text.split('\n').filter(Boolean), pre = h('pre', { class: 'log', tabindex: 0 });
    const draw = () => pre.replaceChildren(...lines.filter(x => x.toLowerCase().includes(S.logq.toLowerCase())).slice(-3000).map(x => h('span', { class: /ERROR|CRITICAL/.test(x) ? 'e' : /WARNING/.test(x) ? 'w' : /BOUGHT|SOLD|draw done/.test(x) ? 't' : '', text: x }))); draw();
    return { stage: [h('div', { class: 'status' }, h('a', { href: '#/logs', text: 'All logs' })), h('div', { class: 'sum mid', text: name === 'live' ? 'Today, live' : dayName(name.slice(7, 17)) })], body: [h('section', null, h('input', { type: 'search', class: 'find', placeholder: 'Search the log', 'aria-label': 'Search the log', value: S.logq, oninput: e => { S.logq = e.target.value; draw(); } }), pre)] };
  }
  const row = (href, t, sub) => h('li', null, h('a', { class: 'row srow', href }, h('span', { class: 'nm', text: t }), h('span', { class: 'soft small', text: sub })));
  return { stage: [h('div', { class: 'status', text: 'Server' }), h('div', { class: 'sum mid', text: 'Logs' }), h('div', { class: 'cap', text: 'What the basket did, line by line.' })], body: [h('section', null, M.tail || logs.length ? h('ul', { class: 'rows' }, M.tail && isToday(M) ? row('#/logs/live', 'Today, live', 'last 300 lines') : null, logs.map(l => row('#/logs/' + l.name, dayName(l.name.slice(7, 17)), l.size ? Math.max(1, Math.round(l.size / 1024)) + ' KB' : ''))) : h('div', { class: 'empty', text: 'Logs appear after the first session.' }))] };
}

/* ---------- sample data: made up here, generic names, no real rules ---------- */
function demoFiles() {
  let seed = 41; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, r2 = v => Math.round(v * 100) / 100, gs = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd());
  const N = 90, days = [], end = Date.parse(istToday()); for (let i = 0; days.length < N; i++) { const d = new Date(end - i * 864e5); if (d.getUTCDay() % 6) days.unshift(d.toISOString().slice(0, 10)); }
  const mk = days.map(() => gs() * .009 + .0009), lad = [[3, .3], [6, .55]], fl = b => lad.reduce((f, [a, s]) => b >= a ? Math.max(f, s * b) : f, -1), IND = ['Chemicals', 'Healthcare', 'Capital goods', 'Textiles', 'Finance', 'Power'], TI = ['mid', 'small', 'micro'];
  function run(real) {
    let cash = 5e5, id = 0; const pos = [], T = [], K = [], eq = [];
    days.forEach((d, i) => {
      for (const p of [...pos]) { p.last *= 1 + mk[i] + p.dr + gs() * .024; p.sessions++; p.best = Math.max(p.best, p.last); p.floor = Math.max(p.floor, p.entry + fl((p.best - p.entry) / p.one) * p.one); if (p.last <= p.floor) { const net = (p.last - p.entry) * p.qty - 125; cash += p.last * p.qty - 125; pos.splice(pos.indexOf(p), 1); T.push({ ...p, exit: p.last, d, net, r: net / p.risk, reason: p.floor < p.entry ? 'first_stop' : 'climbing_stop' }); } }
      if (i % 10 === 0) for (let k = 0, m = 0; k < 4 && pos.length < 12 && cash > 6e4 && m < 9; m++) { const s = `SAMPLE${String.fromCharCode(65 + id / 26 % 26 | 0)}${String.fromCharCode(65 + id % 26)}`, e = r2(60 + rnd() * 700), sp = 5 + rnd() * 5, q = Math.floor(4000 / (e * sp / 100)), t = TI[id % 3], ind = IND[rnd() * 6 | 0]; id++; if (rnd() < .15) { K.push([d, '10:00:00', '1.0', m + 1, s, t, ind, 'skipped', '', '', 'bid-ask gap 1.32%']); continue; } k++; cash -= e * q; K.push([d, '10:00:00', '1.0', m + 1, s, t, ind, 'bought', e, q, '']); pos.push({ id: d + s, sym: s, tier: t, industry: ind, qty: q, entry: e, entry_date: d, stop_pct: r2(sp), one: e * sp / 100, one_r: e * sp / 100, risk: e * sp / 100 * q, best: e, floor: e * (1 - sp / 100), last: e, sessions: 0, dr: gs() * .0022, note: '' }); }
      eq.push(cash + sum(pos, p => p.last * p.qty));
    });
    return { pos, T, K, eq };
  }
  const me = run(true), test = Array.from({ length: 100 }, () => run()), q = (a, p) => { a = [...a].sort((x, y) => x - y); return a[Math.round(p * (a.length - 1))]; }, ret = v => r2((v / 5e5 - 1) * 100), last = days.at(-1), L = N - 2, eqN = me.eq[N - 1];
  const vr = (id, name, f) => { const R = test.map(t => r2(ret(t.eq[L]) * f[0] + f[1] + gs() * f[2])).sort((a, b) => a - b), rs = test.flatMap(t => t.T.map(x => x.r)), op = rs.concat(test.flatMap(t => t.pos.map(x => (x.last - x.entry) * x.qty / x.risk))); return { id, name, baskets: 100, median: q(R, .5), p10: q(R, .1), p90: q(R, .9), in_profit: R.filter(x => x > 0).length, avg_r: r2(sum(op) / op.length + f[1] / 40), win_pct: r2(rs.filter(x => x > 0).length / rs.length * 100), returns: R }; };
  const luck = { through: days[L], start: days[0], sessions: N - 1, path: days.slice(0, N - 1).map((d, i) => [d, ...[.1, .5, .9].map(p => ret(q(test.map(t => t.eq[i]), p)))]), variants: [vr('same', 'Same rules, other draws', [1, 0, 0]), vr('rising', 'Sample variant A', [1.1, .8, 1]), vr('always', 'Sample variant B', [1.2, -.9, 1])] };
  const open = me.pos.map(p => ({ ...p, entry: r2(p.entry), last: r2(p.last), floor: r2(p.floor), best: r2(p.best), pnl: r2((p.last - p.entry) * p.qty - 60), r: r2(((p.last - p.entry) * p.qty - 60) / p.risk) })), held = sum(me.pos, p => p.last * p.qty);
  const status = { updated: `${last}T13:32:10`, date: last, state: 'running', note: '', version: '1.0', capital: 5e5, equity: r2(eqN), cash: r2(eqN - held), day_pnl: r2(eqN - me.eq[N - 2]), blocked: '', breadth: 63.4, breadth_steps: [{ from: 60, new: 4 }, { from: 30, new: 2 }, { from: 0, new: 0 }], can_draw: 418, next_draw: new Date(Date.parse(last) + (15 - (new Date(last).getUTCDay() || 7)) * 864e5).toISOString().slice(0, 10), slots: 12,
    standing: { level: 'testing', closed: me.T.length, why: `${me.T.length} closed and ${open.length} open` }, log: [['09:20', `${open.length} shares watched`], ['11:42', 'SAMPLE sold at its climbing stop']], open };
  const csv = (head, rows) => [head, ...rows.map(r => r.join(','))].join('\n');
  return new MemorySource({ 'journal/basket/status.json': JSON.stringify(status), 'journal/basket/luck.json': JSON.stringify(luck), 'journal/basket/picks.csv': csv('date,time,version,number,sym,tier,industry,status,price,qty,reason', me.K), 'journal/basket/daily.csv': csv('date,equity,open,breadth', days.map((d, i) => [d, r2(me.eq[i]), '', r2(50 + 18 * Math.sin(i / 11) + gs() * 3)]).slice(0, -1)),
    'journal/basket/trades.csv': csv('date,id,version,sym,tier,industry,qty,entry_date,entry_price,exit_time,exit_price,exit_reason,sessions,stop_pct,best_price,best_r,gross,costs,net,risk,r_net', me.T.map(t => [t.d, t.id, '1.0', t.sym, t.tier, t.industry, t.qty, t.entry_date, t.entry, '11:42:00', r2(t.exit), t.reason, t.sessions, t.stop_pct, r2(t.best), r2((t.best - t.entry) / t.one), r2(t.net + 125), 125, r2(t.net), r2(t.risk), r2(t.r)])),
    'docs/basket_rules.json': JSON.stringify({ version: 'sample', rules: { 'Sample': 'The real rules live in your private repo and show up here once you connect.' }, ladder: lad }) }, null);
}
async function fetchRaw(src, refs) {
  const main = refs.main || src.ref, live = refs['live-basket'], T = (p, r = main) => src.text(p, r), B = 'journal/basket/';
  const [a, b] = await Promise.all([T(B + 'status.json'), live ? T(B + 'status.json', live) : null]), upd = t => (json(t) || {}).updated || '', use = !!(live && b && upd(b) >= upd(a)), J = use ? live : main;
  const [trades, picks, daily, luck, doc, logs, tail] = await Promise.all([T(B + 'trades.csv', J), T(B + 'picks.csv', J), T(B + 'daily.csv', J), T(B + 'luck.json', J), T('docs/basket_rules.json'), src.list('logs', main).catch(() => []), use ? T(B + 'log_tail.txt', live) : null]);
  return { status: use ? b : a, trades, picks, daily, luck, doc, logs, tail, fromLive: use, refs: { main, live } };
}

/* ---------- what this book hands to the shared pages ---------- */
const BREADTH = [[40, 'Below 40%'], [50, '40 to 50%'], [60, '50 to 60%'], [Infinity, 'Above 60%']];
const APP = { ...INDIA, id: 'basket', branch: 'live-basket', probe: 'journal/basket/status.json', demo: demoFiles, rmax: 6,
  tabs: [['', 'Overview'], ['holdings', 'Holdings'], ['detailed', 'Detailed'], ['sides', 'Company size'], ['risk', 'Risk'], ['wins', 'Wins vs losses'], ['compare', 'Compare'], ['behaviour', 'Market behavior'], ['calendar', 'Calendar'], ['luck', 'Luck'], ['draws', 'Draws'], ['rules', 'Rules']],
  views: { holdings: vToday, today: vToday, luck: vLuck, draws: vDraws, rules: vRules, logs: vLogs }, home: { today: 'holdings' },
  load: async (src, refs) => build(await fetchRaw(src, refs)), status: statusLine, ago: M => agoText(M.status), tag: (M, el) => { el.textContent = 'Paper'; },
  foot: M => `Paper money. ${M.fromLive ? 'Prices come from the live feed, a few minutes behind. ' : ''}Times are Indian time.`,
  trades: M => M.shape ??= M.all.map(t => ({ d: t.exitDate, a: null, when: 'sold', dur: t.sessions, sym: t.sym, strat: t.industry || 'Unknown', side: t.tier, gross: t.gross, costs: t.costs, net: t.net, r: t.r, exit: EXIT[t.exitReason] || t.exitReason, raw: t })),
  equity: M => M.days.filter(d => d.equity != null).map(d => ({ d: d.date, end: d.equity })), capital: M => M.capital, overall: M => M.now - M.capital, day: null,
  none: M => M.open.length ? `${many(M.open.length, 'share')} ${M.open.length === 1 ? 'is' : 'are'} held. Trades here last weeks to months, so the first results take time.` : 'The basket buys a few shares at each draw and holds them for weeks to months. The numbers fill in once the first one is sold.',
  dim: { one: 'Industry', many: 'industries', name: k => k, short: k => k.slice(0, 9) }, sym: { one: 'Share', many: 'Shares' },
  sides: { one: 'Size', all: 'Every size', vs: 'Company size', keys: [['mid', 'Mid cap', 'act'], ['small', 'Small cap', 'pink'], ['micro', 'Micro cap', 'amber']], bucket: bestReached([[1, 'Under 1R'], [2, '1 to 2R'], [4, '2 to 4R'], [8, '4 to 8R'], [Infinity, 'Over 8R']], t => t.bestR) },
  dur: n => many(Math.round(n), 'session'), durs: [[6, 'Up to a week'], [22, '1 to 4 weeks'], [44, '1 to 2 months'], [66, '2 to 3 months'], [Infinity, 'Over 3 months']],
  behave: [{ title: 'Market breadth on the day it was bought', sub: 'Share of stocks above their 50-day average', pin: 'Breadth', noun: 'Breadth at purchase', order: BREADTH.map(x => x[1]), of: (t, M) => { const by = M.breadthBy ??= new Map(M.days.map(d => [d.date, d.breadth])), v = by.get(t.raw.entryDate); return v == null ? null : BREADTH.find(x => v < x[0])[1]; } },
    { title: 'Month it was bought', sub: 'Shares drawn in the same month tend to move together', pin: 'By draw', noun: 'Bought in', of: t => monthName(t.raw.entryDate) }],
  goals: M => [['Closed trades towards the check', `${M.s.n} / 100`, M.s.n / 100, 'The first check comes at 30'], ...M.status ? [['Slots filled', `${M.open.length} / ${M.status.slots}`, M.open.length / (M.status.slots || 1)]] : []],
  openSub: 'The line and the calendar count these at their value on each day.', openPage: 'holdings',
  openNow: M => M.open.map(p => ({ sym: p.sym, strat: p.industry || 'Unknown', side: p.tier, entry: p.entry, last: p.last, r: p.r, net: p.net, raw: p })),
  known: M => M.all.concat(M.open), toast: t => t.open ? `Bought ${t.sym}` : `${t.sym} sold, ${sinr(t.net)}` };
