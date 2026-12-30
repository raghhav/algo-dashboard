const S = { src: null, M: null, demo: false, refsKey: '', checked: false, money: 'all', fresh: null, stale: false };
const side = t => t.side > 0 ? 'Long' : 'Short';
/* ---------- the book ---------- */
const NAME = { reddit: 'Reddit', stocktwits: 'Stocktwits', x: 'X' };
const WHY = { stop: 'Hit its stop', trail: 'Trailing stop, profit kept', half: 'Half sold at the target', time: 'Time limit reached', dead: 'Went nowhere, closed', results: 'Closed before company results' };
const LEVEL = { trial: 'On trial', stopped: 'Stopped', passed: 'Passed the test', yardstick: 'Yardstick' };
function build(j) {
  j.names = Object.fromEntries((j.strategies || []).map(s => [s.id, s.name]));
  j.T = (j.trades || []).map(t => ({ ...t, a: T(t.entry_time), b: T(t.exit_time), pnl: t.net })).sort((x, y) => y.b - x.b);
  j.O = (j.open || []).map(t => ({ ...t, open: true, a: T(t.entry_time), b: null }));
  return j;
}
const nameOf = (M, t) => M.names[t.strategy] || t.strategy;
function line0(M) {
  const o = (t, k, on) => h('div', { class: 'status ' + (k || '') }, h('span', { class: 'dot' + (on ? ' on' : '') }), h('span', { text: t }));
  if (S.demo) return o('Sample book, made up in your browser.', '', true);
  const ago = (Date.now() - T(M.updated)) / MIN;
  if (M.note) return o(M.note, 'bad');
  if (M.state === 'running' && M.day === etDay()) return ago > 15 ? o(`No update for ${span(ago * MIN)}. The server may have stopped.`, 'bad') : o('Market open, watching prices every minute', '', true);
  if (M.state === 'scanning') return o('Market closed. Checking who is being talked about.');
  return o(`Not trading now. US sessions start at ${clock(etTime(etDay(), 570))}, Monday to Friday.`);
}
/* stop, entry, target and price now, in units of the planned risk */
function ladder(t) {
  const d = Math.abs(t.entry - t.stop0) || 1, r = p => (p - t.entry) * t.side / d, now = r(t.open ? t.last : t.exit), stop = t.open ? r(t.stop) : -1, goal = r(t.target);
  const lo = Math.min(-1, now, stop) - .08, hi = Math.max(goal, now) + .15, W = 340, x = v => (v - lo) / (hi - lo) * W, win = now >= 0;
  return h('div', { class: 'lad' }, sv('svg', { viewBox: `0 0 ${W} 26`, width: '100%', role: 'img', 'aria-label': `Price at ${fr(now)}, stop at ${fr(stop)}, first target at ${fr(goal)}` },
    sv('line', { x1: x(Math.min(stop, now)), x2: W, y1: 13, y2: 13, stroke: 'var(--line)', 'stroke-width': 6, 'stroke-linecap': 'round' }), sv('line', { x1: x(0), x2: x(now), y1: 13, y2: 13, stroke: win ? 'var(--gain)' : 'var(--loss)', 'stroke-width': 6 }),
    sv('line', { x1: x(stop), x2: x(stop), y1: 4, y2: 22, stroke: stop > 0 ? 'var(--ink)' : 'var(--loss)', 'stroke-width': 3, 'stroke-linecap': 'round' }), sv('line', { x1: x(goal), x2: x(goal), y1: 4, y2: 22, stroke: 'var(--gain)', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: t.half ? .35 : 1 }),
    sv('line', { x1: x(0), x2: x(0), y1: 6, y2: 20, stroke: 'var(--soft)', 'stroke-width': 2 }), sv('circle', { cx: x(now), cy: 13, r: 7, fill: t.open ? 'var(--lamp)' : win ? 'var(--gain)' : 'var(--loss)', stroke: 'var(--panel)', 'stroke-width': 2.5 })),
  h('div', { class: 'ends' }, [[stop, 'Stop ' + px(t.open ? t.stop : t.stop0)], [0, 'Entry ' + px(t.entry)], [goal, (t.half ? 'Half sold at ' : 'Half off at ') + px(t.target)]].sort((a, b) => a[0] - b[0]).map(q => h('span', { text: q[1] }))));
}
/* the range set on the hype day, and where the price is now */
function range(s) {
  const p = s.last ?? s.close, pad = (s.high - s.low) * .35 || 1, lo = Math.min(s.low, p) - pad, hi = Math.max(s.high, p) + pad, W = 340, x = v => (v - lo) / (hi - lo) * W;
  return h('div', { class: 'lad' }, sv('svg', { viewBox: `0 0 ${W} 26`, width: '100%', role: 'img', 'aria-label': `Price ${px(p)}, between ${px(s.low)} and ${px(s.high)}` },
    sv('rect', { x: 0, y: 10, width: x(s.low), height: 6, rx: 3, fill: 'var(--loss-wash)' }), sv('rect', { x: x(s.high), y: 10, width: W - x(s.high), height: 6, rx: 3, fill: 'var(--gain-wash)' }), sv('rect', { x: x(s.low), y: 10, width: x(s.high) - x(s.low), height: 6, fill: 'var(--line)' }),
    [s.low, s.high].map((v, i) => sv('line', { x1: x(v), x2: x(v), y1: 4, y2: 22, stroke: i ? 'var(--gain)' : 'var(--loss)', 'stroke-width': 3, 'stroke-linecap': 'round' }))[0], sv('line', { x1: x(s.high), x2: x(s.high), y1: 4, y2: 22, stroke: 'var(--gain)', 'stroke-width': 3, 'stroke-linecap': 'round' }),
    sv('circle', { cx: x(p), cy: 13, r: 7, fill: 'var(--lamp)', stroke: 'var(--panel)', 'stroke-width': 2.5 })),
  h('div', { class: 'ends' }, h('span', { text: 'Short below ' + px(s.low) }), h('span', { text: 'Now ' + px(p) }), h('span', { text: 'Buy above ' + px(s.high) })));
}

/* ---------- pages ---------- */
const title = (t, more) => h('div', { class: 'sh' }, h('h2', { text: t }), more);
const H1 = t => h('h2', { style: 'margin:8px 0 10px;font-size:26px', text: t });
const tag = t => t.funded ? null : h('small', { text: 'no money' });
function tradeRow(M, t, list) {
  return h('li', null, h('button', { type: 'button', class: 'row trow', onclick: () => openTrade(t, list) }, h('span', { style: 'min-width:0' }, h('span', { class: 'nm' }, t.ticker, h('small', { text: side(t) }), tag(t)),
    h('div', { class: 'sub', text: `${dshort(t.exit_day)}, ${nameOf(M, t)}` })), rbar(t.r), h('span', { class: 'amt ' + (t.funded ? cls(t.net) : 'soft'), text: t.funded ? susd(t.net) : fr(t.r) })));
}
function tradeList(M, all, empty) {
  const box = h('div'), ctl = h('div'), some = all.some(t => t.funded) && all.some(t => !t.funded); let n = 25;
  const draw = () => { const ts = some && S.money !== 'all' ? all.filter(t => (S.money === 'paid') === t.funded) : all;
    if (some) ctl.replaceChildren(seg([['all', 'All'], ['paid', 'Funded'], ['free', 'No money']], S.money, v => { S.money = v; n = 25; draw(); }, 'Money'));
    box.replaceChildren(ts.length ? h('ul', { class: 'rows' }, ts.slice(0, n).map(t => tradeRow(M, t, ts))) : h('div', { class: 'empty', text: empty }), ts.length > n ? h('button', { type: 'button', class: 'btn', style: 'margin-top:14px', text: 'Show more', onclick: () => { n += 25; draw(); } }) : ''); };
  draw(); return h('section', null, title('Closed trades', ctl), box);
}
function openList(M) {
  const list = [...M.O].sort((a, b) => b.funded - a.funded || b.pnl - a.pnl);
  return h('section', null, title('Open now'), list.length ? h('ul', { class: 'rows' }, list.map(t => h('li', null, h('button', { type: 'button', class: 'op', style: 'display:block;width:100%', onclick: () => openTrade(t, list) },
    h('div', { class: 'l1' }, h('span', { class: 'nm' }, t.ticker, h('small', { text: `${side(t)}, day ${t.sessions}` }), tag(t)), h('span', { class: 'amt ' + (t.funded ? cls(t.pnl) : 'soft'), text: t.funded ? susd(t.pnl) : fr(t.r) })), ladder(t))))) : h('div', { class: 'empty', text: 'Nothing open.' }));
}
function watchList(M) {
  return h('section', null, title('Watching for a break'), M.setups.length ? h('ul', { class: 'rows' }, M.setups.map(s => h('li', { class: 'op' }, h('div', { class: 'l1' }, h('span', { class: 'nm' }, s.ticker, h('small', { text: s.ratio ? `${s.ratio.toFixed(1)}× its usual talk` : 'trending' })), h('span', { class: 'soft small', text: s.left === 1 ? 'last session' : `${s.left} sessions left` })), range(s), s.note ? h('div', { class: 'small', style: 'margin-top:4px', text: s.note }) : null)))
    : h('div', { class: 'empty', text: M.scanned ? 'No stock qualifies right now. That is normal: the talk has to be unusual and backed by heavy trading.' : 'Fills in after the first evening check.' }));
}
const happened = M => h('section', null, title('What happened'), (M.events || []).length ? h('ul', { class: 'rows' }, M.events.map(e => h('li', { style: 'padding:10px 0' }, h('div', { class: 'soft small', text: e[0].length > 10 ? when(etTime(e[0].slice(0, 10), +e[0].slice(11, 13) * 60 + +e[0].slice(14, 16))) : dlong(e[0]) }), e[1]))) : h('div', { class: 'empty', text: 'Nothing yet.' }));
function vTrades(M) {
  const res = M.equity - M.capital, paid = M.O.filter(t => t.funded).length, big = h('div', { class: 'sum' }); roll(big, res, susd); big.className = 'sum ' + cls(Math.round(res));
  return { stage: [big, h('div', { class: 'cap', text: `${M.all.n ? `${ofCap(res, M.capital)} since the start, on ${usd(M.capital)} of paper money` : `Paper book of ${usd(M.capital)}, no closed trades yet`}. ${paid} funded trade${paid === 1 ? '' : 's'} open.` })],
    body: [h('div', { class: 'pair' }, openList(M), watchList(M)), tradeList(M, M.T, 'No trades closed yet. Trades here last days, not minutes.'), happened(M)] };
}
function vCrowd(M) {
  const top = Math.max(1, ...M.board.map(b => b.mentions)), src = Object.entries(M.sources || {}), bad = src.filter(([, v]) => v !== 'ok' && v !== 'off');
  return [H1('Who is being talked about'), h('p', { class: 'soft note', style: 'margin:0 0 6px', text: M.scanned ? `Checked after the US close on ${dayName(M.scanned)}. Bars show mentions in 24 hours. Highlighted names were talked about far more than usual for them.` : 'The first check runs after the next US close.' }),
    src.length ? h('p', { class: 'small', style: 'margin:0 0 14px' }, 'Sources: ', src.map(([k, v]) => `${NAME[k] || k} ${v === 'ok' ? 'working' : v === 'off' ? 'not set up' : 'failed: ' + v}`).join(', ')) : null, bad.length ? h('p', { class: 'down small', text: 'A source failed at the last check, so some names may be missing.' }) : null,
    M.board.length ? h('ul', { class: 'rows' }, M.board.map(b => h('li', { class: 'crow' + (b.hot ? ' hot' : '') }, h('div', { class: 'l1' }, h('span', { class: 'nm' }, b.ticker, h('small', { text: b.name })), h('span', { class: 'nm', text: b.mentions ? b.mentions.toLocaleString('en-US') : '—' })), h('div', { class: 'cbar' }, h('i', { style: `width:${Math.max(1, b.mentions / top * 100)}%` })),
      h('div', { class: 'sub' }, [b.ratio ? `${b.ratio.toFixed(1)}× usual` : null, b.sources.map(s => NAME[s] || s).join(' and '), b.verdict].filter(Boolean).join(', '))))) : h('div', { class: 'empty', text: 'No names yet.' })];
}
function vRules(M) {
  const R = M.pass || {};
  return [H1('How it trades'), h('ul', { class: 'rows' }, M.strategies.map(s => { const a = s.all, ts = M.T.filter(t => t.strategy === s.id).reverse(); let c = 0; const pts = ts.map((t, i) => ({ x: 'Trade ' + (i + 1), y: c += t.r, say: `after trade ${i + 1}, ${t.ticker}` }));
    return h('li', { style: 'padding:16px 0 18px' }, h('div', { class: 'l1b' }, h('span', { class: 'nm', text: s.name }), h('span', { class: 'tag', text: LEVEL[s.level] || s.level })), h('p', { class: 'note', style: 'margin:8px 0 6px', text: s.about }), h('p', { class: 'note soft small', style: 'margin:0 0 10px', text: 'Goes wrong when: ' + s.fails.charAt(0).toLowerCase() + s.fails.slice(1) }),
      a.n ? h('dl', { class: 'facts' }, [['Trades', String(a.n)], ['Won', Math.round(a.wins / a.n * 100) + '%'], ['Average', fr(a.avg_r), cls(a.avg_r)], ['Total', fr(a.total_r), cls(a.total_r)]].map(([k, v, x]) => h('div', null, h('dt', { text: k }), h('dd', { class: x || '', text: v })))) : h('div', { class: 'soft small', text: 'No closed trades yet.' }),
      pts.length > 2 ? h('div', { style: 'margin-top:12px' }, lineView(pts, fr, 0, `Running total of ${s.name}`, '0R')) : null); })),
    h('p', { class: 'soft small note', text: `Averages count every signal, with or without money. 1R is the amount risked on a trade. Until there are ${R.trades || 100} trades, results are mostly luck.` }),
    h('section', null, title('The rules'), h('dl', { class: 'dl rules' }, (M.rules || []).flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })])))];
}
function openTrade(t, list) {
  const dl = h('dl', { class: 'dl' }), add = (k, v) => dl.append(h('dt', { text: k }), h('dd', null, v)), i = list.indexOf(t), v = t.open ? t.pnl : t.net;
  if (!t.funded) add('No money because', t.skip); add('Strategy', nameOf(S.M, t)); add('Why', t.note); add(t.side > 0 ? 'Bought' : 'Sold short', `${qty(t.open ? t.qty0 : t.qty)} at ${px(t.entry)}, ${when(t.a)}`);
  for (const s of t.sold || []) add(WHY[s[3]] || s[3], `${qty(s[1])} at ${px(s[2])}, ${when(T(s[0]))}`);
  if (t.open) { add('Price now', px(t.last)); add('Stop now', px(t.stop)); } add('Planned risk', usd(t.risk)); add('Sessions held', String(t.sessions)); if (!t.open) { add('Before costs', susd(t.gross)); add('Costs', usd(t.costs)); }
  sheet(t.ticker, `${t.name}, ${side(t).toLowerCase()}`, h('div', null, h('div', { class: 'big ' + cls(v), text: susd(v) }), h('div', { class: 'soft', text: `${fr(t.r)}, ${v > 0 ? 'made' : 'lost'} ${Math.abs(t.r).toFixed(2)} times the planned risk${t.funded ? '' : ', without real or paper money on it'}` }), h('div', { style: 'margin-top:18px' }, ladder(t)), dl,
    list.length > 1 ? h('div', { class: 'pager' }, h('button', { type: 'button', class: 'btn', disabled: i <= 0, onclick: () => openTrade(list[i - 1], list) }, icon('left'), 'Previous'), h('button', { type: 'button', class: 'btn', disabled: i >= list.length - 1, onclick: () => openTrade(list[i + 1], list) }, 'Next', icon('right'))) : null));
}

/* ---------- sample book: invented companies ---------- */
function demoData() {
  const iso = d => new Date(Date.now() - d * 864e5).toISOString(), day = d => { let t = Date.now() - d * 864e5; while (new Date(t).getUTCDay() % 6 === 0) t -= 864e5; return new Date(t).toISOString().slice(0, 10); }, names = ['QORA', 'ZELT', 'MIVO', 'TARN', 'PLYX', 'BRUX', 'VANO', 'KESK'], ids = ['B01_a', 'B02_b', 'B00_c'], trades = []; let s = 9; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 34; k++) { const id = ids[k % 5 === 4 ? 1 : k % 2 ? 2 : 0], sd = id === ids[1] ? -1 : 1, e = 20 + rnd() * 180, d = e * .06, u = rnd(), r = u < .55 ? -1.02 : 1 + rnd() * 2.6, half = r > 0, q = Math.floor(500 / d), x = e + sd * d * r, a = 60 - k * 1.6, f = id !== ids[2] && rnd() > .15;
    trades.push({ id: k, strategy: id, ticker: names[Math.floor(rnd() * 8)], name: 'Sample Company', side: sd, funded: f, skip: f ? '' : id === ids[2] ? 'Yardstick, never funded' : 'Enough trades open', qty: q, entry: e, entry_time: iso(a + 4), stop0: e - sd * d, target: e + sd * 2 * d, risk: q * d, gross: q * d * r, costs: 6, net: q * d * r - 6, r, exit: x, exit_time: iso(a), exit_day: day(a), sessions: 4, half, why: half ? 'trail' : 'stop', note: 'Sample signal, not real', sold: [[iso(a), q, x, half ? 'trail' : 'stop']] }); }
  const st = ts => { const w = ts.filter(t => t.r > 0); return { n: ts.length, wins: w.length, avg_r: ts.length ? sum(ts, t => t.r) / ts.length : null, total_r: sum(ts, t => t.r), net: sum(ts, t => t.net) }; }, paid = trades.filter(t => t.funded); let eq = 1e5; const curve = paid.map(t => [t.exit_day, eq += t.net]);
  const op = (tk, id, sd, e, d, now, half, f, n) => ({ id: tk, strategy: id, ticker: tk, name: 'Sample Company', side: sd, funded: f, skip: f ? '' : 'Yardstick, never funded', qty: 40, qty0: half ? 80 : 40, entry: e, entry_time: iso(n), stop: half ? e + sd * d * .4 : e - sd * d, stop0: e - sd * d, target: e + sd * 2 * d, half, last: now, risk: 480, sessions: n, note: 'Sample signal, not real', sold: half ? [[iso(1), 40, e + sd * 2 * d, 'half']] : [], pnl: (now - e) * sd * 40 + (half ? 80 * d : 0), r: ((now - e) * sd * 40 + (half ? 80 * d : 0)) / 480 });
  return { updated: iso(0), day: day(0), state: 'running', account: 'paper', capital: 1e5, equity: eq + 310, open: [op('QORA', ids[0], 1, 84.2, 6, 98.9, true, true, 5), op('TARN', ids[1], -1, 41.5, 3, 40.1, false, true, 2), op('MIVO', ids[2], 1, 120, 9, 117.3, false, false, 3)], trades, curve,
    setups: [{ ticker: 'ZELT', high: 66.4, low: 60.1, close: 64.8, last: 65.6, ratio: 4.2, left: 4 }, { ticker: 'PLYX', high: 23.9, low: 21.2, close: 21.9, last: 21.4, ratio: 2.7, left: 1, note: 'Results are due, waiting' }],
    board: [['VANO', 812, 1.1, 0, 'normal amount of talk'], ['ZELT', 402, 4.2, 1, 'watching for the break'], ['KESK', 260, .9, 0, 'normal amount of talk'], ['BRUX', 144, 3.3, 1, 'talk without volume'], ['PLYX', 96, 2.7, 1, 'watching for the break']].map(b => ({ ticker: b[0], name: 'Sample Company', mentions: b[1], ratio: b[2], hot: !!b[3], verdict: b[4], sources: b[3] ? ['reddit', 'stocktwits'] : ['reddit'] })), sources: { reddit: 'ok', stocktwits: 'ok', x: 'off' }, scanned: day(1),
    strategies: ids.map((id, i) => ({ id, name: ['Sample long', 'Sample short', 'Sample yardstick'][i], side: i === 1 ? -1 : 1, about: 'A made-up strategy, to show where the plain-language description goes.', fails: 'Never, because it is not real.', level: i === 2 ? 'yardstick' : 'trial', all: st(trades.filter(t => t.strategy === id)) })), rules: [['Stop loss', 'The real rules come from your private repo.']], all: st(paid), pass: { trades: 100 }, events: [[iso(0).slice(0, 19), 'Sample event, not real']] };
}

/* ---------- what this book hands to the shared pages ---------- */
const APP = { ...US, id: 'buzz', probe: 'swing.json', demo: () => new MemorySource({ 'swing.json': JSON.stringify(demoData()) }),
  tabs: [['', 'Overview'], ['open', 'Open trades'], ['crowd', 'Crowd'], ['detailed', 'Detailed'], ['rules', 'Strategies'], ['sides', 'Long & short'], ['risk', 'Risk'], ['wins', 'Wins vs losses'], ['compare', 'Compare'], ['behaviour', 'Market behavior'], ['calendar', 'Calendar']],
  views: { open: vTrades, crowd: vCrowd, rules: vRules, strategies: vRules }, home: { strategies: 'rules' },
  load: async (src, refs) => { const j = json(refs.live || S.demo ? await src.text('swing.json', refs.live) : null); return j && build(j); },
  nodata: 'The book starts by itself with the next US session after the server picks up the code. On the first evening it only learns who is being talked about, so the first trade can come a session later.',
  status: line0, tag: (M, el) => { el.textContent = 'Paper'; }, foot: M => `Last update from the server ${when(T(M.updated))} Indian time. Entry times in the tables are Indian time; the time-of-day page uses New York time.`,
  extra: { label: 'Money', keys: [['paid', 'With money on it'], ['free', 'Followed without money'], ['all', 'With and without money']] },
  trades(M) { const k = F.extra || 'paid', c = M.shape ??= {}; return c[k] ??= [...M.T].reverse().filter(t => k === 'all' || (k === 'paid') === !!t.funded).map(t => ({ d: t.exit_day, a: t.a ? nyMins(etDate(t.a), t.a) : null, when: t.a ? `in ${dshort(etDate(t.a))}` : '', dur: t.sessions, sym: t.ticker, strat: t.strategy, side: t.side > 0 ? 'LONG' : 'SHORT', gross: t.gross, costs: t.costs, net: t.net, r: t.r || 0, exit: WHY[t.why] || t.why || 'Closed', free: !t.funded, raw: t })); },
  equity: M => { if ((F.extra || 'paid') !== 'paid') return null; const by = new Map((M.curve || []).map(q => [q[0], q[1]])); return [...by].map(([d, end]) => ({ d, end })).sort((a, b) => a.d < b.d ? -1 : 1); }, capital: M => M.capital, overall: M => M.equity == null ? null : M.equity - M.capital, day: null,
  none: M => { const n = M.T.filter(t => !t.funded).length; return `Trades here last days, not minutes. The numbers fill in once the first one with money on it closes.${n ? ` ${many(n, 'signal')} without money ${n === 1 ? 'is' : 'are'} under “Followed without money”, in the first filter at the top.` : ''}`; },
  dim: { one: 'Strategy', many: 'strategies', name: (id, M) => M.names[id] || id, short: (id, M) => (M.names[id] || id).slice(0, 14) }, sym: { one: 'Stock', many: 'Stocks' },
  sides: { one: 'Side', all: 'Long and short', vs: 'Long vs short', keys: [['LONG', 'Long', 'act'], ['SHORT', 'Short', 'pink']], bucket: { title: 'First target reached or not', sub: 'Half is sold at the first target and the rest is left to run', pin: 'By trade', noun: 'First target', order: ['Not reached', 'Half sold there'], of: t => t.raw.half ? 'Half sold there' : 'Not reached' } },
  dur: n => many(Math.round(n), 'session'), durs: [[2, '1 session'], [4, '2 to 3 sessions'], [6, '4 to 5 sessions'], [11, '6 to 10 sessions'], [Infinity, 'Over 10 sessions']],
  goals(M) { const need = (M.pass || {}).trades || 100, s = (M.strategies || []).filter(x => x.level !== 'yardstick').sort((a, b) => b.all.n - a.all.n)[0]; return s && s.all.n ? [['Closest to the pass check', `${s.all.n} / ${need}`, s.all.n / need, s.name]] : []; },
  openPage: 'open', openSub: 'Only trades with money on them count in the figures.', openNow: M => [...M.O].sort((a, b) => b.funded - a.funded || b.pnl - a.pnl).map(t => ({ sym: t.ticker, strat: t.strategy, side: t.side > 0 ? 'LONG' : 'SHORT', entry: t.entry, last: t.last, r: t.r, net: t.funded ? t.pnl : 0, free: !t.funded, raw: t })),
  known: M => M.T.concat(M.O).map(t => Object.assign(t, { key: `${t.id} ${t.open ? 'open' : 'shut'}` })), toast: t => t.open ? `Opened ${side(t).toLowerCase()} ${t.ticker}` : `${t.ticker} closed, ${susd(t.net)}` };
