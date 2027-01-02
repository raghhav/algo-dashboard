/* ---------- small helpers (all data goes in as text, never as HTML) ---------- */
const $ = s => document.querySelector(s);
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
}
const SVGNS = 'http://www.w3.org/2000/svg';
function sv(tag, attrs, ...kids) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) e.setAttribute(k, v);
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
}
const num = v => (v === '' || v == null || isNaN(+v)) ? null : +v;
const sum = (a, f = x => x) => a.reduce((s, x) => s + f(x), 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sgn = n => n > 0 ? '+' : n < 0 ? '−' : '';
const cls = n => n > 0 ? 'up' : n < 0 ? 'down' : '';
const fr = n => n == null || isNaN(n) ? '—' : sgn(+n.toFixed(2)) + Math.abs(n).toFixed(2) + (APP.unit || 'R');
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dshort = d => { if (!d) return ''; const [, m, dd] = d.split('-'); return `${+dd} ${MON[+m - 1]}`; };
const dlong = d => d ? `${dshort(d)} ${d.slice(0, 4)}` : '';
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const json = t => { try { return t ? JSON.parse(t) : null; } catch { return null; } };
/* ---------- data sources ---------- */
class AuthError extends Error {}
const API = 'https://api.github.com';
class GitHubSource {
  constructor(repo, token, ref = 'main') { this.repo = repo; this.token = token; this.ref = ref; }
  headers(raw) { return { Authorization: `Bearer ${this.token}`, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }; }
  async get(url, raw) {
    let r;
    try { r = await fetch(url, { headers: this.headers(raw), cache: 'no-store' }); }
    catch { throw new Error('Could not reach GitHub. Check your internet connection.'); }
    if (r.status === 401) throw new AuthError('GitHub rejected the token. It may have expired or been deleted. Make a new one and enter it again.');
    if (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0') throw new Error('GitHub rate limit reached. Try again in a few minutes.');
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`GitHub answered ${r.status}.`);
    return raw ? r.text() : r.json();
  }
  path(p, ref) { return `${API}/repos/${this.repo}/contents/${p.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(ref || this.ref)}`; }
  text(p, ref) { return this.get(this.path(p, ref), true); }
  async refs() {   // one request; unchanged answers (304) don't count against GitHub's limit
    const hd = this.headers(false); if (this.etag) hd['If-None-Match'] = this.etag;
    let r;
    try { r = await fetch(`${API}/repos/${this.repo}/branches?per_page=100`, { headers: hd, cache: 'no-store' }); } catch { return this.lastRefs || null; }
    if (r.status === 304) return this.lastRefs;
    if (r.status === 401) throw new AuthError('GitHub rejected the token. It may have expired or been deleted. Make a new one and enter it again.');
    if (!r.ok) return this.lastRefs || null;
    this.etag = r.headers.get('ETag');
    const j = await r.json();
    this.lastRefs = Object.fromEntries((Array.isArray(j) ? j : []).map(x => [x.name, x.commit.sha]));
    return this.lastRefs;
  }
  async list(p, ref) { const j = await this.get(this.path(p, ref), false); return Array.isArray(j) ? j.filter(x => x.type === 'file').map(x => ({ name: x.name, path: x.path, size: x.size })) : []; }
  async check() {
    const j = await this.get(`${API}/repos/${this.repo}`, false);
    if (!j) throw new AuthError(`This token can't see ${this.repo}. When making the token, choose "Only select repositories", pick ${this.repo.split('/')[1]}, and set Contents to Read-only.`);
    if (j.default_branch) this.ref = j.default_branch;
  }
  async lastCommit() {
    const j = await this.get(`${API}/repos/${this.repo}/commits?per_page=1&sha=${this.ref}`, false).catch(() => null);
    return Array.isArray(j) && j[0] ? { date: j[0].commit.committer.date, message: j[0].commit.message } : null;
  }
}
class MemorySource {
  constructor(files, commit) { this.files = files; this.commit = commit; }
  async text(p) { return this.files[p] ?? null; }
  async refs() { return { main: 'main' }; }
  async list(p) { return Object.keys(this.files).filter(k => k.startsWith(p + '/')).map(k => ({ name: k.slice(p.length + 1), path: k })); }
  async check() {}
  async lastCommit() { return this.commit; }
}

class LocalSource { /* for testing: reads a folder served next to the page; logs/index.json lists the logs, and live/ holds the files of the live branch */
  constructor(base, branch, probe) { this.base = base.replace(/\/?$/, '/'); this.branch = branch; this.probe = probe; }
  async text(p, ref) { const r = await fetch(this.base + (ref && ref.startsWith('live') ? 'live/' : '') + p, { cache: 'no-store' }); return r.ok ? r.text() : null; }
  async refs() { const t = await this.text(this.probe, 'live'); return t ? { main: 'main', [this.branch]: 'live' + t.length + t.slice(0, 60) } : { main: 'main' }; }
  async list(p) { const t = await this.text(p + '/index.json'); return (json(t) || []).map(n => ({ name: n, path: `${p}/${n}` })); }
  async check() {}
  async lastCommit() { return null; }
}

const P = { night: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z', ok: 'M4 12.5l5 5L20 6.5', warn: 'M12 4v10M12 18.5v.5', moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5', download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  today: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5', market: 'M5 20v-6M10 20V9M15 20V4M20 20v-9', strategies: 'M4 7h10M4 12h16M4 17h7', history: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4', skipped: 'M4 5h16l-6 8v6l-4-2v-4z', logs: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h4',
  refresh: 'M20 11a8 8 0 1 0-2 6M20 5v6h-6', theme: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18', gear: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 6v4M9 14v4', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18', play: 'M7 4l13 8-13 8z', pause: 'M7 5v14M17 5v14' };
const icon = (n, fill) => sv('svg', { viewBox: '0 0 24 24', fill: fill ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': n === 'pause' ? 4 : 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, sv('path', { d: P[n] }));
const go = hash => { location.hash = hash; };
const seg = (opts, val, on, label) => h('div', { class: 'seg', role: 'group', 'aria-label': label }, opts.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === val), text: t, onclick: () => on(v) })));
const facts = list => h('dl', { class: 'facts' }, list.filter(Boolean).map(([t, v, c, s]) => h('div', null, h('dt', { text: t }), h('dd', { class: c || '' }, v, s ? h('small', { text: s }) : null))));
const head = (title, ...ctl) => h('div', { class: 'sh' }, h('h2', { text: title }), ctl.some(Boolean) ? h('div', { class: 'ctl' }, ctl) : null);
function roll(el, to, fmt) {     // a number moves to its new value
  const from = el._v; el._v = to; cancelAnimationFrame(el._f);
  if (from == null || to == null || calm() || Math.abs(to - from) < 1) { el.textContent = fmt(to); return; }
  const t0 = performance.now(), step = t => { const k = Math.min(1, (t - t0) / 420), e = 1 - (1 - k) ** 3; el.textContent = fmt(from + (to - from) * e); if (k < 1) el._f = requestAnimationFrame(step); };
  el._f = requestAnimationFrame(step);
}
function niceTicks(lo, hi, count = 4) {
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / count, mag = 10 ** Math.floor(Math.log10(raw)), e = raw / mag, step = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag, out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step / 1e6; v += step) out.push(+v.toFixed(6) || 0);
  return out;
}
function plot(draw) {            // a box that redraws its SVG when the width changes
  const box = h('div'); let w = 0;
  const run = () => { const n = box.clientWidth; if (n > 120 && Math.abs(n - w) > 1) { w = n; box.replaceChildren(draw(n)); } };
  box.redraw = () => { if (w) box.replaceChildren(draw(w)); };
  new ResizeObserver(run).observe(box);
  return box;
}
const at = (g, e, w, H) => { const r = g.getBoundingClientRect(); return [(e.clientX - r.left) * w / r.width, (e.clientY - r.top) * H / r.height]; };
const RMIN = -1.5, rx = (r, w) => { const top = APP.rmax || 3; return (clamp(r, RMIN, top) - RMIN) / (top - RMIN) * w; };
function rbar(r, w = 74) {       // the result in units of risk, from a zero line: filled when won, outlined when lost
  const z = rx(0, w), x = rx(r || 0, w), win = r > 0;
  return sv('svg', { viewBox: `0 0 ${w} 14`, 'aria-hidden': 'true' }, sv('line', { x1: z, x2: z, y1: 0, y2: 14, stroke: 'var(--line)', 'stroke-width': 1.5 }),
    sv('rect', { x: Math.min(z, x) + (win ? 1.5 : 0), y: 3, width: Math.max(4, Math.abs(x - z) - 1.5), height: 8, rx: 2.5, fill: win ? 'var(--gain)' : 'none', stroke: win ? 'none' : 'var(--loss)', 'stroke-width': 1.5 }));
}
/* ---------- sheet: details slide in over the page ---------- */
let sheetEl = null, lastFocus = null;
function sheet(title, sub, body) {
  const fresh = !sheetEl; if (fresh) { lastFocus = document.activeElement; history.pushState({ sheet: 1 }, ''); } else sheetEl.remove();
  const box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: -1 }, h('div', { class: 'grab' }), h('div', { class: 'hd' }, h('div', { class: 'grow' }, h('h2', { text: title }), h('div', { class: 'soft', text: sub })), h('button', { type: 'button', class: 'ico', 'aria-label': 'Close', onclick: () => history.back() }, icon('close'))), body);
  sheetEl = h('div', null, h('div', { class: 'veil', onclick: () => history.back() }), box); if (!fresh) sheetEl.querySelectorAll('.veil,.sheet').forEach(e => { e.style.animation = 'none'; });
  let y0 = null;   // drag down to close, on phones
  box.addEventListener('touchstart', e => { y0 = box.scrollTop <= 0 && innerWidth < 820 ? e.touches[0].clientY : null; }, { passive: true });
  box.addEventListener('touchmove', e => { if (y0 != null) { const d = e.touches[0].clientY - y0; box.style.transform = d > 0 ? `translateY(${d}px)` : ''; } }, { passive: true });
  box.addEventListener('touchend', e => { if (y0 != null && e.changedTouches[0].clientY - y0 > 90) history.back(); else box.style.transform = ''; });
  document.body.append(sheetEl); document.body.style.overflow = 'hidden'; box.focus({ preventScroll: true });
}
function closeSheet() { if (!sheetEl) return; sheetEl.remove(); sheetEl = null; document.body.style.overflow = ''; if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true }); }
const leave = hash => location.replace(hash);   // from a sheet to another page: takes the sheet's place in the back history
addEventListener('popstate', closeSheet);
addEventListener('keydown', e => {
  if (!sheetEl) return; if (e.key === 'Escape') history.back();
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const b = sheetEl.querySelectorAll('.pager .btn')[e.key === 'ArrowLeft' ? 0 : 1]; if (b && !b.disabled) b.click(); }
  if (e.key === 'Tab') { const f = [...sheetEl.querySelectorAll('button:not(:disabled),a')], a = document.activeElement; if (e.shiftKey && (a === f[0] || !f.includes(a))) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && a === f.at(-1)) { e.preventDefault(); f[0].focus(); } }
});

/* ---------- the live line: closed trades, plus the open ones at their price at that moment ---------- */
// cv: [[time, P&L]] as the server recorded it. trades: [{a, b, net}], b null while open. Gives [[time, P&L, true after a hole]], or null when nothing was recorded.
function liveLine(cv, trades, o, end, final, hole) {
  const ts = trades.filter(t => t.a != null && t.a < end).sort((x, y) => x.a - y.a), booked = t => sum(ts.filter(q => q.b != null && q.b <= t), q => q.net), into = t => Math.max(o, Math.min(end, t));
  if (!cv.length || !ts.length) return null;
  if (ts.every(t => t.b != null) && Math.abs(booked(Infinity) - final) > 1) return [[o, 0], ...cv.filter(p => p[0] > o && p[0] < end), [end, final]];   // the page has only some of this day's trades
  const spans = []; for (const t of ts) { const s = spans.at(-1), b = t.b ?? Infinity; if (s && t.a <= s[1]) s[1] = Math.max(s[1], b); else spans.push([t.a, b]); }
  const out = [[o, 0]];
  for (const [a, b] of spans) { const A = into(a), B = into(b); let p = A; out.push([A, booked(a)]); for (const [t, v] of cv) if (t > A && t < B) { out.push([t, v, t - p > hole]); p = t; } out.push([B, b === Infinity ? final : booked(b), B - p > hole]); }
  out.push([end, final]); return out;
}
function lineAt(pts, t) {   // null inside a hole
  let i = 0; while (i < pts.length - 1 && pts[i + 1][0] <= t) i++;
  const p = pts[i], q = pts[i + 1]; if (!q || t <= p[0]) return p[1]; return q[2] ? null : p[1] + (q[1] - p[1]) * (t - p[0]) / (q[0] - p[0]);
}
const linePath = (pts, x, y) => pts.map((p, i) => (i && !p[2] ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join('');
function areaPath(pts, x, y) { const runs = []; for (const p of pts) if (p[2] || !runs.length) runs.push([p]); else runs.at(-1).push(p); return runs.map(r => linePath(r.map(p => [p[0], p[1]]), x, y) + `L${x(r.at(-1)[0]).toFixed(1)} ${y(0)}L${x(r[0][0]).toFixed(1)} ${y(0)}Z`).join(''); }
const lineKey = (text, color) => h('span', null, h('b', { style: `height:0;border:0;border-top:2.5px solid var(--${color});border-radius:0` }), h('span', { text }));
function demoLine(trades, o, end, step) {   // sample data only: a made-up path from entry to exit for each trade
  const out = []; for (let t = o + step; t <= end; t += step) out.push([t, sum(trades, (q, i) => { const b = q.b ?? end; if (t <= q.a) return 0; if (t >= b) return q.net; const k = (t - q.a) / (b - q.a), u = (t - o) / step; return q.net * k + (Math.abs(q.net) + 60) * 1.5 * Math.sqrt(k * (1 - k)) * (Math.sin(u * .19 + q.a) * .6 + Math.sin(u * .47 + b) * .4); })]); return out;
}
