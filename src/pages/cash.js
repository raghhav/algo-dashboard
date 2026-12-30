function yaml(t) {
  if (!t) return {};
  if (window.jsyaml) { try { return window.jsyaml.load(t) || {}; } catch { /* fall through */ } }
  const out = { setups: {} }, cap = t.match(/^capital:\s*([\d.]+)/m), mode = t.match(/^mode:\s*(\w+)/m);
  if (cap) out.capital = +cap[1];
  if (mode) out.mode = mode[1];
  for (const m of t.matchAll(/^\s{2}([a-z0-9_]+):\s*\{([^}]*)\}/gm)) {
    const en = m[2].match(/enabled:\s*(true|false)/), ver = m[2].match(/version:\s*"?([\w.]+)"?/);
    out.setups[m[1]] = { enabled: en ? en[1] === 'true' : true, version: ver ? ver[1] : '1.0' };
  }
  return out;
}
const WORDS = { nonews: 'no-news', preopen: 'pre-open', vwap: 'VWAP', fno: 'F&O', nifty: 'Nifty', ipo: 'IPO' };
const DOC = { names: {}, data: null };
function setupName(id) {
  const m = id.match(/^s(\d+)_(.*)$/);
  if (DOC.names[id]) return { code: m ? 'S' + m[1] : '', name: DOC.names[id] };
  const words = (m ? m[2] : id).split('_').map(w => WORDS[w] || w);
  const s = words.join(' ');
  return { code: m ? 'S' + m[1] : '', name: s.charAt(0).toUpperCase() + s.slice(1) };
}
const EXIT = { stop: 'Stop hit', target: 'Target hit', time: 'Time exit', square_off: 'Square-off', daily_loss_limit: 'Daily loss limit',
  spread_stop: 'Spread stop', spread_target: 'Spread target', pair_leg_closed: 'Other leg closed', manual_stop: 'Stopped by hand',
  stop_rejected: 'Stop order rejected', stop_at_entry: 'Price already past stop' };
const exitName = r => EXIT[r] || (r ? r.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()) : '—');
/* ---------- sample data (clearly marked; generic names, no real rules) ---------- */
const TRADE_FIELDS = ['date', 'mode', 'setup', 'version', 'symbol', 'side', 'pair_id', 'signal_time', 'intended_price', 'entry_time', 'entry_price', 'qty', 'stop', 'target', 'exit_time', 'exit_price', 'exit_reason', 'gross_pnl', 'costs', 'net_pnl', 'risk_amount', 'r_gross', 'r_net', 'slippage_entry', 'vix_at_entry', 'reason'];
function toCSV(fields, rows) {
  const q = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return [fields.join(','), ...rows.map(r => fields.map(f => q(r[f])).join(','))].join('\n') + '\n';
}
function demoFiles() {
  let seed = 20261218;
  const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const R = (a, b) => a + (b - a) * rnd(), pick = a => a[Math.floor(rnd() * a.length)];
  const tick = p => Math.round(p * 20) / 20, r4 = v => Math.round(v * 1e4) / 1e4;
  const syms = [['RELIANCE', 1290], ['HDFCBANK', 1760], ['ICICIBANK', 1340], ['INFY', 1620], ['TCS', 3480], ['SBIN', 860], ['AXISBANK', 1190], ['LT', 3720], ['ITC', 405], ['BHARTIARTL', 2050], ['MARUTI', 12800], ['TATASTEEL', 158], ['SUNPHARMA', 1780], ['HCLTECH', 1690], ['KOTAKBANK', 2140], ['TITAN', 3610], ['WIPRO', 262], ['ADANIPORTS', 1430], ['NTPC', 332], ['BAJFINANCE', 940]];
  const setups = Array.from({ length: 8 }, (_, i) => `s${String(i + 1).padStart(2, '0')}_sample_setup_${'ABCDEFGH'[i]}`);
  const tilt = [0.06, -0.14, -0.5, 0.1, -0.25, 0, -0.4, 0.05];
  const days = [], end = Date.parse(istToday());   // the last 60 weekdays, up to today
  for (let i = 0; days.length < 60; i++) { const d = new Date(end - i * 864e5); if (d.getUTCDay() % 6) days.unshift(d.toISOString().slice(0, 10)); }
  const today = days.at(-1), setupPick = () => { const u = rnd(); return u < .36 ? 0 : u < .56 ? 1 : u < .7 ? 2 : u < .82 ? 3 : u < .91 ? 4 : u < .97 ? 5 : 6; };
  const fmtT = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}:00`;
  const costs = (entry, exit, q) => { const tb = entry * q, ts = exit * q, br = Math.min(20, tb * .001) + Math.min(20, ts * .001), ex = (tb + ts) * .0000297; return br + ex + ts * .00025 + tb * .00003 + (br + ex) * .18 + (tb + ts) * 1e-6; };
  const trades = [], shadow = [], signals = []; let id = 1;
  function mk(day, si, sym, side, base, outcomeTilt, extra = {}) {
    const s = side === 'LONG' ? 1 : -1, intended = tick(base * (1 + R(-.03, .03))), entry = tick(intended + s * R(0, .1));
    const dist = entry * R(.35, 1.1) / 100, stop = tick(entry - s * dist), target = tick(entry + s * 2 * dist), q = Math.max(1, Math.floor(2500 / dist));
    const u = rnd() + outcomeTilt * .3; let r, why;
    if (u > .71) { r = 2; why = 'target'; } else if (u < .52) { r = -1.04; why = 'stop'; } else { r = R(-.8, 1.5); why = 'time'; }
    const now = day === today, em = R(9 * 60 + 20, now ? 11 * 60 + 40 : 14 * 60 + 20); let xm = Math.min(em + R(10, now ? 80 : 230), why === 'time' ? 15 * 60 : 14 * 60 + 50); if (why === 'time' && xm >= 15 * 60) why = 'square_off';
    const exit = tick(entry + s * r * dist), gross = s * (exit - entry) * q, c = costs(entry, exit, q), net = gross - c;
    return { date: day, mode: 'paper', setup: setups[si], version: '1.0', symbol: sym, side, pair_id: '', signal_time: fmtT(em), intended_price: intended,
      entry_time: fmtT(em), entry_price: entry, qty: q, stop, target, exit_time: fmtT(xm), exit_price: exit, exit_reason: why, gross_pnl: r4(gross),
      costs: r4(c), net_pnl: r4(net), risk_amount: 2500, r_gross: r4(gross / 2500), r_net: r4(net / 2500), slippage_entry: r4(s * (entry - intended)),
      vix_at_entry: r4(R(12, 16)), reason: 'sample trade - not real', ...extra };
  }
  for (const day of days) {
    const n = day === today ? 6 : Math.floor(R(1, 7));
    for (let k = 0; k < n; k++) {
      const si = setupPick(), [sym, base] = pick(syms), side = rnd() < .5 ? 'LONG' : 'SHORT';
      const t = mk(day, si, sym, side, base, tilt[si]);
      trades.push(t);
      signals.push({ date: day, time: t.signal_time, mode: 'paper', setup: t.setup, version: '1.0', symbol: sym, side, ref_price: t.intended_price, stop: t.stop, target: t.target, status: 'taken', detail: `qty ${t.qty}`, reason: t.reason });
    }
    if (rnd() < .35) {
      const [a, pa] = pick(syms), [b, pb] = pick(syms.filter(x => x[0] !== a)), pid = `PR1000${id++}`;
      const l = mk(day, 7, a, 'LONG', pa, tilt[7], { pair_id: pid, target: '', reason: 'sample pair - not real' });
      const s2 = mk(day, 7, b, 'SHORT', pb, tilt[7], { pair_id: pid, target: '', reason: 'sample pair - not real', entry_time: l.entry_time, exit_time: l.exit_time, exit_reason: l.exit_reason });
      for (const x of [l, s2]) { x.r_net = r4(x.r_net / 2); x.net_pnl = r4(x.net_pnl / 2); }
      const comb = l.r_net + s2.r_net, why = comb >= 1.2 ? 'spread_target' : comb <= -0.8 ? 'spread_stop' : 'time';
      l.exit_reason = s2.exit_reason = why;
      trades.push(l, s2);
    }
    for (let k = day === today ? 3 : Math.floor(R(0, 2.6)); k > 0; k--) {
      const si = Math.floor(rnd() * 7), [sym, base] = pick(syms), side = rnd() < .5 ? 'LONG' : 'SHORT';
      const t = mk(day, si, sym, side, base, tilt[si], { skip_reason: pick(['max open positions reached', 'costs 0.19R exceed the limit', 'sector limit reached']) });
      shadow.push(t);
      signals.push({ date: day, time: t.signal_time, mode: 'paper', setup: t.setup, version: '1.0', symbol: sym, side, ref_price: t.intended_price, stop: t.stop, target: t.target, status: 'skipped', detail: t.skip_reason, reason: t.reason });
    }
  }
  const files = {
    'config/settings.yaml': `mode: paper\ncapital: 500000\nsetups:\n${setups.map(s => `  ${s}: {enabled: true, version: "1.0"}`).join('\n')}\n`,
    'journal/trades.csv': toCSV(TRADE_FIELDS, trades),
    'journal/shadow_trades.csv': toCSV([...TRADE_FIELDS, 'skip_reason'], shadow),
    'journal/signals.csv': toCSV(['date', 'time', 'mode', 'setup', 'version', 'symbol', 'side', 'ref_price', 'stop', 'target', 'status', 'detail', 'reason'], signals),
    'journal/kill_state.json': '{"killed": {}, "eligible_live": {}}',
    'journal/latest_review.md': '# Sample review\n\nThis is sample data. Your real review appears here after each session.\n',
  };
  const upd = `${today}T13:05:00`, doneToday = sum(trades.filter(t => t.date === today), t => t.net_pnl);
  const bell = () => (rnd() + rnd() + rnd() + rnd() - 2) * 2.4 + .15;
  const groups = { sample_banks: syms.slice(1, 3).concat(syms.slice(5, 7), [syms[14]]), sample_tech: [syms[3], syms[4], syms[13], syms[16]], sample_energy: [syms[0], syms[18], syms[17]] };
  const market = syms.concat(Array.from({ length: 150 }, (_, i) => [`SAMPLE${i + 1}`, Math.round(R(80, 4000))])).map(([symbol, pc]) => {
    const c = bell(), l = tick(pc * (1 + c / 100)), op = tick(pc * (1 + c * R(-.2, .6) / 100)), high = tick(Math.max(l, op) * (1 + R(0, .008))), low = tick(Math.min(l, op) * (1 - R(0, .008)));
    return { symbol, index: false, ltp: l, prev_close: pc, open: op, high, low, change_pct: +((l / pc - 1) * 100).toFixed(2), vwap: tick((high + low + l) / 3), volume: Math.floor(R(2e5, 9e6)), last_bar: '13:04' };
  });
  const idx = (symbol, l, pc) => ({ symbol: 'IDX:' + symbol, index: true, ltp: l, prev_close: pc, open: pc, high: Math.max(l, pc) * 1.002, low: Math.min(l, pc) * .998, change_pct: +((l / pc - 1) * 100).toFixed(2), vwap: null, volume: 0, last_bar: '13:04' });
  market.push(idx('NIFTY', 24530.5, 24420.1), idx('VIX', 13.2, 13.6), ...Object.keys(groups).map(g => idx(g, tick(10000 * (1 + bell() / 200)), 10000)));
  files['config/sectors.yaml'] = 'groups:\n' + Object.entries(groups).map(([g, m]) => `  ${g}:\n    members: [${m.map(x => x[0]).join(', ')}]\n`).join('');
  files['journal/status.json'] = JSON.stringify({ market, updated: upd, date: today, mode: 'paper', state: 'running', note: '', ticks: 182340, day_realized: doneToday, day_unrealized: 958, halted: '',
    open_positions: [
      { setup: setups[0], symbol: 'INFY', side: 'LONG', state: 'open', qty: 310, entry_price: 1618.4, entry_time: '12:18:10', stop: 1610.35, target: 1634.5, ltp: 1622.1, unrealized: 1147, risk_amount: 2500, r_open: .46 },
      { setup: setups[3], symbol: 'TATASTEEL', side: 'SHORT', state: 'open', qty: 1890, entry_price: 157.9, entry_time: '12:41:31', stop: 159.2, target: 155.3, ltp: 158.0, unrealized: -189, risk_amount: 2500, r_open: -.08 }] });
  files['journal/pnl_curve.json'] = JSON.stringify(Object.fromEntries(days.map(d => [d, demoLine(trades.filter(t => t.date === d).map(t => ({ a: mins(t.entry_time), b: mins(t.exit_time), net: t.net_pnl })).concat(d === today ? [{ a: 738, b: null, net: 1147 }, { a: 761, b: null, net: -189 }] : []), OPEN, d === today ? 785 : FLAT, 1)])));
  for (const d of days.slice(-12)) {
    const lines = [`08:35:02 INFO    algo: Events ${d}: news=4 results_today=2 results_soon=6 ban=3 blocks=1 rebalance=0 skip=0`, '08:58:00 INFO    algo.broker.angel: Feed connected'];
    for (const t of trades.filter(x => x.date === d)) {
      lines.push(`${t.entry_time} INFO    algo.engine: ENTRY ${t.setup} ${t.side} ${t.symbol} x${t.qty} ref ${t.intended_price} stop ${t.stop} target ${t.target} | ${t.reason}`);
      lines.push(`${t.exit_time} INFO    algo.engine: CLOSED ${t.setup} ${t.side} ${t.symbol} @ ${t.exit_price} (${t.exit_reason}) net ${Math.round(t.net_pnl)} = ${(+t.r_net).toFixed(2)}R`);
    }
    lines.push('12:00:00 INFO    algo: Status: 98120 ticks received, 0 open positions', '14:10:05 WARNING algo.data.nse: NSE announcements slow - using BSE', '15:00:00 WARNING algo.engine: FLATTEN ALL: square_off', `15:35:00 INFO    algo: Day summary ${d}: sample data`);
    files[`logs/engine_${d}.log`] = lines.filter(x => d !== today || x < '13:05').sort().join('\n') + '\n';
  }
  files['logs/cron.log'] = days.slice(-5).map(d => `=== ${d} 08:35:01 start\n=== ${d} 15:36:12 done`).join('\n') + '\n';
  return new MemorySource(files, { date: new Date().toISOString(), message: 'sample data' });
}

/* ---------- model ---------- */
function mkTrade(r) {
  const t = { date: r.date, mode: r.mode || 'paper', setup: r.setup, version: r.version || '', symbol: r.symbol, side: r.side, pair: r.pair_id || '',
    signalTime: r.signal_time, intended: num(r.intended_price), entryTime: r.entry_time, entry: num(r.entry_price), qty: num(r.qty),
    stop: num(r.stop), target: num(r.target), exitTime: r.exit_time, exit: num(r.exit_price), exitReason: r.exit_reason,
    gross: num(r.gross_pnl) || 0, costs: num(r.costs) || 0, net: num(r.net_pnl) || 0, risk: num(r.risk_amount), r: num(r.r_net) || 0,
    slip: num(r.slippage_entry), vix: num(r.vix_at_entry), reason: r.reason || '', skip: r.skip_reason || '', why: skipGroup(r.skip_reason), would: 'skip_reason' in r, legs: null };
  finish(t);
  return t;
}
function finish(t) {
  if (t.legs) { t.rr = null; t.stopPct = null; }
  else {
    const risk = t.entry != null && t.stop != null ? Math.abs(t.entry - t.stop) : null;
    t.rr = risk && t.target != null ? Math.abs(t.target - t.entry) / risk : null;
    t.stopPct = risk && t.entry ? risk / t.entry * 100 : null;
  }
  t.a = mins(t.entryTime); t.b = mins(t.exitTime);
  t.hold = t.a != null && t.b != null ? t.b - t.a : null;
  t.key = `${t.date} ${t.exitTime || ''} ${t.entryTime || ''} ${t.setup} ${t.symbol}`;
}
function mergePairs(rows) {
  const out = [], pairs = new Map();
  for (const t of rows) {
    if (!t.pair) { out.push(t); continue; }
    const k = `${t.date}|${t.pair}`;
    if (!pairs.has(k)) pairs.set(k, []);
    pairs.get(k).push(t);
  }
  for (const legs of pairs.values()) {
    const f = legs[0], m = { ...f, legs, side: 'PAIR', symbol: legs.map(l => l.symbol).join(' / '),
      net: sum(legs, l => l.net), gross: sum(legs, l => l.gross), costs: sum(legs, l => l.costs), r: sum(legs, l => l.r),
      entryTime: legs.map(l => l.entryTime).sort()[0], exitTime: legs.map(l => l.exitTime).sort().at(-1),
      exitReason: legs[legs.length - 1].exitReason, entry: null, stop: null, target: null, exit: null, qty: null };
    finish(m);
    out.push(m);
  }
  return out.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
}
function stats(ts) {
  const n = ts.length, wins = ts.filter(t => t.r > 0), losses = ts.filter(t => t.r <= 0);
  const sw = sum(wins, t => t.r), sl = sum(losses, t => t.r), rs = ts.map(t => t.r).sort((a, b) => a - b);
  const ex5 = n > 5 ? rs.slice(0, -5) : [];
  return { n, wins: wins.length, losses: losses.length, win: n ? wins.length / n : 0, avg: n ? sum(ts, t => t.r) / n : 0, total: sum(ts, t => t.r),
    pf: sl < 0 ? sw / -sl : wins.length ? Infinity : 0, net: sum(ts, t => t.net), costs: sum(ts, t => t.costs), gross: sum(ts, t => t.gross),
    avgWin: wins.length ? sw / wins.length : null, avgLoss: losses.length ? sl / losses.length : null,
    best: n ? Math.max(...ts.map(t => t.r)) : null, worst: n ? Math.min(...ts.map(t => t.r)) : null,
    avgEx5: ex5.length ? sum(ex5) / ex5.length : null,
    avgRR: (a => a.length ? sum(a) / a.length : null)(ts.map(t => t.rr).filter(x => x != null)),
    avgHold: (a => a.length ? sum(a) / a.length : null)(ts.map(t => t.hold).filter(x => x != null)) };
}
const GATE = { first: 30, live: 100, kill: -0.2, pass: 0.15, pf: 1.3 };   // same checkpoints as tools/report.py
function verdict(s) {
  if (s.n < GATE.first) return { text: `${GATE.first - s.n} more trades to the first check`, kind: '' };
  if (s.n < GATE.live) return s.avg < GATE.kill ? { text: 'Below −0.2R at the first check, so it will be switched off', kind: 'bad' }
    : { text: `Passed the first check, ${GATE.live - s.n} more trades to the go-live check`, kind: '' };
  return s.avg >= GATE.pass && s.pf >= GATE.pf && (s.avgEx5 || 0) > 0 ? { text: 'Passed the go-live check, eligible for live at 25% size', kind: 'good' }
    : { text: 'Failed the go-live check, so keep it on paper or drop it', kind: 'bad' };
}
function skipGroup(r) {   // "costs 0.26R exceed ..." and "costs 0.31R exceed ..." are the same reason
  if (!r) return 'No reason recorded';
  if (/^costs? /.test(r)) return 'Charges too high for the stop';
  if (/max(imum)? (open )?positions/.test(r)) return 'All position slots taken';
  if (/sector/.test(r)) return 'Too many in one sector';
  if (/margin/.test(r)) return 'Not enough margin';
  if (/exposure/.test(r)) return 'Total exposure limit';
  return r.replace(/\s*\(.*\)$/, '').replace(/[\d.]+/g, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim().replace(/^./, c => c.toUpperCase());
}
function build(raw, wantMode) {
  const settings = yaml(raw.settings), tuning = yaml(raw.tuning), kill = json(raw.kill) || {};
  DOC.data = json(raw.doc);
  DOC.names = Object.fromEntries(((DOC.data || {}).setups || []).map(d => [d.id, d.name]));
  const capital = +settings.capital || 2e7;
  const all = parseCSV(raw.trades).map(mkTrade);
  const modes = [...new Set(all.map(t => t.mode))];
  const mode = wantMode && modes.includes(wantMode) ? wantMode : modes.includes('live') && settings.mode === 'live' ? 'live' : modes.includes('paper') || !modes.length ? 'paper' : modes[0];
  const trades = mergePairs(all.filter(t => t.mode === mode));
  const shadow = mergePairs(parseCSV(raw.shadow).map(mkTrade).filter(t => t.mode === mode));
  const signals = parseCSV(raw.signals).filter(s => (s.mode || 'paper') === mode);

  const ids = new Set([...Object.keys(settings.setups || {}), ...((DOC.data || {}).setups || []).map(d => d.id), ...trades.map(t => t.setup)]);
  const setups = [...ids].sort().map(id => {
    const base = (settings.setups || {})[id] || {}, tun = (tuning.setups || {})[id] || {};
    const version = String(tun.version ?? base.version ?? '1.0');
    let enabled = (tun.enabled ?? base.enabled) !== false;
    const killed = (kill.killed || {})[id], elig = (kill.eligible_live || {})[id];
    const isKilled = killed && String(killed.version) === version, isElig = elig && String(elig.version) === version;
    if (isKilled) enabled = false;
    const ts = trades.filter(t => t.setup === id), cur = ts.filter(t => !t.version || t.version === version);
    const s = stats(ts), sc = stats(cur), v = verdict(sc);
    let chip;
    if (isKilled) chip = { cls: 'bad', text: 'Switched off' };
    else if (isElig) chip = { cls: 'good', text: 'Eligible for live' };
    else if (!enabled) chip = { cls: '', text: 'Off' };
    else chip = null;
    const doc = ((DOC.data || {}).setups || []).find(d => d.id === id) || null;
    return { id, ...setupName(id), doc, version, enabled, killed: isKilled ? killed : null, eligible: isElig ? elig : null, trades: ts, s, sc, v, chip,
      shadow: shadow.filter(t => t.setup === id), signals: signals.filter(x => x.setup === id) };
  });

  // capital by day and by trade
  const byDay = new Map();
  for (const t of trades) { if (!byDay.has(t.date)) byDay.set(t.date, []); byDay.get(t.date).push(t); }
  let eq = capital, peak = capital, maxDD = 0, maxDDpct = 0;
  for (const t of trades) { eq += t.net; peak = Math.max(peak, eq); const dd = peak - eq; if (dd > maxDD) { maxDD = dd; maxDDpct = dd / peak * 100; } }
  let run = capital;
  const days = [...byDay.keys()].sort().map(d => {
    const ts = byDay.get(d), s = stats(ts); run += s.net;
    return { date: d, trades: ts, s, end: run };
  });
  const status = json(raw.status), open = ((status || {}).open_positions || []).map(p => {
    const t = { open: true, date: status.date, setup: p.setup || '', version: p.version || '', symbol: p.symbol, side: p.side, pair: p.pair_id || '', entry: num(p.entry_price), qty: num(p.qty),
      intended: num(p.intended_price), stop: num(p.stop), target: num(p.target), last: num(p.ltp), net: num(p.unrealized) || 0, r: num(p.r_open) || 0, risk: num(p.risk_amount), reason: p.reason || '',
      entryTime: p.entry_time, a: mins(p.entry_time), b: null, timeExit: p.time_exit || '', legs: null };
    t.key = `open ${t.date} ${t.setup} ${t.symbol}`;
    return t;
  });
  const sessions = [...new Set([...trades, ...shadow, ...signals].map(x => x.date).concat(status ? status.date : []))].filter(Boolean).sort();
  return { raw, curves: json(raw.curves) || {}, capital, mode, modes, trades, shadow, signals, setups, days, sessions, open, now: capital + sum(trades, t => t.net), maxDD, maxDDpct, sectors: sectorGroups(raw.sectors),
    s: stats(trades), status, logs: raw.logs || [], tail: raw.tail, fromLive: raw.fromLive, commit: raw.commit, review: raw.review };
}
function sectorGroups(t) {   // config/sectors.yaml: "  name:" then "members: [A, B]"
  const out = {}; let cur = null;
  for (const l of (t || '').split('\n')) {
    const g = l.match(/^ {2}(\w+):\s*$/), m = l.match(/^ {4}members:\s*\[(.*)\]/);
    if (g) cur = g[1];
    if (m && cur) out[cur] = m[1].split(',').map(x => x.trim().replace(/^["']|["']$/g, ''));
  }
  return out;
}
const INDEX = { NIFTY: 'Nifty 50', 'NIFTY 50': 'Nifty 50', VIX: 'India VIX', it: 'IT', psu_banks: 'PSU banks', fmcg: 'FMCG', oil_gas: 'Oil and gas' };
const indexName = s => { s = s.replace(/^IDX:/, ''); return INDEX[s] || s.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()); };

/* ---------- small pieces ---------- */
const S = { src: null, M: null, raw: null, demo: false, checked: false, mode: '', refsKey: '', scrub: null, ghosts: false, session: null, fresh: null, stale: false,
  res: '', side: '', strat: '', sort: 'result', range: 0, mq: '', msort: 'up', mgroup: '', why: '', skday: '', skby: 'date', skmore: false, logq: '', logkey: false };
const isToday = M => !!M.status && (S.demo || M.status.date === istToday());
const running = M => isToday(M) && M.status.state === 'running';
const statusAt = M => mins((M.status.updated || '').slice(11, 19));
const sideName = t => ({ LONG: 'Long', SHORT: 'Short', PAIR: 'Pair' })[t.side] || t.side;
const strat = id => { const n = setupName(id); return (n.code ? n.code + ' ' : '') + n.name; };
const pfText = pf => pf === Infinity ? 'No losses' : pf ? '₹' + pf.toFixed(2) : '—';
function ladder(t) {             // stop on the left, target on the right, the price in between
  if (t.legs || t.entry == null || t.stop == null) return null;
  const s = t.side === 'SHORT' ? -1 : 1, risk = Math.abs(t.entry - t.stop) || 1, r = p => (p - t.entry) * s / risk, price = t.open ? t.last : t.exit, now = price == null ? 0 : r(price), goal = t.target != null ? r(t.target) : null;
  const lo = Math.min(-1, now) - .06, hi = goal == null ? Math.max(2.5, now + .6) : Math.max(goal, now) + .06, W = 340, x = v => 8 + (v - lo) / (hi - lo) * (W - 16), win = now >= 0;
  return h('div', { class: 'lad' }, sv('svg', { viewBox: `0 0 ${W} 26`, role: 'img', 'aria-label': `Price at ${fr(now)}, stop at −1R, ${goal == null ? 'no fixed target' : 'target at ' + fr(goal)}` },
    sv('line', { x1: x(-1), x2: goal == null ? W : x(goal), y1: 13, y2: 13, stroke: 'var(--line)', 'stroke-width': 6, 'stroke-linecap': 'round' }),
    sv('line', { x1: x(0), x2: x(now), y1: 13, y2: 13, stroke: win ? 'var(--gain)' : 'var(--loss)', 'stroke-width': 6 }),
    sv('line', { x1: x(-1), x2: x(-1), y1: 5, y2: 21, stroke: 'var(--loss)', 'stroke-width': 3, 'stroke-linecap': 'round' }),
    goal == null ? null : sv('line', { x1: x(goal), x2: x(goal), y1: 5, y2: 21, stroke: 'var(--gain)', 'stroke-width': 3, 'stroke-linecap': 'round' }),
    sv('line', { x1: x(0), x2: x(0), y1: 6, y2: 20, stroke: 'var(--soft)', 'stroke-width': 2 }),
    price == null ? null : sv('circle', { cx: x(now), cy: 13, r: 7, fill: t.open ? 'var(--lamp)' : win ? 'var(--gain)' : 'var(--panel)', stroke: t.open || win ? 'var(--panel)' : 'var(--loss)', 'stroke-width': 2.5 })),
  h('div', { class: 'ends' }, h('span', { text: 'Stop ' + px(t.stop) }), h('span', { text: 'Entry ' + px(t.entry) }), h('span', { text: goal == null ? 'No fixed target' : 'Target ' + px(t.target) })));
}
/* ---------- the session: drag through it, replay it, tap a trade ---------- */
const OPEN = 9 * 60 + 15, CLOSE = 15 * 60 + 30, FLAT = 15 * 60;
class Session {
  constructor(M, day) {
    const st = M.status, last = M.sessions.at(-1);
    this.M = M; this.day = day; this.isNow = day === last && st && st.date === day; this.live = this.isNow && running(M);
    this.closed = M.trades.filter(t => t.date === day); this.trades = this.closed.concat(this.isNow ? M.open : []).filter(t => t.a != null).sort((x, y) => x.a - y.a);
    this.ghost = M.shadow.filter(t => t.date === day && t.a != null).sort((x, y) => x.a - y.a);
    const upd = this.isNow && st.updated ? clamp(statusAt(M), OPEN, CLOSE) : CLOSE;
    this.end = this.isNow && st.state !== 'finished' ? upd : CLOSE; this.hasOpen = this.isNow && M.open.length > 0;
    this.final = sum(this.closed, t => t.net) + (this.hasOpen ? sum(M.open, t => t.net) : 0);
    let s = 0; this.pts = [[OPEN, 0]];
    for (const t of this.closed.filter(t => t.b != null).sort((x, y) => x.b - y.b)) { const b = clamp(Math.floor(t.b), OPEN, CLOSE), p = this.pts.at(-1); s += t.net; if (this.pts.length > 1 && p[0] === b) p[1] = s; else this.pts.push([b, p[1]], [b, s]); }
    this.end = Math.max(this.end, this.pts.at(-1)[0]); this.pts.push([this.end, s]);
    const cv = (M.curves[day] || []).filter(p => p[0] <= this.end + 1); this.line = liveLine(cv, this.closed.concat(this.hasOpen ? M.open : []), OPEN, this.end, this.final, 25);   // open trades included, minute by minute
    this.num = h('div', { class: 'sum' }); this.cap = h('div', { class: 'cap' }); this.play = h('div', { class: 'play soft' });
    this.go = h('button', { class: 'btn main', type: 'button', onclick: () => this.replay() });
    this.back = h('button', { class: 'btn', type: 'button', text: this.live ? 'Back to now' : 'Whole day', onclick: () => { this.stop(); this.at(null); } });
    this.gb = this.ghost.length ? h('button', { class: 'btn', type: 'button', 'aria-pressed': String(S.ghosts), text: `Skipped signals (${this.ghost.length})`, onclick: () => { S.ghosts = !S.ghosts; this.gb.setAttribute('aria-pressed', String(S.ghosts)); this.gk.hidden = !S.ghosts; this.box.redraw(); } }) : null;
    const i = M.sessions.indexOf(day), to = d => { S.scrub = null; go(d === last ? '#/today' : '#/day/' + d); };
    this.el = h('div', null, h('div', { class: 'head' }, this.num,
      h('div', { class: 'day' }, h('button', { class: 'ico', type: 'button', 'aria-label': 'Previous session', disabled: i <= 0, onclick: () => to(M.sessions[i - 1]) }, icon('left')), h('span', { text: dayName(day) }),
        h('button', { class: 'ico', type: 'button', 'aria-label': 'Next session', disabled: i < 0 || i >= M.sessions.length - 1, onclick: () => to(M.sessions[i + 1]) }, icon('right'))), this.cap),
      h('div', { class: 'plot' }, this.box = plot(w => this.draw(w)), this.key = h('div', { class: 'key' }, this.lk = this.line || this.hasOpen ? lineKey('', 'act') : null, this.ck = lineKey('', 'ink'), [['Won', 'gain', 1], ['Lost', 'loss', 0]].concat(this.hasOpen ? [['Still open', 'act', 1]] : []).map(([t, c, f]) => h('span', null, h('b', { style: `border-color:var(--${c});background:${f ? `var(--${c})` : 'transparent'}` }), t)))),
      this.play, this.trades.length || this.ghost.length ? h('div', { class: 'tools' }, this.trades.length ? this.go : null, this.back, this.gb) : null);
    this.key.append(this.gk = h('span', null, h('b', { style: 'border-style:dashed' }), 'Skipped')); this.gk.hidden = !S.ghosts || !this.ghost.length;
    this.t = S.scrub; this.bars = []; this.label();
  }
  live_(t) { return !this.line ? null : lineAt(this.line, t); }
  value(t) { let v = 0; for (const p of this.pts) { if (p[0] > t) break; v = p[1]; } return v; }
  draw(w) {
    this.w = w; const L = 52, R = 16, top = 22, ch = w > 700 ? 200 : 156, LH = 20, x = t => L + (clamp(t, OPEN, CLOSE) - OPEN) / (CLOSE - OPEN) * (w - L - R); this.x = x; this.LH = LH;
    this.inv = X => clamp(OPEN + (X - L) / (w - L - R) * (CLOSE - OPEN), OPEN, this.end);
    const all = this.trades.concat(S.ghosts ? this.ghost : []), pos = this.pos = new Map(), lanes = []; let floor = 0;
    for (const list of [this.trades, S.ghosts ? this.ghost : []]) { for (const t of list) { const x0 = x(t.a), x1 = Math.max(x0 + 9, x(t.b ?? this.end)); let k = floor; while (lanes[k] != null && lanes[k] + 3 >= x0) k++; lanes[k] = x1; pos.set(t, { x0, x1, k }); } floor = lanes.length; }
    const y0 = this.y0 = top + ch + 16, H = this.H = y0 + Math.max(1, lanes.length) * LH + 28;
    const vs = this.pts.concat(this.line || []).map(p => p[1]).concat(0, this.final), pad = Math.max(120, (Math.max(...vs) - Math.min(...vs)) * .1), hi = Math.max(...vs) + pad, lo = Math.min(...vs) - pad, y = this.y = v => top + (hi - v) / (hi - lo) * ch;
    const d = this.pts.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join(''), last = this.pts.at(-1), area = areaPath(this.line || this.pts, x, y);
    const g = this.svg = sv('svg', { class: 'drag', viewBox: `0 0 ${w} ${H}`, height: H, role: 'slider', tabindex: 0, 'aria-label': 'Time in the session. Use the arrow keys to move through the day.', 'aria-valuemin': 0, 'aria-valuemax': Math.round(this.end - OPEN) });
    g.append(sv('defs', null, sv('clipPath', { id: 'cu' }, sv('rect', { x: 0, y: 0, width: w, height: y(0) })), sv('clipPath', { id: 'cd' }, sv('rect', { x: 0, y: y(0), width: w, height: H }))));
    for (let t = 600; t < CLOSE; t += 60) { g.append(sv('line', { x1: x(t), x2: x(t), y1: top - 8, y2: H - 24, stroke: 'var(--line)', 'stroke-width': 1, opacity: .6 })); if (t !== FLAT) g.append(sv('text', { x: x(t), y: H - 8, 'text-anchor': 'middle' }, `${t / 60 > 12 ? t / 60 - 12 : t / 60}${t === 600 ? ' am' : t === 720 ? ' pm' : ''}`)); }
    g.append(sv('text', { x: x(FLAT), y: H - 8, 'text-anchor': 'middle' }, w > 520 ? '3, square-off' : '3'));
    for (const v of niceTicks(lo, hi, 3)) if (v) g.append(sv('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, compact(v)));
    g.append(sv('text', { x: L - 8, y: y(0) + 4, 'text-anchor': 'end' }, '₹0'), sv('path', { d: area, fill: 'var(--gain-wash)', 'clip-path': 'url(#cu)' }), sv('path', { d: area, fill: 'var(--loss-wash)', 'clip-path': 'url(#cd)' }),
      sv('line', { x1: L, x2: w - R, y1: y(0), y2: y(0), stroke: 'var(--soft)', 'stroke-width': 1, 'stroke-dasharray': '2 4' }), ...(this.line ? [sv('path', { d: linePath(this.line, x, y), fill: 'none', stroke: 'var(--act)', 'stroke-width': 2, 'stroke-linejoin': 'round' })] : []), sv('path', { d, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    if (!this.line && this.hasOpen && Math.abs(this.final - last[1]) > 1) g.append(sv('line', { x1: x(this.end), x2: x(this.end), y1: y(last[1]), y2: y(this.final), stroke: 'var(--act)', 'stroke-width': 2, 'stroke-dasharray': '3 3' }));
    this.bars = all.map(t => {
      const { x0, x1, k } = pos.get(t), yy = y0 + k * LH, ww = x1 - x0, win = t.net > 0, col = t.open ? 'var(--act)' : t.would ? 'var(--soft)' : win ? 'var(--gain)' : 'var(--loss)', solid = t.open || (win && !t.would), fits = ww > t.symbol.length * 7.4 + 8;
      const b = sv('g', { class: 'bar' }, sv('rect', { x: x0 + .75, y: yy + .75, width: Math.max(7.5, ww - 1.5), height: LH - 5.5, rx: 3.5, fill: solid ? col : 'var(--panel)', stroke: col, 'stroke-width': 1.5, 'stroke-dasharray': t.would ? '3 3' : null }),
        fits ? sv('text', { x: x0 + 6, y: yy + 11.8, style: `fill:${t.open ? 'var(--on-act)' : t.would ? 'var(--soft)' : win ? '#fff' : 'var(--loss-ink)'}` }, t.symbol) : null);
      b._t = t; g.append(b); return b; });
    if (!all.length) g.append(sv('text', { x: (L + w - R) / 2, y: y0 + 10, 'text-anchor': 'middle', style: 'font-size:14px' }, this.live ? 'Trades will appear here as they happen' : 'No trades in this session'));
    this.hair = sv('g', null, sv('line', { y1: 8, y2: H - 24, stroke: 'var(--lamp)', 'stroke-width': 2 }), sv('circle', { r: 7, fill: 'var(--lamp)', stroke: 'var(--panel)', 'stroke-width': 3 }), sv('rect', { x: -9, y: 2, width: 18, height: 12, rx: 6, fill: 'var(--lamp)' }), sv('circle', { r: 4, fill: 'var(--ink)', stroke: 'var(--panel)', 'stroke-width': 1.5 })); g.append(this.hair);
    this.wire(g, all); this.at(this.t); return g;
  }
  wire(g, all) {
    let down = null, hot = null;
    const hit = ([X, Y]) => { if (Y < this.y0 - 3) return null; const k = Math.floor((Y - this.y0) / this.LH); let best = null, bd = 16; for (const t of all) { const p = this.pos.get(t); if (p.k !== k) continue; const d = X < p.x0 ? p.x0 - X : X > p.x1 ? X - p.x1 : 0; if (d < bd) { bd = d; best = t; } } return best; };
    g.addEventListener('pointerdown', e => { down = at(g, e, this.w, this.H); this.drag = false; try { g.setPointerCapture(e.pointerId); } catch { /* not supported */ } });
    g.addEventListener('pointermove', e => {
      const p = at(g, e, this.w, this.H);
      if (down && Math.abs(p[0] - down[0]) > 5) this.drag = true;
      if (down && this.drag) { this.stop(); this.at(this.inv(p[0])); }
      else if (!down && e.pointerType === 'mouse') { const t = hit(p); for (const b of this.bars) b.classList.toggle('lit', b._t === t); if (t) this.play.textContent = this.say(t); else if (hot) this.label(); hot = t; g.style.cursor = t ? 'pointer' : 'crosshair'; }
    });
    g.addEventListener('pointerup', e => { const p = at(g, e, this.w, this.H); if (down && !this.drag) { const t = hit(p); if (t) openTrade(t, t.would ? this.ghost : this.trades); else { this.stop(); this.at(this.inv(p[0])); } } down = null; this.drag = false; });
    g.addEventListener('pointercancel', () => { down = null; this.drag = false; });
    g.addEventListener('keydown', e => { const d = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key]; if (d) { e.preventDefault(); this.stop(); this.at(clamp((this.t ?? this.end) + d, OPEN, this.end)); } else if (e.key === 'Home') { e.preventDefault(); this.stop(); this.at(OPEN); } else if (e.key === 'End') { e.preventDefault(); this.stop(); this.at(null); } });
  }
  say(t) { return `${t.symbol} ${sideName(t).toLowerCase()}, ${t.would ? 'skipped, would have made ' : ''}${sinr(t.net)}, ${clock(t.a)} to ${t.b != null ? clock(t.b) : 'now'}`; }
  at(t) {
    if (t != null && t >= this.end) t = null; this.t = S.scrub = t; this.label(); if (!this.hair) return;
    const live = t == null, tt = live ? this.end : t, shut = this.value(tt), v = live ? this.final : this.live_(tt) ?? shut;
    this.hair.children[3].setAttribute('cy', this.y(shut)); this.hair.children[3].setAttribute('opacity', Math.abs(shut - v) > 1 ? 1 : 0);
    this.hair.setAttribute('transform', `translate(${this.x(tt)} 0)`); this.hair.children[1].setAttribute('cy', this.y(v)); this.hair.children[0].setAttribute('opacity', live ? .35 : 1); this.hair.children[2].setAttribute('opacity', live ? 0 : 1);
    for (const b of this.bars) { b.classList.toggle('wait', !live && b._t.a > tt); b.classList.toggle('past', !live && b._t.b != null && b._t.b <= tt); }
    this.svg.setAttribute('aria-valuenow', Math.round(tt - OPEN)); this.svg.setAttribute('aria-valuetext', `${clock(tt)}, ${sinr(v)}${Math.abs(shut - v) > 1 ? `, closed trades ${sinr(shut)}` : ''}`);
  }
  label() {
    const t = this.t, live = t == null, tt = live ? this.end : t, shut_ = this.value(tt), at_ = live ? this.final : this.live_(tt), v = at_ ?? shut_, M = this.M;
    this.ck.lastChild.textContent = `Closed trades ${sinr(shut_)}`; if (this.lk) this.lk.lastChild.textContent = `Live, with open trades ${at_ == null ? 'not recorded' : sinr(at_)}`;
    const open = this.trades.filter(q => q.a <= tt && (q.b == null || (live ? false : q.b > tt))), shut = this.trades.filter(q => q.b != null && (live || q.b <= tt));
    if (this.playing || !live) { cancelAnimationFrame(this.num._f); this.num._v = v; this.num.textContent = sinr(v); } else roll(this.num, v, sinr);
    this.num.className = 'sum ' + cls(Math.round(v));
    const n = shut.length + open.length ? `${shut.length} closed${open.length ? `, ${open.length} open` : ''}` : 'no trades';
    this.cap.textContent = (this.trades.length ? ofCap(v, M.capital) + ' of capital. ' : '') + (!live ? `${at_ == null ? 'Closed trades at' : 'At'} ${clock(tt)}, ${n}` : this.hasOpen ? `${this.live ? 'So far today' : 'When it stopped'}, ${n}. ${sinr(sum(this.closed, q => q.net))} is booked and ${sinr(sum(M.open, q => q.net))} is still open.`
      : `${this.isNow && isToday(M) ? (this.live ? 'So far today' : 'Today') : this.isNow ? 'Last session' : 'This session'}, ${shut.length ? `${many(shut.length, 'trade')}, ${shut.filter(q => q.r > 0).length} won, after ${inr(sum(shut, q => q.costs))} in charges` : 'no trades'}`);
    this.back.hidden = live && !this.playing; this.go.replaceChildren(icon(this.playing ? 'pause' : 'play', !this.playing), this.playing ? 'Pause' : 'Replay the day');
    this.play.textContent = !this.trades.length ? '' : live && !this.playing ? 'Drag across the chart to see any moment, or tap a trade.' : open.length ? 'In play: ' + open.map(q => q.symbol).join(', ') : 'Nothing in play';
  }
  stop() { if (this.playing) { this.playing = false; cancelAnimationFrame(this.raf); this.label(); } }
  replay() {
    if (this.playing) return this.stop();
    const from = this.t ?? OPEN, dur = Math.max(1500, 12000 * (this.end - from) / (CLOSE - OPEN)), t0 = performance.now(); this.playing = true;
    const step = n => { if (!this.playing) return; const k = (n - t0) / dur; if (k >= 1) { this.playing = false; this.at(null); return; } this.at(from + (this.end - from) * Math.max(0, k)); this.raf = requestAnimationFrame(step); };
    this.at(from); this.raf = requestAnimationFrame(step);
  }
}

/* ---------- trade lists ---------- */
function tradeRow(t, list, { day = true, setup = true } = {}) {
  return h('li', { class: S.fresh && S.fresh.has(t.key) ? 'fresh' : '' }, h('button', { type: 'button', class: 'row trow', onclick: () => openTrade(t, list) },
    h('span', { class: 'grow' }, h('span', { class: 'nm' }, h('span', { text: t.symbol }), h('small', { text: sideName(t) })), h('div', { class: 'sub', text: [day ? dshort(t.date) : null, clock(t.a), setup ? strat(t.setup) : t.would ? t.why : exitName(t.exitReason)].filter(Boolean).join(', ') })),
    rbar(t.r), h('span', { class: 'amt ' + cls(Math.round(t.net)), text: sinr(t.net) })));
}
function rows(ts, empty, opts) {
  if (!ts.length) return h('div', { class: 'empty', text: empty });
  const list = [...ts].sort((a, b) => a.key < b.key ? 1 : -1), ul = h('ul', { class: 'rows' }), more = h('button', { type: 'button', class: 'btn', style: 'margin-top:14px' }); let n = 0;
  const day = t => { const a = ts.filter(x => x.date === t.date), net = sum(a, x => x.net); return h('li', { class: 'dayhd' }, h('span', { text: dayName(t.date) }), h('span', { class: cls(Math.round(net)), text: sinr(net) })); };
  const page = () => { ul.append(...list.slice(n, n + 25).flatMap((t, i) => [opts && opts.byDay && (n + i === 0 || list[n + i - 1].date !== t.date) ? day(t) : null, tradeRow(t, list, opts)]).filter(Boolean)); n += 25; more.hidden = n >= list.length; more.textContent = `Show ${Math.min(25, list.length - n)} more`; };
  more.addEventListener('click', page); page();
  return h('div', null, ul, more);
}
function tradeSection(all, title, empty, opts = {}) {
  const box = h('div'), ctl = h('div', { class: 'ctl' }), ids = [...new Set(all.map(t => t.setup))].sort(), sides = new Set(all.map(t => t.side));
  if (!ids.includes(S.strat)) S.strat = ''; if (!sides.has(S.side)) S.side = '';
  const pick = (k, label, list) => { const e = h('select', { 'aria-label': label, onchange: () => { S[k] = e.value; draw(); } }, list.map(([v, l]) => h('option', { value: v, text: l }))); e.value = S[k]; return e; };
  const draw = () => {
    ctl.replaceChildren(...[seg([['', 'All'], ['w', 'Won'], ['l', 'Lost']], S.res, v => { S.res = v; draw(); }, 'Result'), sides.size > 1 ? pick('side', 'Side', [['', 'Any side'], ['LONG', 'Long'], ['SHORT', 'Short'], ['PAIR', 'Pairs']].filter(x => !x[0] || sides.has(x[0]))) : null,
      ids.length > 1 && opts.setup !== false ? pick('strat', 'Strategy', [['', 'All strategies'], ...ids.map(i => [i, strat(i)])]) : null].filter(Boolean));
    const ts = all.filter(t => (!S.strat || opts.setup === false || t.setup === S.strat) && (!S.side || t.side === S.side) && (!S.res || (S.res === 'w') === (t.r > 0))), s = stats(ts);
    box.replaceChildren(ts.length && (ts.length < all.length || opts.total) ? h('div', { class: 'soft small', style: 'margin-bottom:8px', text: `${many(s.n, 'trade')}, ${Math.round(s.win * 100)}% won, ${sinr(s.net)} in total, ${fr(s.avg)} on average` }) : '', rows(ts, all.length ? 'No trades match these filters.' : empty, opts));
  };
  draw();
  return h('section', null, h('div', { class: 'sh' }, h('h2', { text: title }), all.length > 1 ? ctl : null), box);
}

/* ---------- views: each returns { stage, body } ---------- */
function statusLine(M) {
  const st = M.status, o = (t, k, on) => h('div', { class: 'status ' + (k || '') }, h('span', { class: 'dot' + (on ? ' on' : '') }), h('span', { text: t }));
  if (S.demo) return o('A sample day, made up in your browser.', '', true);
  if (!st) return o('No session has run yet. The server starts at 8:35 am on weekdays.');
  const ago = Math.round((istNow() - new Date((st.updated || '').slice(0, 19))) / 60000);
  if (st.halted) return o('Trading is halted: ' + st.halted, 'bad');
  if (st.date !== istToday()) return st.state !== 'finished' && M.open.length ? o(`The ${dshort(st.date)} session stopped with ${many(M.open.length, 'position')} open. Check Logs and the Angel app.`, 'bad') : o('Not running now. The server starts at 8:35 am on weekdays.');
  if (st.state === 'running') return ago > 25 ? o(`No update for ${span(ago)}. The server may have stopped, so check Logs.`, 'bad') : h('div', { class: 'status' }, h('span', { class: 'dot on' }), h('span', { id: 'ago', text: agoText(st) }));
  if (st.state === 'finished') return o(`Session finished${st.note ? ': ' + st.note : ''}. Everything is closed.`);
  return o(st.state.replace(/^./, c => c.toUpperCase()));
}
const agoText = st => { const s = Math.max(0, Math.round((istNow() - new Date(st.updated.slice(0, 19))) / 1000)); return `Running, updated ${s < 120 ? s + ' seconds' : Math.round(s / 60) + ' minutes'} ago`; };
function openSection(M) {
  if (!M.open.length) return null;
  const now = statusAt(M);
  return h('section', null, head('Open now'), h('ul', { class: 'rows' }, M.open.map(t => h('li', null, h('button', { type: 'button', class: 'op', onclick: () => openTrade(t, M.open) },
    h('div', { class: 'l1' }, h('span', { class: 'nm' }, h('span', { text: t.symbol }), h('small', { text: `${sideName(t)}, open for ${span(now - t.a)}` })), h('span', { class: 'amt ' + cls(Math.round(t.net)), text: sinr(t.net) })), ladder(t))))));
}
const stocks = M => ((M.status && M.status.market) || []).filter(x => !x.index && x.change_pct != null);
const index = (M, k) => ((M.status && M.status.market) || []).find(x => x.index && x.symbol.replace(/^IDX:/, '') === k);
function marketMini(M) {
  const s = stocks(M); if (!s.length) return null;
  const up = s.filter(x => x.change_pct > 0).length, dn = s.filter(x => x.change_pct < 0).length, n = index(M, 'NIFTY'), v = index(M, 'VIX');
  return h('section', null, h('div', { class: 'sh' }, h('h2', { text: 'Market' }), h('a', { href: '#/market', text: 'See every stock' })),
    facts([n && ['Nifty 50', px(n.ltp), '', pct(n.change_pct)], v && ['India VIX', v.ltp.toFixed(2), '', pct(v.change_pct)]]),
    h('div', { class: 'split', role: 'img', 'aria-label': `${up} stocks up, ${dn} down` }, h('i', { style: `flex:${up};background:var(--gain)` }), h('i', { style: `flex:${dn};border:1.5px solid var(--loss)` })),
    h('div', { class: 'small soft', style: 'display:flex;justify-content:space-between' }, h('span', { text: `${up} up` }), h('span', { text: `${dn} down` })));
}
function vToday(M, day) {
  const last = M.sessions.at(-1);
  if (!last) return { stage: [h('div', { class: 'sum', text: '₹0' }), h('div', { class: 'cap', text: 'The first session fills this page in.' })], body: [] };
  day = day && M.sessions.includes(day) ? day : last;
  const N = S.session = new Session(M, day), isLast = day === last, ts = M.trades.filter(t => t.date === day), sk = M.shadow.filter(t => t.date === day), log = M.logs.find(l => l.name === `engine_${day}.log`);
  const side = [N.isNow ? openSection(M) : null, isLast ? marketMini(M) : null].filter(Boolean), live = N.isNow && isToday(M) && M.tail;
  return { stage: [isLast ? null : h('div', { class: 'status' }, h('a', { href: '#/today', text: 'Go to the latest session' })), N.el],
    body: [h('div', { class: side.length ? 'two' : '' }, side.length ? h('div', { class: 'side' }, side) : null, h('div', null, tradeSection(ts, 'Closed trades', N.live ? 'Nothing has closed yet. Trades land here as they finish.' : 'No trades closed in this session.', { day: false }))),
      sk.length ? h('section', null, h('details', { class: 'fold', 'data-k': 'sk' + day }, h('summary', { text: `${many(sk.length, 'skipped signal')}, ${sinr(sum(sk, t => t.net))} if they had been traded` }), h('div', { style: 'padding-bottom:14px' }, rows(sk, '', { day: false })))) : null,
      log || live ? h('p', { class: 'more' }, h('a', { href: '#/log/' + (live ? '__live__' : encodeURIComponent(log.name)), text: live ? 'Open today’s live log' : 'Open the log for this session' })) : null] };
}

/* ---------- market: every stock is a dot, placed by how far it has moved ---------- */
function vMarket(M) {
  const all = stocks(M), st = M.status;
  if (!all.length) return { stage: [h('div', { class: 'sum mid', text: 'No prices yet' }), h('div', { class: 'cap', text: 'They appear here while the server is running, from 8:58 am on weekdays.' })], body: [] };
  const up = all.filter(x => x.change_pct > 0).length, dn = all.filter(x => x.change_pct < 0).length, n = index(M, 'NIFTY'), v = index(M, 'VIX');
  const mine = new Set(M.trades.filter(t => t.date === st.date).flatMap(t => t.legs ? t.legs.map(l => l.symbol) : [t.symbol]).concat(M.open.map(t => t.symbol)));
  const groups = Object.entries(M.sectors).filter(([, m]) => all.some(x => m.includes(x.symbol)));
  if (S.mgroup && S.mgroup !== '*' && !groups.some(g => g[0] === S.mgroup)) S.mgroup = '';
  const match = x => (!S.mq || x.symbol.includes(S.mq)) && (!S.mgroup || (S.mgroup === '*' ? mine.has(x.symbol) : (M.sectors[S.mgroup] || []).includes(x.symbol)));
  const abs = all.map(x => Math.abs(x.change_pct)).sort((a, b) => a - b), ext = clamp(Math.ceil(abs[Math.floor(abs.length * .93)] || 1), 2, 10), read = h('div', { class: 'play soft', style: 'min-height:21px' });
  const rest = () => { read.textContent = 'Each dot is a stock. Point at one to see it, tap to open it.' + (abs.at(-1) > ext ? ` Moves beyond ${ext}% sit at the edge.` : ''); };
  let dots = [];
  const swarm = plot(w => {
    const D = w > 700 ? 11 : 8, L = 16, bins = Math.floor((w - L * 2) / D / 2) * 2 + 1, step = 2 * ext / (bins - 1), x0 = w / 2 - bins * D / 2, col = Array.from({ length: bins }, () => []);
    for (const s of [...all].sort((a, b) => mine.has(b.symbol) - mine.has(a.symbol) || b.change_pct - a.change_pct)) col[clamp(Math.round((s.change_pct + ext) / step), 0, bins - 1)].push(s);
    const top = 14, H = top + Math.max(...col.map(c => c.length)) * D + 34, y0 = H - 30, X = i => x0 + (i + .5) * D; dots = [];
    const g = sv('svg', { class: 'drag', viewBox: `0 0 ${w} ${H}`, height: H, role: 'img', 'aria-label': `${up} stocks up and ${dn} down. The list below has every value.` });
    g.append(sv('line', { x1: L, x2: w - L, y1: y0 + 2, y2: y0 + 2, stroke: 'var(--line)', 'stroke-width': 1 }));
    for (let p = -ext; p <= ext; p += ext > 5 ? 2 : 1) { const i = (p + ext) / step; g.append(sv('text', { x: X(i), y: H - 9, 'text-anchor': 'middle' }, p === -ext || p === ext ? `${sgn(p)}${ext}%` : p ? sgn(p) + Math.abs(p) : '0')); }
    col.forEach((c, i) => c.forEach((s, k) => {
      const f = s.change_pct > 0 ? 'var(--gain)' : s.change_pct < 0 ? 'none' : 'var(--soft)', m = mine.has(s.symbol), r = D / 2 - 1;
      const e = sv('circle', { class: 'dt', cx: X(i), cy: y0 - (k + .5) * D, r: m ? r + .5 : r - (f === 'none' ? .6 : 0), fill: m ? 'var(--lamp)' : f, stroke: m ? 'var(--lamp)' : s.change_pct < 0 ? 'var(--loss)' : 'none', 'stroke-width': 1.4 });
      dots.push({ s, e, x: X(i), y: y0 - (k + .5) * D }); g.append(e);
    }));
    const ring = sv('circle', { r: D / 2 + 3, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, visibility: 'hidden' }); g.append(ring); let hot = null;
    const near = e => { const [x, y] = at(g, e, w, H); let b = null, bd = 28 ** 2; for (const d of dots) { if ((S.mq || S.mgroup) && !match(d.s)) continue; const q = (d.x - x) ** 2 + (d.y - y) ** 2; if (q < bd) { bd = q; b = d; } } return b; };
    const show = e => { hot = near(e); if (!hot) { ring.setAttribute('visibility', 'hidden'); rest(); return; } ring.setAttribute('cx', hot.x); ring.setAttribute('cy', hot.y); ring.setAttribute('visibility', 'visible'); read.replaceChildren(h('b', { style: 'color:var(--ink)', text: hot.s.symbol }), ` ${pct(hot.s.change_pct)} at ${px(hot.s.ltp)}${mine.has(hot.s.symbol) ? ', traded in this session' : ''}`); };
    g.addEventListener('pointermove', show); g.addEventListener('pointerdown', show); g.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { ring.setAttribute('visibility', 'hidden'); rest(); } });
    g.addEventListener('click', e => { show(e); if (hot) openStock(hot.s, M); });
    light(); return g;
  });
  function light() { const on = !!(S.mq || S.mgroup); swarm.classList.toggle('dim', on); for (const d of dots) d.e.classList.toggle('hit', on && match(d.s)); }
  const chips = h('div', { class: 'sect', role: 'group', 'aria-label': 'Sectors' }), body = h('div'), ctl = h('div', { class: 'ctl' });
  const input = h('input', { type: 'search', class: 'find', placeholder: 'Find a stock', 'aria-label': 'Find a stock', value: S.mq, oninput: e => { S.mq = e.target.value.trim().toUpperCase(); shown = 30; draw(); } });
  const sort = h('span'); ctl.append(input, sort); let shown = 30;
  const chip = (k, name, ix) => h('button', { type: 'button', 'aria-pressed': String(S.mgroup === k), onclick: () => { S.mgroup = S.mgroup === k ? '' : k; shown = 30; draw(); } }, name, h('b', { class: ix ? cls(ix.change_pct) : '', text: ix ? pct(ix.change_pct) : k === '*' ? String(mine.size) : String(all.length) }));
  const draw = () => {
    light(); const cx = chips.scrollLeft;
    chips.replaceChildren(chip('', 'All stocks'), ...(mine.size ? [chip('*', 'Traded')] : []), ...groups.map(([g]) => chip(g, indexName(g), index(M, g)))); chips.scrollLeft = cx;
    sort.replaceChildren(seg([['up', 'Gainers'], ['down', 'Losers'], ['vol', 'Volume'], ['az', 'A to Z']], S.msort, v => { S.msort = v; draw(); }, 'Order'));
    const f = { up: (a, b) => b.change_pct - a.change_pct, down: (a, b) => a.change_pct - b.change_pct, vol: (a, b) => (b.volume || 0) - (a.volume || 0), az: (a, b) => a.symbol < b.symbol ? -1 : 1 }[S.msort], list = all.filter(match).sort(f);
    body.replaceChildren(list.length ? h('ul', { class: 'rows' }, list.slice(0, shown).map(x => h('li', null, h('button', { type: 'button', class: 'row mrow', onclick: () => openStock(x, M) },
      h('span', { class: 'grow' }, h('span', { class: 'nm' }, h('span', { text: x.symbol })), h('div', { class: 'sub', text: `${px(x.ltp)}, volume ${short(x.volume || 0)}${mine.has(x.symbol) ? ', traded' : ''}` })), dayRange(x), h('span', { class: 'amt ' + cls(x.change_pct), text: pct(x.change_pct) }))))) : h('div', { class: 'empty', text: 'No stock matches.' }),
      list.length > shown ? h('button', { type: 'button', class: 'btn', style: 'margin-top:14px', text: `Show ${Math.min(50, list.length - shown)} more`, onclick: () => { shown += 50; draw(); } }) : '');
  };
  rest(); draw();
  return { stage: [h('div', { class: 'status' }, h('span', { class: 'dot' + (running(M) ? ' on' : '') }), h('span', { text: `Prices at ${clock(statusAt(M))}${isToday(M) ? '' : ' on ' + dayName(st.date)}` })),
    h('div', { class: 'sum mid' }, h('span', { class: 'up', text: up }), h('small', { text: 'up' }), ' ', h('span', { class: 'down', text: dn }), h('small', { text: 'down' })),
    h('div', { class: 'cap', text: [n && `Nifty 50 at ${px(n.ltp)}, ${pct(n.change_pct)}`, v && `India VIX at ${v.ltp.toFixed(2)}`].filter(Boolean).join('. ') }),
    h('div', { class: 'plot' }, swarm, h('div', { class: 'key' }, h('span', null, h('b', { class: 'o', style: 'border-color:var(--gain);background:var(--gain)' }), 'Up'), h('span', null, h('b', { class: 'o', style: 'border-color:var(--loss)' }), 'Down'), mine.size ? h('span', null, h('b', { class: 'o', style: 'border-color:var(--lamp);background:var(--lamp)' }), 'Traded in this session') : null)), read],
    body: [h('section', null, chips), h('section', { style: 'margin-top:20px' }, h('div', { class: 'sh' }, h('h2', { text: 'Stocks' }), ctl), h('p', { class: 'soft small note', style: 'margin:0 0 10px', text: 'The bar runs from the day’s low to its high. The dot is the price and the tick is VWAP, the average traded price.' }), body)] };
}
function dayRange(x, big) {
  const lo = Math.min(x.low ?? x.ltp, x.ltp), hi = Math.max(x.high ?? x.ltp, x.ltp), W = big ? 340 : 120, X = v => 6 + (hi > lo ? clamp((v - lo) / (hi - lo), 0, 1) : .5) * (W - 12);
  return sv('svg', { viewBox: `0 0 ${W} 18`, role: 'img', 'aria-label': `Day’s range ${px(lo)} to ${px(hi)}, price ${px(x.ltp)}` }, sv('line', { x1: 6, x2: W - 6, y1: 9, y2: 9, stroke: 'var(--line)', 'stroke-width': 4, 'stroke-linecap': 'round' }),
    x.vwap ? sv('line', { x1: X(x.vwap), x2: X(x.vwap), y1: 3, y2: 15, stroke: 'var(--soft)', 'stroke-width': 2 }) : null, sv('circle', { cx: X(x.ltp), cy: 9, r: big ? 6 : 4.5, fill: x.change_pct > 0 ? 'var(--gain)' : 'var(--panel)', stroke: x.change_pct > 0 ? 'var(--panel)' : 'var(--loss)', 'stroke-width': 2 }));
}
function openStock(x, M) {
  const g = Object.entries(M.sectors).find(([, m]) => m.includes(x.symbol)), ts = M.trades.filter(t => t.symbol === x.symbol || t.legs && t.legs.some(l => l.symbol === x.symbol)), dl = h('dl', { class: 'dl' }), add = (k, v) => dl.append(h('dt', { text: k }), h('dd', { text: v }));
  add('Open', px(x.open)); add('Previous close', px(x.prev_close)); if (x.vwap) add('VWAP', `${px(x.vwap)}, price is ${x.ltp >= x.vwap ? 'above' : 'below'}`); add('Volume', qty(x.volume));
  sheet(x.symbol, g ? indexName(g[0]) : 'Stock', h('div', null, h('div', { class: 'big ' + cls(x.change_pct), text: pct(x.change_pct) }), h('div', { class: 'soft', text: `${px(x.ltp)} at ${clock(statusAt(M))}` }),
    h('div', { class: 'lad', style: 'margin-top:20px' }, dayRange(x, true), h('div', { class: 'ends' }, h('span', { text: 'Low ' + px(x.low) }), h('span', { text: 'High ' + px(x.high) }))), dl, h('h2', { style: 'margin:24px 0 8px', text: 'Trades in this stock' }), rows(ts, 'The system has not traded it yet.')));
}

/* ---------- strategies: how many trades, how good, and where the two checks sit ---------- */
function gateMap(M) {
  const pts = M.setups.filter(s => s.sc.n), maxN = Math.max(128, ...pts.map(s => s.sc.n * 1.08)), read = h('div', { class: 'play soft', style: 'min-height:21px' }), rest = () => { read.textContent = pts.length ? 'Each dot is a strategy. Tap one to open it.' : 'Dots appear after the first trades.'; };
  const lo = Math.min(-.8, ...pts.map(s => s.sc.avg)) - .25, hi = Math.max(.8, ...pts.map(s => s.sc.avg)) + .3;
  const box = plot(w => {
    const L = 52, R = 16, T = 14, H = w > 700 ? 320 : 290, B = 44, X = n => L + Math.sqrt(n / maxN) * (w - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B), wide = w > 560;
    const g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, role: 'group', 'aria-label': 'Average result per trade against the number of trades, for each strategy' });
    g.append(sv('rect', { x: X(GATE.first), y: Y(GATE.kill), width: X(GATE.live) - X(GATE.first), height: H - B - Y(GATE.kill), fill: 'var(--loss-wash)' }), sv('rect', { x: X(GATE.live), y: T, width: w - R - X(GATE.live), height: Y(GATE.pass) - T, fill: 'var(--gain-wash)' }), sv('rect', { x: X(GATE.live), y: Y(GATE.pass), width: w - R - X(GATE.live), height: H - B - Y(GATE.pass), fill: 'var(--loss-wash)' }));
    for (const v of niceTicks(lo, hi, 4)) g.append(sv('line', { x1: L, x2: w - R, y1: Y(v), y2: Y(v), stroke: v ? 'var(--line)' : 'var(--soft)', 'stroke-width': 1, opacity: v ? .6 : 1 }), sv('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, v ? sgn(v) + +Math.abs(v).toFixed(2) + 'R' : '0R'));
    for (const n of [1, 10, 30, 60, 100]) g.append(sv('text', { x: X(n), y: H - 26, 'text-anchor': 'middle' }, n));
    for (const n of [GATE.first, GATE.live]) g.append(sv('line', { x1: X(n), x2: X(n), y1: T, y2: H - B, stroke: 'var(--soft)', 'stroke-width': 1.5 }));
    g.append(sv('text', { x: L + (w - L - R) / 2, y: H - 8, 'text-anchor': 'middle' }, 'Trades so far'), sv('text', { x: X(GATE.first) + 6, y: H - B - 8 }, wide ? 'Below −0.2R: switched off' : 'Switched off'), sv('text', { x: X(GATE.live) - 6, y: T + 12, 'text-anchor': 'end' }, 'Go-live check'), sv('text', { x: X(GATE.first) - 6, y: T + 12, 'text-anchor': 'end' }, 'First check'),
      sv('text', { x: X(GATE.live) + 6, y: T + 12, style: 'fill:var(--gain-ink)' }, 'Pass'), sv('text', { x: X(GATE.live) + 6, y: H - B - 8, style: 'fill:var(--loss-ink)' }, 'Fail'));
    const placed = [];
    for (const s of [...pts].sort((a, b) => b.sc.n - a.sc.n)) {
      const x = X(s.sc.n), y = Y(s.sc.avg), win = s.sc.avg > 0, tag = s.code || s.name; let ly = y + 4; while (placed.some(p => Math.abs(p[0] - x) < 34 && Math.abs(p[1] - ly) < 13)) ly += 13; placed.push([x, ly]);
      const e = sv('g', { class: 'bar', tabindex: 0, role: 'link', 'aria-label': `${strat(s.id)}, ${many(s.sc.n, 'trade')}, ${fr(s.sc.avg)} on average` }, sv('circle', { cx: x, cy: y, r: 16, fill: 'transparent' }), sv('circle', { cx: x, cy: y, r: 7, fill: win ? 'var(--gain)' : 'var(--panel)', stroke: win ? 'var(--panel)' : 'var(--loss)', 'stroke-width': 2.5 }), sv('text', { x: x + 12, y: ly, style: 'fill:var(--ink);font-size:13.5px' }, tag));
      const tell = () => { read.replaceChildren(h('b', { style: 'color:var(--ink)', text: strat(s.id) }), ` ${many(s.sc.n, 'trade')}, ${fr(s.sc.avg)} on average, ${sinr(s.sc.net)}`); };
      e.addEventListener('pointerenter', tell); e.addEventListener('focus', tell); e.addEventListener('pointerleave', rest); e.addEventListener('blur', rest); e.addEventListener('click', () => go('#/s/' + encodeURIComponent(s.id))); e.addEventListener('keydown', k => { if (k.key === 'Enter') go('#/s/' + encodeURIComponent(s.id)); }); g.append(e);
    }
    return g;
  });
  rest(); return [h('div', { class: 'plot' }, box), read];
}
function track(n) {              // progress to the two checks, on the same scale for every strategy
  const X = v => clamp(v / GATE.live, 0, 1) * 1000;
  return sv('svg', { viewBox: '0 0 1000 12', height: 12, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, sv('rect', { x: 0, y: 4, width: 1000, height: 4, fill: 'var(--line)' }), sv('rect', { x: 0, y: 4, width: Math.max(n ? 4 : 0, X(n)), height: 4, fill: 'var(--act)' }), sv('rect', { x: X(GATE.first) - 1, y: 0, width: 2, height: 12, fill: 'var(--soft)' }), sv('rect', { x: 998, y: 0, width: 2, height: 12, fill: 'var(--soft)' }));
}
function vStrategies(M) {
  const host = h('div'), ran = M.setups.filter(s => s.s.n).length;
  const draw = first => {
    const old = first ? null : new Map([...host.querySelectorAll('li')].map(l => [l.dataset.id, l.getBoundingClientRect().top])), id = (a, b) => a.id < b.id ? -1 : 1;
    const list = [...M.setups].sort((a, b) => S.sort === 'result' ? (b.s.n > 0) - (a.s.n > 0) || b.s.total - a.s.total || id(a, b) : S.sort === 'trades' ? b.s.n - a.s.n || id(a, b) : id(a, b));
    host.replaceChildren(head('Every strategy', seg([['result', 'By result'], ['trades', 'By trades'], ['id', 'By number']], S.sort, v => { S.sort = v; draw(); }, 'Order')), h('ul', { class: 'rows' }, list.map(s => h('li', { 'data-id': s.id }, h('a', { class: 'row srow', href: '#/s/' + encodeURIComponent(s.id) },
      h('span', { class: 'grow' }, h('span', { class: 'nm' }, h('span', { text: s.name }), ' ', s.chip ? h('span', { class: 'pill ' + s.chip.cls, text: s.chip.text }) : null), h('div', { class: 'sub', text: `${s.code ? s.code + ', ' : ''}${s.s.n ? `${many(s.s.n, 'trade')}, ${s.s.wins} won` : 'no trades yet'}` })),
      h('span', { style: 'text-align:right' }, h('span', { class: 'nm ' + cls(Math.round(s.s.net)), text: s.s.n ? sinr(s.s.net) : '—' }), s.s.n ? h('div', { class: 'sub', text: `${fr(s.s.avg)} average` }) : null), h('span', { class: 'full' }, track(s.sc.n)), h('span', { class: 'full sub', text: s.killed ? `Switched off ${dshort(s.killed.date)}: ${s.killed.reason}` : s.v.text }))))));
    if (old && !calm()) for (const l of host.querySelectorAll('li')) { const d = old.get(l.dataset.id) - l.getBoundingClientRect().top; if (d) l.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
  };
  draw(true);
  return { stage: [h('div', { class: 'status', text: 'Road to going live' }), h('div', { class: 'sum mid' }, String(M.s.n), h('small', { text: M.s.n === 1 ? 'trade' : 'trades' })), h('div', { class: 'cap', text: `${ran} of ${M.setups.length} strategies have traded. Each one is checked after 30 trades, and again after 100 before it can go live. Before that, results are mostly luck.` }), gateMap(M)],
    body: [h('section', null, host), commonRules()] };
}
function rulesCard(st) {
  const d = st.doc; if (!d) return h('section', null, h('div', { class: 'soft', text: 'Rule details are not in the repo yet (docs/strategies.json).' }));
  const dl = h('dl', { class: 'dl read' }), row = (k, v) => { if (v) dl.append(h('dt', { text: k }), h('dd', { text: v })); };
  row('Direction', d.direction + (d.experimental ? ', experimental at half size' : '')); row('Stocks', d.picks); row('Entry', d.entry); row('Stop', d.stop); row('Target', d.target); row('Exit', d.exit); row('Weak spot', d.watch);
  return h('section', null, head('How it works'), h('p', { class: 'note', style: 'margin:0', text: d.idea }), dl, h('details', { class: 'fold', 'data-k': 'set' + st.id }, h('summary', { text: `Exact settings, version ${st.version}` }),
    h('dl', { class: 'dl', style: 'margin:0 0 14px;max-width:460px' }, Object.entries(d.settings || {}).flatMap(([k, v]) => [h('dt', { text: k.replace(/_/g, ' ') }), h('dd', { text: String(typeof v === 'number' ? +v.toFixed(3) : v) })]))), commonRules(true));
}
function commonRules(inner) {
  const c = (DOC.data || {}).common; if (!c) return null;
  const d = h('details', { class: 'fold', 'data-k': 'common' }, h('summary', { text: 'Rules that apply to every strategy' }), h('dl', { class: 'dl read', style: 'margin:0 0 10px' }, [['risk', 'Position size'], ['limits', 'Limits'], ['costs', 'Charges'], ['timing', 'Timing'], ['orders', 'Orders'], ['kill', 'Kill rules']].filter(([k]) => c[k]).flatMap(([k, l]) => [h('dt', { text: l }), h('dd', { text: c[k] })])));
  return inner ? d : h('section', null, d);
}
function dotPlot(ts, M) {        // every trade as a block, stacked by its result in R
  const read = h('div', { class: 'small soft', style: 'min-height:21px;margin-top:6px' }), rest = () => { read.textContent = 'Each block is a trade. 1R is the amount risked on it.'; }, step = .25, lo = -2, hi = 4, n = (hi - lo) / step, cols = Array.from({ length: n }, () => []);
  for (const t of [...ts].sort((a, b) => a.r - b.r)) cols[clamp(Math.floor((t.r - lo) / step + 1e-9), 0, n - 1)].push(t);
  const box = plot(w => {
    const cw = w / n, most = Math.max(4, ...cols.map(c => c.length)), bh = clamp(150 / most, 2, 13), H = most * bh + 30, y0 = H - 24, g = sv('svg', { viewBox: `0 0 ${w} ${H}`, height: H, width: '100%', style: 'display:block', role: 'img', 'aria-label': 'Trades by result in R' });
    cols.forEach((c, i) => c.forEach((t, k) => { const win = t.r > 0, o = bh > 5, e = sv('rect', { class: 'bar', x: i * cw + 1.5, y: y0 - (k + 1) * bh + (o ? 1 : .3), width: cw - 3, height: bh - (o ? 2 : .6), rx: o ? 2.5 : 0, fill: win ? 'var(--gain)' : o ? 'var(--loss-wash)' : 'var(--loss)', stroke: o && !win ? 'var(--loss)' : 'none', 'stroke-width': 1.2 });
      e.addEventListener('pointerenter', () => { e.setAttribute('opacity', .6); read.textContent = `${t.symbol}, ${dshort(t.date)}, ${fr(t.r)}, ${sinr(t.net)}`; }); e.addEventListener('pointerleave', () => { e.removeAttribute('opacity'); rest(); }); e.addEventListener('click', () => openTrade(t, [...ts].sort((a, b) => b.r - a.r))); g.append(e); }));
    g.append(sv('line', { x1: 0, x2: w, y1: y0, y2: y0, stroke: 'var(--line)' }), sv('line', { x1: -lo / step * cw, x2: -lo / step * cw, y1: 4, y2: y0, stroke: 'var(--soft)', 'stroke-width': 1.5 }));
    for (let v = lo; v <= hi; v++) g.append(sv('text', { x: (v - lo) / step * cw, y: H - 6, 'text-anchor': v === lo ? 'start' : v === hi ? 'end' : 'middle' }, v ? sgn(v) + Math.abs(v) + 'R' : '0'));
    return g;
  });
  rest(); return h('div', null, box, read);
}
function exits(ts) {
  const g = new Map(); for (const t of ts) { const k = exitName(t.exitReason); if (!g.has(k)) g.set(k, []); g.get(k).push(t); }
  return h('ul', { class: 'rows' }, [...g].sort((a, b) => b[1].length - a[1].length).map(([k, a]) => { const s = stats(a); return h('li', null, h('div', { class: 'row trow wide' }, h('span', { class: 'grow' }, h('span', { class: 'nm', text: k }), h('div', { class: 'sub', text: `${many(s.n, 'trade')}, ${fr(s.avg)} on average` })), rbar(s.avg), h('span', { class: 'amt ' + cls(Math.round(s.net)), text: sinr(s.net) }))); }));
}
function vStrategy(M, id) {
  const st = M.setups.find(x => x.id === id); if (!st) return { stage: [h('div', { class: 'status' }, h('a', { href: '#/strategies', text: 'All strategies' })), h('div', { class: 'sum mid', text: 'Not found' })], body: [] };
  const s = st.s, ts = [...st.trades].sort((a, b) => a.key < b.key ? -1 : 1); let c = 0, line = null;
  if (ts.length) line = lineView([{ x: 'Start', y: 0, say: 'before the first trade' }].concat(ts.map((t, i) => ({ x: dshort(t.date), y: c += t.net, t, say: `after trade ${i + 1}, ${t.symbol} on ${dshort(t.date)}, ${sinr(t.net)}` }))), { fmt: sinr, base: 0, label: `Running profit for ${st.name}`, onpick: p => { if (p.t) openTrade(p.t, ts); } });
  return { stage: [h('div', { class: 'status' }, h('a', { href: '#/strategies', text: 'All strategies' })), h('h2', { style: 'font-size:28px;margin-bottom:14px', text: strat(st.id) }), h('div', { class: 'sum mid ' + cls(Math.round(s.net)), text: sinr(s.net) }),
    h('div', { class: 'cap' }, s.n ? `${ofCap(s.net, M.capital)} of capital. ` : null, st.chip ? [h('span', { class: 'pill ' + st.chip.cls, text: st.chip.text }), ' '] : null, st.killed ? `Switched off on ${dlong(st.killed.date)} after ${st.killed.n} trades (${fr(st.killed.avg_r)} on average): ${st.killed.reason}` : (s.n ? `${many(s.n, 'trade')}, ${s.wins} won. ` : 'No trades yet. ') + `Version ${st.version}: ${st.v.text}.`), line ? [h('div', { class: 'plot' }, line.box), line.out] : null],
    body: [s.n ? h('section', null, facts([['Average trade', fr(s.avg), cls(s.avg)], ['Average win', fr(s.avgWin)], ['Average loss', fr(s.avgLoss)], ['Won for each ₹1 lost', pfText(s.pf)], ['Planned reward', s.avgRR != null ? `${s.avgRR.toFixed(1)} to 1` : '—'], ['Time held', s.avgHold != null ? span(s.avgHold) : '—'], ['Charges', inr(s.costs)]])) : null,
      rulesCard(st), ts.length ? h('div', { class: 'two even' }, h('section', null, head('Results'), dotPlot(ts, M)), h('section', null, head('How trades ended'), exits(ts))) : null,
      tradeSection(ts, 'Trades', 'No trades for this strategy yet.', { setup: false }), st.shadow.length ? h('section', null, h('details', { class: 'fold', 'data-k': 'ss' + id }, h('summary', { text: `${many(st.shadow.length, 'skipped signal')}, ${sinr(sum(st.shadow, t => t.net))} if they had been traded` }), h('div', { style: 'padding-bottom:14px' }, rows(st.shadow, '', { setup: false })))) : null] };
}

/* ---------- skipped signals: did the filters help? ---------- */
function vSkipped(M) {
  const all = M.shadow, taken = M.signals.filter(x => x.status === 'taken').length, num = h('div', { class: 'sum mid' }), cap = h('div', { class: 'cap' }), bars = h('div'), list = h('div'), first = 10;
  if (!all.some(t => t.why === S.why)) S.why = ''; if (!all.some(t => t.date === S.skday)) S.skday = '';
  const day = t => !S.skday || t.date === S.skday, why = t => !S.why || t.why === S.why;
  const bar = (v, top) => sv('svg', { viewBox: '0 0 1000 12', height: 12, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, sv('rect', { x: 0, y: 5, width: 1000, height: 2, fill: 'var(--line)' }),
    sv('rect', { x: v < 0 ? 500 - Math.abs(v) / top * 498 : 500, y: 1, width: Math.max(3, Math.abs(v) / top * 498), height: 10, fill: v > 0 ? 'var(--gain)' : 'var(--loss-wash)', stroke: v > 0 ? 'none' : 'var(--loss)', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }), sv('rect', { x: 498.5, y: 0, width: 3, height: 12, fill: 'var(--soft)' }));
  const draw = () => {   // the two breakdowns filter each other: pick a date, then see the reasons on that date
    const byDate = S.skby === 'date', field = byDate ? 'date' : 'why', key = byDate ? 'skday' : 'why', g = new Map();
    for (const t of all.filter(byDate ? why : day)) { if (!g.has(t[field])) g.set(t[field], []); g.get(t[field]).push(t); }
    const groups = [...g].map(([k, a]) => ({ k, s: stats(a) })).sort((a, b) => byDate ? (a.k < b.k ? 1 : -1) : Math.abs(b.s.net) - Math.abs(a.s.net)), top = Math.max(1, ...groups.map(x => Math.abs(x.s.net)));
    const shown = byDate && !S.skmore ? groups.filter((x, i) => i < first || x.k === S.skday) : groups, picked = all.filter(t => day(t) && why(t)), net = sum(picked, t => t.net), some = S.skday || S.why;
    roll(num, net, sinr); num.className = 'sum mid ' + cls(Math.round(net));
    cap.textContent = `is what ${some ? many(picked.length, 'skipped signal') : 'the skipped signals'}${S.skday ? ' on ' + dayName(S.skday) : ''} would have made on paper, after charges${S.why ? `. Reason: ${S.why.toLowerCase()}` : ''}. ${some ? '' : net < 0 ? 'Skipping them has helped so far.' : 'Skipping them has cost money so far.'}`;
    bars.replaceChildren(h('div', { class: 'ctl', style: 'margin-bottom:12px' }, seg([['date', 'By date'], ['why', 'By reason']], S.skby, v => { S.skby = v; draw(); }, 'Group by'), some ? h('button', { type: 'button', class: 'btn', text: 'Show all', onclick: () => { S.skday = S.why = ''; draw(); } }) : null),
      h('ul', { class: 'rows' }, shown.map(x => h('li', null, h('button', { type: 'button', class: 'row srow', 'aria-pressed': String(S[key] === x.k), style: S[key] && S[key] !== x.k ? 'opacity:.45' : null, onclick: () => { S[key] = S[key] === x.k ? '' : x.k; draw(); } },
        h('span', { class: 'grow' }, h('span', { class: 'nm' }, h('span', { text: byDate ? dayName(x.k) : x.k })), h('div', { class: 'sub', text: `${many(x.s.n, 'signal')}, ${many(x.s.wins, 'winner')}, ${fr(x.s.avg)} avg` })), h('span', { class: 'amt ' + cls(Math.round(x.s.net)), text: sinr(x.s.net) }), h('span', { class: 'full' }, bar(x.s.net, top)))))),
      shown.length < groups.length ? h('button', { type: 'button', class: 'btn', style: 'margin-top:12px', text: `Show ${many(groups.length - shown.length, 'earlier date')}`, onclick: () => { S.skmore = true; draw(); } }) : '',
      h('div', { class: 'small soft', style: 'margin-top:10px', text: `Tap a ${byDate ? 'date' : 'reason'} to see its signals.` }));
    list.replaceChildren(tradeSection(picked, S.skday ? `Skipped on ${dayName(S.skday)}` : S.why || 'Every skipped signal', 'Nothing skipped yet.', S.skday ? { day: false } : { day: false, byDay: true }));
  };
  if (all.length) draw(); else { num.textContent = 'None yet'; cap.textContent = 'Skipped signals are followed on paper, to see what they would have done.'; }
  const lost = M.signals.filter(x => x.status !== 'taken' && !all.some(t => t.date === x.date && t.symbol.includes(x.symbol) && t.setup === x.setup));
  return { stage: [h('div', { class: 'status', text: `${many(M.signals.length, 'signal')} so far: ${taken} traded, ${M.signals.length - taken} skipped` }), num, cap, all.length ? h('div', { style: 'margin-top:20px' }, bars) : null],
    body: [all.length ? list : null, lost.length ? h('section', null, h('details', { class: 'fold', 'data-k': 'lost' }, h('summary', { text: `${many(lost.length, 'more signal')} skipped without a paper result` }), h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['When', 'Stock', 'Side', 'Why'].map(x => h('th', { text: x })))), h('tbody', null, [...lost].reverse().slice(0, 200).map(x => h('tr', null, h('td', { text: `${dshort(x.date)}, ${clock(mins(x.time))}` }), h('td', { text: x.symbol }), h('td', { text: sideName(x) }), h('td', { text: x.detail }))))))) ) : null] };
}

/* ---------- logs ---------- */
function vLogs(M) {
  const re = /^engine_\d{4}-\d\d-\d\d\.log$/, engine = M.logs.filter(l => re.test(l.name)).sort((a, b) => a.name < b.name ? 1 : -1), others = M.logs.filter(l => !re.test(l.name));
  const row = (href, name, sub, live) => h('li', null, h('a', { class: 'row srow', href }, h('span', { class: 'nm' }, live ? h('span', { class: 'dot on', style: 'display:inline-block;margin-right:8px;transform:none' }) : null, h('span', { text: name })), h('span', { class: 'soft small', text: sub || '' }))), kb = l => l.size ? `${Math.max(1, Math.round(l.size / 1024))} KB` : '';
  return { stage: [h('div', { class: 'status', text: 'Server' }), h('div', { class: 'sum mid', text: 'Logs' }), h('div', { class: 'cap', text: 'What the server did, line by line. Passwords and keys are masked before anything reaches this page.' })],
    body: [h('section', null, h('ul', { class: 'rows' }, M.tail && isToday(M) ? row('#/log/__live__', 'Today, live', 'last 400 lines', true) : null, engine.map(l => row('#/log/' + encodeURIComponent(l.name), dayName(l.name.slice(7, 17)), kb(l))), others.map(l => row('#/log/' + encodeURIComponent(l.name), l.name === 'cron.log' ? 'Server schedule' : l.name, kb(l)))), M.logs.length ? null : h('div', { class: 'empty', text: 'Logs appear after the first session.' })),
      M.review ? h('section', null, h('details', { class: 'fold', 'data-k': 'review' }, h('summary', { text: 'Latest automatic review' }), h('pre', { class: 'log', style: 'margin-bottom:14px', text: M.review }))) : null] };
}
async function vLog(M, name) {
  const l = name === '__live__' ? { path: null } : M.logs.find(x => x.name === name), back = h('div', { class: 'status' }, h('a', { href: '#/logs', text: 'All logs' })), day = (name.match(/\d{4}-\d\d-\d\d/) || [])[0];
  if (!l) return { stage: [back, h('div', { class: 'sum mid', text: 'Not found' })], body: [] };
  const text = (name === '__live__' ? M.tail : await S.src.text(l.path)) || '', lines = text.split('\n').filter(Boolean), pre = h('pre', { class: 'log', tabindex: 0 }), cnt = h('span'), keyRe = /ENTRY|CLOSED|PAIR|WARNING|ERROR|CRITICAL|FLATTEN|NEWS|BLOCK DEAL|summary|halt/i;
  const draw = () => {
    const q = S.logq.toLowerCase(), sel = lines.filter(x => (!q || x.toLowerCase().includes(q)) && (!S.logkey || keyRe.test(x)));
    pre.replaceChildren(...sel.slice(-4000).map(x => h('span', { class: /ERROR|CRITICAL/.test(x) ? 'e' : /WARNING/.test(x) ? 'w' : /ENTRY|CLOSED|PAIR/.test(x) ? 't' : '', text: x }))); cnt.textContent = `${sel.length} of ${lines.length} lines${sel.length > 4000 ? ', last 4000 shown' : ''}`;
    ctl.replaceChildren(input, seg([[false, 'Everything'], [true, 'Trades and warnings']], S.logkey, v => { S.logkey = v; draw(); }, 'Lines'));
  };
  const input = h('input', { type: 'search', class: 'find', placeholder: 'Search the log', 'aria-label': 'Search the log', value: S.logq, oninput: e => { S.logq = e.target.value; const p = input.selectionStart; draw(); input.focus(); input.setSelectionRange(p, p); } }), ctl = h('div', { class: 'ctl' }); draw();
  return { stage: [back, h('div', { class: 'sum mid', text: name === '__live__' ? 'Today, live' : day ? dayName(day) : name === 'cron.log' ? 'Server schedule' : name }), h('div', { class: 'cap' }, cnt)], body: [h('section', null, ctl, pre)] };
}

function openTrade(t, list) {
  const dl = h('dl', { class: 'dl' }), add = (k, v, c) => dl.append(h('dt', { text: k }), h('dd', { class: c || '' }, v)), i = list.indexOf(t), hop = d => openTrade(list[i + d], list), link = (hash, text) => h('a', { href: hash, text, onclick: e => { e.preventDefault(); leave(hash); } });
  if (t.would) add('Skipped because', t.skip || t.why);
  add('Strategy', link('#/s/' + encodeURIComponent(t.setup), strat(t.setup)));
  if (!t.legs) {
    add('Entry', `${px(t.entry)} at ${clock(t.a)}`); if (t.open) add('Price now', px(t.last)); else add('Exit', `${px(t.exit)} at ${clock(t.b)}`);
    if (t.stopPct != null) add('Stop distance', t.stopPct.toFixed(2) + '%'); if (t.rr != null) add('Planned reward', `${t.rr.toFixed(1)} to 1`);
    add('Size', `${many(t.qty, 'share').replace(/^\d+/, qty(t.qty))}, ${inr((t.entry || 0) * (t.qty || 0))}`); if (t.slip) add('Slippage at entry', `${px(Math.abs(t.slip))} a share ${t.slip > 0 ? 'worse' : 'better'}`);
  } else add('Time', `${clock(t.a)} to ${clock(t.b)}`);
  if (!t.open) { add('How it ended', exitName(t.exitReason)); if (t.hold != null) add('Held for', span(t.hold)); }
  add('Amount at risk', inr(t.risk)); if (!t.open) { add('Before charges', sinr(t.gross), cls(Math.round(t.gross))); add('Charges', inr(t.costs)); } if (t.reason) add('Signal', t.reason);
  const legs = t.legs ? h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['Leg', 'Side'].map(x => h('th', { text: x })), ['Entry', 'Exit', 'Result'].map(x => h('th', { class: 'n', text: x })))), h('tbody', null, t.legs.map(l => h('tr', null, h('td', { text: l.symbol }), h('td', { text: sideName(l) }), h('td', { class: 'n', text: px(l.entry) }), h('td', { class: 'n', text: px(l.exit) }), h('td', { class: 'n ' + cls(l.net), text: sinr(l.net) })))))) : null;
  const verb = t.net > 0 ? (t.open ? 'up' : t.would ? 'would have gained' : 'gained') : (t.open ? 'down' : t.would ? 'would have lost' : 'lost');
  sheet(t.symbol, `${sideName(t)}, ${dayName(t.date)}${t.would ? ', skipped' : ''}`, h('div', null, h('div', { class: 'big ' + cls(Math.round(t.net)), text: sinr(t.net) }), h('div', { class: 'soft', text: `${fr(t.r)}, ${verb} ${Math.abs(t.r).toFixed(2)} times the amount at risk` }), h('div', { style: 'margin-top:20px' }, ladder(t), legs), dl,
    /^#\/(day|today)/.test(location.hash) || t.open ? null : h('p', { style: 'margin:16px 0 0' }, link('#/day/' + t.date, 'Open that session')),
    list.length > 1 ? h('div', { class: 'pager' }, h('button', { type: 'button', class: 'btn', disabled: i <= 0, onclick: () => hop(-1) }, icon('left'), 'Previous'), h('button', { type: 'button', class: 'btn', disabled: i >= list.length - 1, onclick: () => hop(1) }, 'Next', icon('right'))) : null));
}

async function fetchRaw(src, refs) {
  const main = refs.main || src.ref, live = refs.live, T = (p, r = main) => src.text(p, r);
  const [stMain, stLive] = await Promise.all([T('journal/status.json'), live ? T('journal/status.json', live) : null]);
  const upd = t => (json(t) || {}).updated || '', useLive = !!(live && stLive && upd(stLive) >= upd(stMain)), J = useLive ? live : main;
  const [settings, tuning, sectors, trades, shadow, signals, kill, review, logs, commit, doc, tail] = await Promise.all([
    T('config/settings.yaml'), T('config/tuning.yaml'), T('config/sectors.yaml'), T('journal/trades.csv', J), T('journal/shadow_trades.csv', J), T('journal/signals.csv', J),
    T('journal/kill_state.json', J), T('journal/latest_review.md'), src.list('logs', main).catch(() => []), src.lastCommit(), T('docs/strategies.json'), useLive ? T('journal/log_tail.txt', live) : null]), curves = await T('journal/pnl_curve.json', J) || (useLive ? await T('journal/pnl_curve.json') : null);
  return { curves, settings, tuning, sectors, trades, shadow, signals, kill, status: useLive ? stLive : stMain, review, logs, commit, doc, tail, refs, fromLive: useLive };
}

/* ---------- what this book hands to the shared pages ---------- */
const RR = [[1.5, 'Under 1.5'], [2.05, '1.5 to 2'], [3.05, '2 to 3'], [Infinity, 'Over 3']], VIXES = [[12, 'Below 12'], [14, '12 to 14'], [17, '14 to 17'], [Infinity, 'Above 17']], step = (list, v) => v == null ? null : list.find(x => v < x[0])[1];
const APP = { ...INDIA, id: 'cash', branch: 'live', probe: 'journal/status.json', demo: demoFiles,
  tabs: [['', 'Overview'], ['today', 'Today'], ['detailed', 'Detailed'], ['strategies', 'Strategies'], ['sides', 'Long & short'], ['risk', 'Risk'], ['wins', 'Wins vs losses'], ['compare', 'Compare'], ['behaviour', 'Market behavior'], ['calendar', 'Calendar'], ['skipped', 'Skipped'], ['market', 'Stocks']],
  views: { today: vToday, day: vToday, strategies: vStrategies, s: vStrategy, skipped: vSkipped, market: vMarket, logs: vLogs, log: vLog }, home: { day: 'today', s: 'strategies', log: 'logs' },
  load: async (src, refs) => { S.raw = await fetchRaw(src, refs); return build(S.raw, S.mode); }, status: statusLine, ago: M => agoText(M.status),
  tag(M, el) {
    if (M.modes.length > 1) { const s = h('select', { 'aria-label': 'Paper or live', style: 'min-height:0;padding:0;background:none;border:0', onchange: () => { S.mode = s.value; S.M = build(S.raw, S.mode); render(); } }, M.modes.map(x => h('option', { value: x, text: x === 'live' ? 'Live money' : 'Paper' }))); s.value = M.mode; el.append(s); } else el.textContent = M.mode === 'live' ? 'Live money' : 'Paper';
    el.classList.toggle('live', M.mode === 'live');
  },
  foot(M) { const w = M.commit ? new Date(M.commit.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''; return `${w ? `Last saved by the server ${w}. ` : ''}${M.fromLive ? 'Trades and positions come from the live feed, about a minute behind. ' : ''}Times are Indian time.`; },
  trades: M => M.shape ??= M.trades.map(t => ({ d: t.date, a: t.a, dur: t.hold, sym: t.symbol, strat: t.setup, side: t.side, gross: t.gross, costs: t.costs, net: t.net, r: t.r, exit: exitName(t.exitReason), raw: t })),
  capital: M => M.capital, overall: M => M.now - M.capital, day: d => '#/day/' + d, none: M => 'The numbers fill in as soon as the first trade closes. Open positions and today’s chart are on the Today page.',
  dim: { one: 'Strategy', many: 'strategies', name: id => strat(id), short: id => setupName(id).code || setupName(id).name, go: id => '#/s/' + encodeURIComponent(id) },
  sym: { one: 'Stock', many: 'Stocks' }, symGroup: { name: 'Sector', of: (t, M) => { const s = t.raw.legs ? t.raw.legs[0].symbol : t.sym, g = Object.entries(M.sectors).find(([, m]) => m.includes(s)); return g ? indexName(g[0]) : 'Other'; } },
  sides: { one: 'Side', all: 'Long and short', vs: 'Long vs short', keys: [['LONG', 'Long', 'act'], ['SHORT', 'Short', 'pink'], ['PAIR', 'Pairs', 'amber', 'maybe']],
    bucket: { title: 'Planned reward-to-risk', sub: 'Target distance divided by stop distance, fixed at entry', pin: 'Reward to 1 of risk', noun: 'Planned reward', order: [...RR.map(x => x[1]), 'No fixed target'], of: t => t.raw.legs || t.raw.rr == null ? 'No fixed target' : step(RR, t.raw.rr) } },
  dur: span, durs: [[15, 'Up to 15 min'], [30, '15 to 30 min'], [60, '30 to 60 min'], [120, '1 to 2 hours'], [Infinity, 'Over 2 hours']], intraday: true,
  behave: [{ title: 'India VIX at entry', sub: 'How nervous the market was when the trade began', pin: 'India VIX', noun: 'VIX at entry', order: VIXES.map(x => x[1]), of: t => step(VIXES, t.raw.legs ? t.raw.legs[0].vix : t.raw.vix) }],
  goals(M) { const s = [...M.setups].filter(x => x.enabled).sort((a, b) => b.sc.n - a.sc.n)[0]; return s && s.sc.n ? [['Closest to the go-live check', `${s.sc.n} / ${GATE.live}`, s.sc.n / GATE.live, strat(s.id)]] : []; },
  openNow: M => M.open.map(t => ({ sym: t.symbol, strat: t.setup, side: t.side, entry: t.entry, last: t.last, r: t.r, net: t.net, raw: t })),
  known: M => M.trades.concat(M.open), toast: t => t.open ? `Opened ${sideName(t).toLowerCase()} ${t.symbol}` : `${t.symbol} closed, ${sinr(t.net)}`,
  busy: () => !!(S.session && (S.session.playing || S.session.drag)), leave() { if (S.session) { S.session.stop(); S.session = null; } } };
