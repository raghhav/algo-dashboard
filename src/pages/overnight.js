/* ---------- the overnight book: shares bought before the close and sold at the next open ---------- */
const EXIT = { open: 'Sold at the open', late: 'Sold later in the morning' }, P2 = n => pct(n, 2), P1 = n => pct(n, 1);
const nights = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), RISE = [[2.5, 'Under 2.5%'], [5, '2.5 to 5%'], [7.5, '5 to 7.5%'], [10, '7.5 to 10%'], [Infinity, 'Over 10%']], SCORE = [[.25, '<0.25%'], [.5, '0.25%+'], [.75, '0.5%+'], [1, '0.75%+'], [Infinity, '1%+']];
let WORDS = {}; const word = (k, other) => WORDS[k] || other;   // what the numbers are called comes with the rules from the private repo
const inStep = (list, v) => v == null ? null : list.find(x => v < x[0])[1];
function mk(r) {
  const t = { id: r.id, version: r.version, sym: r.sym, qty: num(r.qty), entry: num(r.entry_price), entryDate: r.entry_date, entryTime: r.entry_time, exitDate: r.date, exitTime: r.exit_time, exit: num(r.exit_price), exitReason: r.exit_reason,
    day: num(r.day_pct), usual: num(r.score), gross: num(r.gross) || 0, costs: num(r.costs) || 0, net: num(r.net) || 0, r: num(r.net_pct) || 0 };
  t.key = `${r.date} ${r.exit_time} ${r.id}`; t.side = nights(t.entryDate, t.exitDate) > 1 ? 'long' : 'one'; return t;
}
function build(raw) {
  const status = json(raw.status), doc = json(raw.doc) || {}; WORDS = doc.words || {}; const all = parseCSV(raw.trades).map(mk).sort((a, b) => a.key < b.key ? -1 : 1), capital = (status || {}).capital || 2e7;
  const open = ((status || {}).open || []).map(p => ({ ...p, open: true, entryDate: p.entry_date, entryTime: p.entry_time, day: p.day_pct, usual: p.score, net: p.pnl, r: p.pct, costs: p.buy_cost, key: 'open ' + p.id }));
  const days = parseCSV(raw.daily).map(r => ({ date: r.date, equity: num(r.equity) })); if (status && status.equity != null && !days.some(d => d.date === status.date)) days.push({ date: status.date, equity: status.equity });
  const picks = parseCSV(raw.picks), eves = [...new Set(picks.map(p => p.date))].sort().reverse().map(d => ({ date: d, rows: picks.filter(p => p.date === d), sold: all.filter(t => t.entryDate === d) }));
  return { status, doc, all, open, days, eves, capital, now: status ? status.equity : days.length ? days.at(-1).equity : capital, logs: raw.logs || [], tail: raw.tail, fromLive: raw.fromLive, first: days.length ? days[0].date : '' };
}
const S = { src: null, M: null, raw: null, demo: false, checked: false, refsKey: '', stale: false, fresh: null, logq: '' };
const isToday = M => !!M.status && (S.demo || M.status.date === istToday()), running = M => isToday(M) && M.status.state === 'running';
const agoText = st => { const s = Math.max(0, Math.round((istNow() - new Date(st.updated.slice(0, 19))) / 1000)); return `Running, updated ${s < 120 ? s + ' seconds' : Math.round(s / 60) + ' minutes'} ago`; };
function statusLine(M) {
  const st = M.status, o = (t, k, on) => h('div', { class: 'status ' + (k || '') }, h('span', { class: 'dot' + (on ? ' on' : '') }), h('span', { text: t }));
  if (S.demo) return o('Sample trades, made up in your browser.', '', true);
  if (!st) return o('This book has not started yet. The server starts it at 8:35 am on weekdays.');
  if (st.blocked) return o('Not buying anything new: ' + st.blocked, 'bad');
  if (st.date !== istToday()) return o(`Not running now. ${M.open.length ? `${many(M.open.length, 'share')} will be sold at the next open.` : 'The server starts at 8:35 am on weekdays.'}`);
  if (st.problem) return o('Nothing is bought this evening: ' + st.problem, 'bad');
  if (st.state === 'running') { const ago = Math.round((istNow() - new Date(st.updated.slice(0, 19))) / 60000); return ago > 15 ? o(`No update for ${span(ago)}. The server may have stopped, so check Logs.`, 'bad') : h('div', { class: 'status' }, h('span', { class: 'dot on' }), h('span', { id: 'ago', text: agoText(st) })); }
  return o(`Session finished. ${M.open.length ? `${many(M.open.length, 'share')} will be sold at the next open.` : 'Nothing is held tonight.'}`);
}

/* ---------- tonight ---------- */
function watchChart(st) {   // the shares on the list and how far each is from the mark that gets it bought
  const list = [...st.watch].sort((a, b) => b.day - a.day), mark = st.min_day_pct, read = h('div', { class: 'cap', style: 'min-height:21px' }), rest = () => { read.textContent = `Shares past the dashed line when the buying starts are bought, at most ${st.max_shares}.`; }; rest();
  const box = plot(w => {
    const wide = w > 640, RH = 27, L = wide ? 132 : 104, R = 62, T = 24, H = T + list.length * RH + 4, lo = Math.min(-1, ...list.map(p => p.day)), hi = Math.max(mark * 1.3, ...list.map(p => p.day)), x = v => L + (v - lo) / (hi - lo) * (w - L - R);
    const g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, role: 'group', 'aria-label': `${many(list.length, 'share')} by today's move` }, sv('line', { x1: x(0), x2: x(0), y1: T - 4, y2: H, stroke: 'var(--soft)', opacity: .6 }), sv('text', { x: x(0), y: 14, 'text-anchor': 'middle' }, '0%'));
    list.forEach((p, i) => {
      const y = T + i * RH, cy = y + RH / 2, hit = p.day >= mark, ww = Math.max(1.5, Math.abs(x(p.day) - x(0))), name = p.sym.length > (wide ? 14 : 11) ? p.sym.slice(0, wide ? 13 : 10) + '…' : p.sym;
      const e = sv('g', { class: 'bar', role: 'img', tabindex: 0, 'aria-label': `${p.sym}, ${P1(p.day)} today, ${word('score', 'score')} ${P2(p.usual)}` }, sv('rect', { x: 0, y, width: w, height: RH, fill: 'transparent' }), sv('text', { x: L - 12, y: cy + 4, 'text-anchor': 'end', style: `font-size:13px;fill:var(--ink);font-weight:${hit ? 600 : 400}` }, name),
        sv('rect', { x: Math.min(x(0), x(p.day)), y: cy - 6, width: ww, height: 12, rx: 3, fill: hit ? 'var(--gain)' : 'var(--act)', opacity: hit ? 1 : .55 }), sv('text', { x: w - 4, y: cy + 4, 'text-anchor': 'end', style: `font-size:13px;fill:var(${hit ? '--gain-ink' : '--ink'})` }, P1(p.day)));
      const say = () => { read.textContent = `${p.sym}: ${P1(p.day)} today at ${px(p.last)}. ${word('score', 'Score')}: ${P2(p.usual)}.`; }; e.addEventListener('pointerenter', say); e.addEventListener('focus', say); g.append(e);
    });
    g.append(sv('line', { x1: x(mark), x2: x(mark), y1: T - 4, y2: H, stroke: 'var(--lamp)', 'stroke-width': 2, 'stroke-dasharray': '5 4' }), sv('text', { x: x(mark), y: 14, 'text-anchor': 'middle', style: 'fill:var(--ink);font-weight:600' }, `+${mark}%`)); g.addEventListener('pointerleave', rest); return g;
  });
  return [h('div', { class: 'plot' }, box), read];
}
function progress(n) { const X = v => clamp(v, 0, 100) * 10; return sv('svg', { viewBox: '0 0 1000 12', height: 12, preserveAspectRatio: 'none', style: 'display:block;width:100%', role: 'img', 'aria-label': `${n} of 100 trades closed` }, sv('rect', { x: 0, y: 4, width: 1000, height: 4, fill: 'var(--line)' }), sv('rect', { x: 0, y: 4, width: X(n), height: 4, fill: 'var(--act)' }), [30, 99.8].map(v => sv('rect', { x: X(v) - 1, y: 0, width: 2, height: 12, fill: 'var(--soft)' }))); }
function vTonight(M) {
  const st = M.status; if (!st) return { stage: [h('div', { class: 'sum mid', text: 'Nothing held' }), h('div', { class: 'cap', text: 'The first session fills this page in. The rules are on the Rules page.' })], body: [] };
  const last = M.all.at(-1), sold = last ? M.all.filter(t => t.exitDate === last.exitDate) : [], net = sum(sold, t => t.net), held = sum(M.open, p => p.qty * p.last), k = st.standing || {}, lv = { testing: ['Paper test', ''], passed: ['Passed the paper test', 'good'], stopped: ['Stopped', 'bad'] }[k.level] || ['', ''], eve = M.eves.find(e => e.date === st.date), done = st.picked === st.date;
  const stage = M.open.length ? [h('div', { class: 'status', text: `Held since ${dayName(M.open[0].entryDate)}, ${clock(mins(M.open[0].entryTime))}` }), h('div', { class: 'sum mid', text: many(M.open.length, 'share') }), h('div', { class: 'cap' }, `worth ${inr(held)}, ${Math.round(held / st.equity * 100)}% of the book. At the last price seen they stand at `, h('b', { class: cls(Math.round(sum(M.open, p => p.net))), text: sinr(sum(M.open, p => p.net)) }), '. They are sold at the next open.')]
    : [h('div', { class: 'status', text: dayName(st.date) }), h('div', { class: 'sum mid', text: 'Nothing held' }), h('div', { class: 'cap', text: done ? eve ? 'Every candidate was left out. The reasons are on the Evenings page.' : 'No share qualified this evening.' : `The next shares are picked${st.buy_at ? ' at ' + clock(mins(st.buy_at)) : ' shortly before the close'}.` })];
  return { stage, body: [h('div', { class: 'two' }, h('div', { class: 'side' }, h('section', null, facts([['Last sold', sold.length ? sinr(net) : '—', cls(Math.round(net)), sold.length ? `${many(sold.length, 'share')}, ${dshort(last.exitDate)}` : 'nothing yet'], ['Cash', inr(st.cash), '', `${Math.round(st.cash / st.equity * 100)}% of the book`], ['Below its peak', `${(st.drawdown_pct || 0).toFixed(1)}%`, '', 'the whole book'], ['Won', k.win_pct == null ? '—' : `${Math.round(k.win_pct)}%`, '', `of ${many(k.trades || 0, 'trade')}`]])),
    h('section', null, h('div', { class: 'sh' }, h('h2', { text: 'The test so far' }), h('span', { class: 'pill ' + lv[1], text: lv[0] })), h('p', { class: 'note', style: 'margin:0 0 10px', text: k.why ? k.why + '.' : '' }), progress(k.trades || 0), h('p', { class: 'small soft', style: 'margin:6px 0 0', text: 'Closed trades out of 100. The first mark is the first check.' }))),
    h('div', null, M.open.length ? h('section', null, head('Held tonight'), h('ul', { class: 'rows' }, [...M.open].map((p, i, l) => tradeRow(p, l)))) : null,
      (st.watch || []).length ? h('section', null, head(running(M) && !done ? 'The list for this evening' : `The list of ${dshort(st.date)}`), h('p', { class: 'small soft', style: 'margin:0 0 4px', text: `${word('watch', many(st.watch.length, 'share') + ' on the list')}, and how each moved that day${done ? ', shortly before the buying' : ''}.` }), ...watchChart(st)) : null,
      h('section', null, head('Last sold'), sold.length ? h('ul', { class: 'rows' }, [...M.all].slice(-10).reverse().map((t, i, l) => tradeRow(t, l))) : h('div', { class: 'empty', text: 'Nothing has been sold yet.' }))))] };
}
const tradeRow = (t, list) => h('li', { class: S.fresh && S.fresh.has(t.key) ? 'fresh' : '' }, h('button', { type: 'button', class: 'row trow', onclick: () => openTrade(t, list) }, h('span', { class: 'grow' }, h('span', { class: 'nm' }, h('span', { text: t.sym })), h('div', { class: 'sub', text: t.open ? `${P1(t.day)} that day when bought` : `${dshort(t.entryDate)} to ${dshort(t.exitDate)}, ${P1(t.day)} that day` })), rbar(t.r), h('span', { class: 'amt ' + cls(Math.round(t.net)), text: sinr(t.net) })));
function openTrade(t, list) {
  const dl = h('dl', { class: 'dl' }), add = (k, v, c) => dl.append(h('dt', { text: k }), h('dd', { class: c || '' }, v)), i = list.indexOf(t), hop = d => openTrade(list[i + d], list);
  add('Bought', `${qty(t.qty)} at ${px(t.entry)}, ${dshort(t.entryDate)} from ${clock(mins(t.entryTime))}`);
  if (t.open) add('Last price', px(t.last)); else { add('Sold', `${px(t.exit)}, ${dshort(t.exitDate)}`); add('How it ended', EXIT[t.exitReason] || t.exitReason); add('Move overnight', P2((t.exit / t.entry - 1) * 100), cls(t.exit - t.entry)); }
  add('Move that day', P1(t.day)); add(word('score', 'Score'), P2(t.usual)); add('Money in it', inr(t.qty * t.entry));
  if (!t.open) add('Before charges', sinr(t.gross), cls(Math.round(t.gross))); add(t.open ? 'Charges so far' : 'Charges', inr(t.costs));
  sheet(t.sym, t.open ? 'Held overnight' : t.side === 'one' ? 'One night' : 'Over a weekend or holiday', h('div', null, h('div', { class: 'big ' + cls(Math.round(t.net)), text: sinr(t.net) }), h('div', { class: 'soft', text: `${P2(t.r)} of the money in it, after charges${t.open ? ' so far' : ''}` }), dl,
    list.length > 1 ? h('div', { class: 'pager' }, h('button', { type: 'button', class: 'btn', disabled: i <= 0, onclick: () => hop(-1) }, icon('left'), 'Previous'), h('button', { type: 'button', class: 'btn', disabled: i >= list.length - 1, onclick: () => hop(1) }, 'Next', icon('right'))) : null));
}

/* ---------- evenings, rules, logs ---------- */
function vEvenings(M) {
  const n = e => e.rows.filter(r => r.status === 'picked').length, got = sum(M.eves, n), idle = Math.max(0, M.days.length - M.eves.length);
  return { stage: [h('div', { class: 'status', text: 'What qualified each evening' }), h('div', { class: 'sum mid', text: many(got, 'share') }), h('div', { class: 'cap', text: M.eves.length ? `picked on ${many(M.eves.length, 'evening')}. ${idle ? `On ${many(idle, 'other evening')} no share qualified.` : ''}` : 'No evening with a candidate yet.' })],
    body: [M.eves.length ? h('section', null, M.eves.slice(0, 60).map((e, i) => { const left = e.rows.length - n(e), net = sum(e.sold, t => t.net); return h('details', { class: 'fold', open: i === 0, 'data-k': e.date }, h('summary', { text: `${dayName(e.date)}: ${n(e)} picked${left ? `, ${left} left out` : ''}${e.sold.length ? `, ${sinr(net)}` : ''}` }), h('ul', { class: 'rows', style: 'margin-bottom:14px' }, e.rows.map(r => { const t = e.sold.find(x => x.sym === r.sym), ok = r.status === 'picked'; return h('li', null, h('div', { class: 'row srow' }, h('span', { class: 'grow' }, h('span', { class: 'nm' + (ok ? '' : ' soft') }, h('span', { text: r.sym })), h('div', { class: 'sub', style: 'white-space:normal', text: `${P1(num(r.day_pct))} that day, ${word('score', 'score').toLowerCase()} ${P2(num(r.score))}${ok ? '' : '. Left out: ' + r.reason}` })), h('span', { class: t ? 'amt ' + cls(Math.round(t.net)) : 'soft', text: t ? sinr(t.net) : ok ? 'held' : '' }))); }))); })) : null] };
}
function vRules(M) { const r = M.doc.rules || {}, k = (M.status || {}).standing || {}; return { stage: [h('div', { class: 'status', text: M.doc.version ? `Version ${M.doc.version}` : 'Rules' }), h('div', { class: 'sum mid', text: 'The rules' }), h('div', { class: 'cap', text: k.why ? `The test so far: ${k.why}.` : '' })], body: [h('section', null, Object.keys(r).length ? h('dl', { class: 'dl read' }, Object.entries(r).flatMap(([a, v]) => [h('dt', { text: a }), h('dd', { text: v })])) : h('div', { class: 'empty', text: 'The rules live in your private repo and show up here once you connect.' }))] }; }
async function vLogs(M, name) {   // this book writes into the random basket's log: show its own lines
  const logs = M.logs.filter(l => /^basket_\d{4}-\d\d-\d\d\.log$/.test(l.name) && (S.demo || M.first && l.name.slice(7, 17) >= M.first)).sort((a, b) => a.name < b.name ? 1 : -1);
  if (name) {
    const l = logs.find(x => x.name === name), text = (name === 'live' ? M.tail : l ? await S.src.text(l.path) : '') || ''; let on = false; const lines = text.split('\n').filter(x => { if (/^\d\d:\d\d:\d\d /.test(x)) on = x.includes(' overnight: '); return x && on; }), pre = h('pre', { class: 'log', tabindex: 0 });
    const draw = () => pre.replaceChildren(...lines.filter(x => x.toLowerCase().includes(S.logq.toLowerCase())).slice(-3000).map(x => h('span', { class: /ERROR|CRITICAL/.test(x) ? 'e' : /WARNING/.test(x) ? 'w' : /BOUGHT|SOLD|picked/.test(x) ? 't' : '', text: x }))); draw();
    return { stage: [h('div', { class: 'status' }, h('a', { href: '#/logs', text: 'All logs' })), h('div', { class: 'sum mid', text: name === 'live' ? 'Today, live' : dayName(name.slice(7, 17)) })], body: [h('section', null, h('input', { type: 'search', class: 'find', placeholder: 'Search the log', 'aria-label': 'Search the log', value: S.logq, oninput: e => { S.logq = e.target.value; draw(); } }), lines.length ? pre : h('div', { class: 'empty', text: 'This book wrote nothing on that day.' }))] };
  }
  const row = (href, t, sub) => h('li', null, h('a', { class: 'row srow', href }, h('span', { class: 'nm', text: t }), h('span', { class: 'soft small', text: sub })));
  return { stage: [h('div', { class: 'status', text: 'Server' }), h('div', { class: 'sum mid', text: 'Logs' }), h('div', { class: 'cap', text: 'What this book did, line by line.' })], body: [h('section', null, M.tail || logs.length ? h('ul', { class: 'rows' }, M.tail && isToday(M) ? row('#/logs/live', 'Today, live', 'last lines') : null, logs.map(l => row('#/logs/' + l.name, dayName(l.name.slice(7, 17)), ''))) : h('div', { class: 'empty', text: 'Logs appear after the first session.' }))] };
}

/* ---------- sample data: made up here, no real rules or numbers ---------- */
function demoFiles() {
  let seed = 41; const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, gs = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2832 * rnd()), r2 = v => Math.round(v * 100) / 100;
  const syms = ['ALPHA', 'BRAVO', 'CHARLIE', 'DELTA', 'ECHO', 'FOXTROT', 'GOLF', 'HOTEL', 'INDIA1', 'JULIET', 'KILO', 'LIMA'], CAP = 1e6, MARK = 3, days = [], end = Date.parse(istToday()); for (let i = 0; days.length < 80; i++) { const d = new Date(end - i * 864e5); if (d.getUTCDay() % 6) days.unshift(d.toISOString().slice(0, 10)); }
  const T = [], P = [], D = []; let cash = CAP, hold = [];
  days.forEach((d, j) => {
    for (const p of hold) { const g = gs() * 1.3 + .3, x = r2(p.e * (1 + g / 100)), gross = (x - p.e) * p.q, costs = p.e * p.q * .0024, net = gross - costs; cash += net; T.push([d, `${p.d}-${p.s}`, 'sample', p.s, p.q, p.d, '15:10:08', p.e, '09:15:00', x, 'open', p.day, p.u, r2(gross), r2(costs), r2(net), r2(net / (p.e * p.q) * 100)]); }
    hold = []; const n = j === days.length - 1 ? 2 : Math.max(0, Math.floor(rnd() * 5) - 1), pool = [...syms].sort(() => rnd() - .5).slice(0, n + (rnd() < .2 ? 1 : 0)), rises = pool.map(() => r2(MARK + rnd() * rnd() * 9)).sort((a, b) => b - a);
    pool.forEach((s, i) => { const e = r2(100 + rnd() * 900), u = r2(.2 + rnd() * .9), ok = i < n; P.push([d, '15:10:08', 'sample', i + 1, s, rises[i], u, e, ok ? 'picked' : 'skipped', ok ? '' : 'sample reason']); if (ok) hold.push({ s, d, e, u, day: rises[i], q: Math.floor(CAP * .2 / e) }); });
    D.push([d, r2(cash), r2(cash), hold.length, 0, '']);
  });
  const open = hold.map(p => { const last = r2(p.e * 1.002), cost = p.e * p.q * .0012, pnl = (last - p.e) * p.q - cost; return { id: p.s, sym: p.s, entry_date: p.d, entry_time: '15:10:08', day_pct: p.day, score: p.u, qty: p.q, entry: p.e, buy_cost: r2(cost), last, pnl: r2(pnl), pct: r2(pnl / (p.e * p.q) * 100) }; }), rs = T.map(t => t[16]), avg = sum(rs) / rs.length, eq = cash + sum(open, p => p.pnl);
  const status = { updated: `${days.at(-1)}T15:24:10`, date: days.at(-1), mode: 'paper', state: 'finished', version: 'sample', capital: CAP, equity: r2(eq), cash: r2(cash - sum(open, p => p.entry * p.qty)), day_pnl: 0, drawdown_pct: 2.1, blocked: '', problem: '', picked: days.at(-1), min_day_pct: MARK, max_shares: 4, watch: syms.map(s => { const p = open.find(o => o.sym === s); return { sym: s, usual: r2(.2 + rnd() * .9), day: p ? p.day_pct : r2(gs() * 1.3), last: r2(100 + rnd() * 900) }; }), open,
    standing: { level: 'testing', why: `${rs.length} trades, ${P2(avg)} on average after charges`, trades: rs.length, avg_pct: avg, win_pct: 100 * rs.filter(x => x > 0).length / rs.length } };
  const csv = (head, rows) => [head, ...rows.map(r => r.join(','))].join('\n'), B = 'journal/overnight/';
  return new MemorySource({ [B + 'status.json']: JSON.stringify(status), [B + 'trades.csv']: csv('date,id,version,sym,qty,entry_date,entry_time,entry_price,exit_time,exit_price,exit_reason,day_pct,score,gross,costs,net,net_pct', T), [B + 'picks.csv']: csv('date,time,version,rank,sym,day_pct,score,price,status,reason', P), [B + 'daily.csv']: csv('date,equity,cash,open,closed_today,note', D), 'docs/overnight_rules.json': JSON.stringify({ version: 'sample', rules: {} }) }, null);
}
async function fetchRaw(src, refs) {   // the book runs inside the random basket's program, so its live files are on that branch
  const main = refs.main || src.ref, live = refs['live-basket'], T = (p, r = main) => src.text(p, r), B = 'journal/overnight/';
  const [a, b] = await Promise.all([T(B + 'status.json'), live ? T(B + 'status.json', live) : null]), upd = t => (json(t) || {}).updated || '', use = !!(live && b && upd(b) >= upd(a)), J = use ? live : main;
  const [trades, picks, daily, doc, logs, tail] = await Promise.all([T(B + 'trades.csv', J), T(B + 'picks.csv', J), T(B + 'daily.csv', J), T('docs/overnight_rules.json'), src.list('logs', main).catch(() => []), use ? T('journal/basket/log_tail.txt', live) : null]);
  return { status: use ? b : a, trades, picks, daily, doc, logs, tail, fromLive: use };
}

/* ---------- what this book hands to the shared pages ---------- */
const APP = { ...INDIA, id: 'overnight', branch: 'live-basket', probe: 'journal/overnight/status.json', demo: demoFiles, noOld: true, unit: '%', quiet: true,
  tabs: [['', 'Overview'], ['tonight', 'Tonight'], ['evenings', 'Evenings'], ['detailed', 'Detailed'], ['sides', 'Nights & weekends'], ['risk', 'Risk'], ['wins', 'Wins vs losses'], ['compare', 'Compare'], ['behaviour', 'Market behavior'], ['calendar', 'Calendar'], ['rules', 'Rules']],
  views: { tonight: vTonight, evenings: vEvenings, rules: vRules, logs: vLogs }, home: {},
  load: async (src, refs) => build(await fetchRaw(src, refs)), status: statusLine, ago: M => agoText(M.status), tag: (M, el) => { el.textContent = 'Paper'; },
  foot: M => `Paper money. ${M.fromLive ? 'Prices come from the live feed, about a minute behind. ' : ''}Times are Indian time.`,
  trades: M => M.shape ??= M.all.map(t => ({ d: t.exitDate, a: null, when: 'sold', dur: nights(t.entryDate, t.exitDate), sym: t.sym, strat: inStep(RISE, t.day) || 'Unknown', side: t.side, gross: t.gross, costs: t.costs, net: t.net, r: t.r, exit: EXIT[t.exitReason] || t.exitReason, raw: t })),
  equity: M => M.days.filter(d => d.equity != null).map(d => ({ d: d.date, end: d.equity })), capital: M => M.capital, overall: M => M.now - M.capital, day: null, held: 'shares held overnight included',
  none: M => M.open.length ? `${many(M.open.length, 'share')} ${M.open.length === 1 ? 'is' : 'are'} held tonight. The first results come at the next open.` : 'The first results come the morning after the first evening with a share that qualifies.',
  dim: { one: 'Move that day', many: 'moves', name: k => k, short: k => k }, sym: { one: 'Share', many: 'Shares' },
  sides: { one: 'Time held', all: 'Any time held', vs: 'One night vs weekends', keys: [['one', 'One night', 'act'], ['long', 'Weekend or holiday', 'pink']], bucket: { get title() { return word('score', 'Score'); }, sub: 'As it was when the share was picked', pin: 'At purchase', noun: 'Group', order: SCORE.map(x => x[1]), of: t => inStep(SCORE, t.raw.usual) } },
  dur: n => many(Math.round(n), 'night'), durs: [[1.5, '1 night'], [3.5, '2 to 3 nights'], [Infinity, 'Over 3 nights']],
  behave: [{ title: 'Weekday it was bought', sub: 'Shares bought on a Friday are held over the weekend', pin: 'Evening', noun: 'Bought on', order: WD.slice(1, 6), of: t => WD[wday(t.raw.entryDate)] }, { title: 'Month it was bought', sub: 'Shares bought in the same month tend to move together', pin: 'By month', noun: 'Bought in', of: t => monthName(t.raw.entryDate) }],
  goals: M => [['Closed trades towards the check', `${M.all.length} / 100`, M.all.length / 100, 'The first check comes at 30']],
  openSub: 'The line and the calendar count these at the last price seen on each day.', openPage: 'tonight',
  openNow: M => M.open.map(p => ({ sym: p.sym, strat: inStep(RISE, p.day) || 'Unknown', side: 'one', entry: p.entry, last: p.last, r: p.r, net: p.net, raw: p })),
  known: M => M.all.concat(M.open), toast: t => t.open ? `Bought ${t.sym}` : `${t.sym} sold, ${sinr(t.net)}` };
