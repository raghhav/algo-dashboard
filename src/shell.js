/* ---------- the frame around every page: books, title, filters, tabs, loading ---------- */
const THEME = 'usalgo-theme', IN_KEY = 'algo-dashboard', KEY = APP.region === 'us' ? 'usalgo-dashboard' : IN_KEY;   // one token serves all pages, and so does the theme choice
const BOOKS = [['India', [['cash', 'Cash', ''], ['fno', 'F&O', 'fno/'], ['basket', 'Basket', 'basket/'], ['hft', 'HFT', 'hft/'], ['expiry', 'Expiry', 'expiry/'], ['highrisk', 'High risk', 'highrisk/'], ['overnight', 'Overnight', 'overnight/']]], ['US', [['us', 'Intraday', 'us/'], ['buzz', 'Buzz', 'us/buzz/']]]];
const UP = { cash: '', fno: '../', basket: '../', hft: '../', expiry: '../', highrisk: '../', overnight: '../', us: '../', buzz: '../../' }[APP.id];
const readKey = k => { try { return JSON.parse(localStorage.getItem(k) || sessionStorage.getItem(k) || '{}'); } catch { return {}; } }, loadCfg = () => readKey(KEY);
function saveCfg(c, persist) { try { (persist ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(c)); (persist ? sessionStorage : localStorage).removeItem(KEY); } catch { /* private mode */ } }
function clearCfg() { try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch { /* ignore */ } }
const savedToken = () => loadCfg().token || readKey(IN_KEY).token || '', repoName = () => APP.region === 'us' ? APP.repo : loadCfg().repo || APP.repo;

function vConnect(err) {
  const us = APP.region === 'us', cfg = loadCfg(), have = savedToken(), repo = h('input', { type: 'text', value: repoName(), autocomplete: 'off', spellcheck: 'false' }), tok = h('input', { type: 'password', placeholder: 'github_pat_…', autocomplete: 'off', spellcheck: 'false' }), keep = h('input', { type: 'checkbox', checked: true }), msg = h('div', { class: 'down', role: 'status' }, err || '');
  const connect = async () => {
    msg.className = 'soft'; msg.textContent = 'Checking…'; const src = new GitHubSource(us ? APP.repo : repo.value.trim(), tok.value.trim() || have);
    try { await src.check(); saveCfg(us ? { token: src.token } : { repo: src.repo, token: src.token }, keep.checked); S.src = src; S.demo = false; S.checked = true; S.M = null; history.replaceState(null, '', '#/'); await reload(true); } catch (e) { msg.className = 'down'; msg.textContent = e.message; }
  };
  const li = (...x) => h('li', null, ...x), link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener', text });
  return h('div', { class: 'grid g2' }, h('div', { class: 'card' }, h('h2', { text: 'Connect to your private repo' }), h('p', { class: 'soft', style: 'margin:8px 0 0', text: 'This page is public, but it holds no trades. It reads them from your private repo with a read-only token that stays in this browser. Nobody without the token sees anything.' }),
    h('div', { class: 'form' }, us ? null : h('label', null, 'Repo', repo), h('label', null, have ? 'Token (leave empty to use the one saved here)' : 'Read-only token', tok), h('label', { class: 'chk' }, keep, 'Remember on this device'),
      h('div', { class: 'ctl' }, h('button', { type: 'button', class: 'btn main', onclick: connect, text: 'Connect' }), h('button', { type: 'button', class: 'btn', onclick: startDemo, text: 'Show sample data' }), cfg.token ? h('button', { type: 'button', class: 'btn', onclick: () => { clearCfg(); location.hash = '#/connect'; location.reload(); }, text: 'Forget token' }) : null), msg)),
  h('div', { class: 'card' }, us ? [h('h2', { text: 'Easiest: reuse your Indian dashboard token' }), h('ol', null, li('Open ', link('https://github.com/settings/personal-access-tokens', 'GitHub fine-grained tokens'), ' and choose the token you made for the Indian dashboard.'), li('Click Edit, and under Repository access add usalgo next to intraday-algo.'), li('Leave Contents as Read-only, then click Update.'), li('Come back here and click Connect with the box empty.'))]
    : [h('h2', { text: 'Making the token, once per device' }), h('ol', null, li('Open ', link('https://github.com/settings/personal-access-tokens/new', 'GitHub’s new fine-grained token page'), '.'), li('Name it “dashboard” and choose the longest expiry offered.'), li('Under Repository access choose “Only select repositories”, then pick intraday-algo.'), li('Under Repository permissions set Contents to Read-only. Leave everything else as it is.'), li('Generate it, copy it, and paste it here. Don’t paste it anywhere else, including chats.'))]));
}

/* ---------- loading ---------- */
const KNOWN = new Set();
function toast(t, list) { const b = h('button', { type: 'button', class: 'toast', text: APP.toast(t), onclick: () => { b.remove(); openTrade(t, list); } }); $('#toasts').append(b); setTimeout(() => b.remove(), 6000); }
const busy = () => !!(sheetEl || tipEl && !tipEl.hidden || APP.busy && APP.busy()), refsOf = r => APP.region === 'us' ? r.live || '' : [r.main, r[APP.branch]].join(' ');
const problem = (title, text) => { $('#line').replaceChildren(h('div', { class: 'status', text: title })); $('#app').className = 'wrap'; $('#app').replaceChildren(h('div', { class: 'card full', style: 'margin-top:18px' }, h('h2', { text: title }), h('p', { class: 'soft', style: 'margin:6px 0 14px', text }), h('div', { class: 'ctl' }, h('button', { type: 'button', class: 'btn main', onclick: () => reload(true), text: 'Try again' }), h('a', { class: 'btn', href: '#/connect', text: 'Token settings' })))); };
async function reload(top, silent) {
  const btn = $('#refresh'); btn.classList.add('busy'); if (!S.M) header();
  try {
    if (!S.checked) { await S.src.check(); S.checked = true; }
    const refs = (await S.src.refs()) || {}, M = await APP.load(S.src, refs); S.refsKey = refsOf(refs);
    if (!M) { if (!silent || !S.M) problem('No data yet', APP.nodata || 'Nothing has been saved for this book yet.'); return; }
    const known = APP.known(M), news = KNOWN.size ? known.filter(t => !KNOWN.has(t.key)) : [];
    for (const t of known) KNOWN.add(t.key); KNOWN.add('seen'); S.fresh = new Set(news.map(t => t.key)); S.M = M;
    if (silent && busy()) S.stale = true; else await render(top);
    if (!S.demo) news.slice(-3).forEach(t => toast(t, news)); S.fresh = null;
  } catch (e) {
    if (e instanceof AuthError) { S.src = null; S.M = null; header(); own(vConnect(e.message)); }
    else if (!silent || !S.M) problem('Could not load the data', e.message);
    // on a silent refresh, keep showing the last good data; the next check retries
  } finally { setTimeout(() => btn.classList.remove('busy'), 350); }
}
function startDemo() { S.demo = true; S.src = APP.demo(); S.checked = true; S.M = null; history.replaceState(null, '', location.pathname + '?demo#/'); reload(true); }

/* ---------- header and pages ---------- */
const route = () => location.hash.replace(/^#\/?/, '').split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
const ALIAS = { history: '', trades: 'detailed', days: 'calendar', behavior: 'behaviour' };   // links to the old tabs
// The layout from before lives next to each page as old.html, and shows the page nearest to the one that is open.
const OLD_PAGES = ['s', 'day', 'night', 'log', 'logs', 'strategies', 'skipped', 'market', 'options', 'luck', 'draws', 'rules', 'crowd', 'health', 'connect'];
function layoutSwitch(r) {
  const old = () => { try { localStorage.setItem('algo-layout', 'old'); } catch { /* private mode */ } location.replace('old.html' + location.search + (OLD_PAGES.includes(r) ? location.hash : r && r in ANALYSIS ? '#/history' : '#/')); };
  return h('div', { class: 'seg lay', role: 'group', 'aria-label': 'Layout' }, h('span', { text: 'Layout' }), h('button', { type: 'button', 'aria-pressed': 'true', text: 'New' }), h('button', { type: 'button', 'aria-pressed': 'false', text: 'Old', onclick: old }));
}
// The whole book against the capital it started with, on every tab and whatever the filters say.
function overall(M) {
  const cap = APP.capital(M), v = APP.overall(M); if (!cap || v == null) return '';
  return h('div', { class: 'overall' }, h('b', { class: cls(Math.round(v)), text: ofCap(v, cap) }), ' overall ', h('span', { class: 'soft' }, `${MONEY.s(v)} on ${CAPITAL(cap)}`));
}
function header(r = ALIAS[route()[0]] ?? route()[0], M = S.M) {
  const on = (APP.home || {})[r] ?? r, tag = $('#tag'), analysis = !!M && r in ANALYSIS; tag.replaceChildren(); tag.className = 'tag'; const q = S.demo ? '?demo' : '';
  $('#books').replaceChildren(...BOOKS.flatMap(([c, l]) => [h('b', { text: c }), ...l.map(([id, t, to]) => h('a', { href: id === APP.id ? '#/' : (UP + to || './') + q, class: id === APP.id ? 'on' : '', 'aria-current': id === APP.id ? 'page' : null, text: t }))]));
  const mine = $('#books .on'); if (mine && mine.offsetLeft + mine.offsetWidth > $('#books').clientWidth) $('#books').scrollLeft = mine.offsetLeft - 40;
  if (S.demo) tag.textContent = 'Sample data'; else if (M) APP.tag(M, tag);
  $('#line').replaceChildren(M ? APP.status(M) : h('div', { class: 'status', text: S.src ? 'Loading…' : 'Not connected yet' }), M ? overall(M) : '');
  $('#chips').replaceChildren(...(analysis ? filters(M).filter(Boolean) : []));
  $('#acts').replaceChildren(...(!M ? [] : [APP.views.logs ? h('a', { class: 'btn', href: '#/logs', 'aria-current': on === 'logs' ? 'page' : null }, icon('logs'), 'Logs') : null, h('button', { type: 'button', class: 'btn', onclick: () => exportCSV(M) }, icon('download'), 'Export CSV')].filter(Boolean)), ...(APP.noOld ? [] : [layoutSwitch(r)]));
  const nav = $('#tabs'), was = nav.scrollLeft; nav.replaceChildren(...APP.tabs.map(([id, t]) => h('a', { href: '#/' + id, class: id === on ? 'on' : '', 'aria-current': id === on ? 'page' : null }, t, M && APP.alert && APP.alert(M, id) ? h('i', { title: 'Needs a look' }) : null))); nav.scrollLeft = was;
  const me = nav.querySelector('.on'); if (me && (me.offsetLeft < was || me.offsetLeft + me.offsetWidth > was + nav.clientWidth)) nav.scrollLeft = me.offsetLeft - 40;
}
const own = v => {   // loose text and lists of a page go into a card of their own
  const a = $('#app'), out = []; let box = null; a.className = 'wrap own';
  for (const e of [v].flat(3).filter(Boolean)) { if (e.tagName === 'SECTION' || /^(card|grid|two|pair|foot)\b/.test(e.className || '') || e.tagName === 'DIV' && e.querySelector(':scope > section')) { box = null; out.push(e); } else { if (!box) out.push(box = h('section')); box.append(e); } }
  a.replaceChildren(...out.map(e => e.tagName === 'SECTION' && e.children.length === 1 && e.firstChild.matches('p.more') ? e.firstChild : e));   // a lone link needs no card
};
let turn = 0;
async function render(top) {
  const me = ++turn, M = S.M; let [r, arg] = route(); r = ALIAS[r] ?? r; untip(); if (APP.leave) APP.leave(); S.stale = false;
  const f = document.activeElement, sig = e => e && e !== document.body ? [e.tagName, e.getAttribute('aria-label'), e.tagName === 'SELECT' ? '' : e.textContent].join('|') : '', key = sig(f), y = scrollY, folds = [...document.querySelectorAll('details[open][data-k]')].map(d => d.dataset.k);
  if (r === 'connect' || !M && !S.src) { header(r); return own(vConnect()); } if (!M) return reload(top);
  const foot = h('div', { class: 'foot', text: S.demo ? 'Sample data, not real trades.' : APP.foot(M) });
  if (r in ANALYSIS && !APP.views[r]) {
    header(r); const ts = picked(M), a = $('#app'); a.className = 'wrap'; a.replaceChildren(topBar(M, ts), ...ANALYSIS[r](M, ts).flat(3).filter(Boolean), foot);
  } else {
    if (!APP.views[r]) { history.replaceState(null, '', '#/'); return render(top); }
    const v = await APP.views[r](M, arg); if (me !== turn) return; header(r);
    own((Array.isArray(v) ? v : [h('section', { class: 'hero' }, v.stage), ...v.body]).concat(foot));
    for (const d of document.querySelectorAll('details[data-k]')) if (folds.includes(d.dataset.k)) d.open = true;
  }
  if (APP.entered) APP.entered(); scrollTo(0, top ? 0 : y);
  if (key && !f.isConnected) { const e = [...document.querySelectorAll('button,select,a,input')].find(x => sig(x) === key); if (e) e.focus({ preventScroll: true }); }
}
let seenHash = location.hash;
addEventListener('hashchange', () => { closeSheet(); if (S.scrub !== undefined) S.scrub = null; const tab = h => h.split('/')[1] || ''; const same = tab(seenHash) === tab(location.hash); seenHash = location.hash; render(!same || location.hash.split('/').length > 2); });
$('#refresh').addEventListener('click', () => { if (S.src) { lastCheck = Date.now(); reload(false, true); } });
function theme(t) { document.documentElement.dataset.theme = t; $('meta[name=theme-color]').content = t === 'light' ? '#EFEFEE' : '#000000'; for (const b of document.querySelectorAll('#themes button')) b.setAttribute('aria-pressed', String(b.dataset.t === t)); }
for (const b of document.querySelectorAll('#themes button')) b.addEventListener('click', () => { theme(b.dataset.t); try { localStorage.setItem(THEME, b.dataset.t); } catch { /* private mode */ } });
for (const a of document.querySelectorAll('[data-i]')) a.prepend(icon(a.dataset.i));
theme(document.documentElement.dataset.theme);
// Live: check for new data often while the market is open (every 2 min otherwise); reload only when it changed.
let lastCheck = Date.now(), touched = 0;
for (const e of ['focusin', 'input', 'change']) document.addEventListener(e, () => { touched = Date.now(); });
setInterval(async () => {
  const el = $('#ago'); if (el && S.M && APP.ago) el.textContent = APP.ago(S.M);
  if (S.stale && !busy()) render();
  if (!S.src || S.demo || document.hidden || !S.M && !S.refsKey) return;
  if (Date.now() - lastCheck < (APP.openHours() ? APP.every : 120) * 1000 || Date.now() - touched < 60e3 && /INPUT|SELECT/.test((document.activeElement || {}).tagName || '')) return;   // don't redraw while you are typing or choosing
  lastCheck = Date.now();
  try { const refs = await S.src.refs(); if (refs && refsOf(refs) !== S.refsKey) await reload(false, true); } catch (e) { if (e instanceof AuthError) reload(); }
}, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) lastCheck = 0; });
(function start() {
  const qs = new URLSearchParams(location.search);
  if (qs.has('demo')) { S.demo = true; S.src = APP.demo(); S.checked = true; return reload(true); }
  if (qs.get('local')) { S.src = new LocalSource(qs.get('local'), APP.branch, APP.probe); return reload(); }
  const token = savedToken(); if (token) { S.src = new GitHubSource(repoName(), token); return reload(); }
  render();
})();
