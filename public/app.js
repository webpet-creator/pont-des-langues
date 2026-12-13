/* ЯМ — Языковой мост : application du navigateur */
import { T } from './i18n.js';

const S = { user: null, cfg: {}, data: null, land: null, lang: 'ru', stats: null, globe: null, es: null, room: 'general', unread: new Set() };
try { const l = localStorage.getItem('ym-lang'); if (T[l]) S.lang = l; } catch (e) { /* stockage indisponible */ }
const LI = { ru: 0, fr: 1, en: 2 };
const t = k => (T[S.lang][k] ?? T.ru[k] ?? k);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app');
const ln = c => (S.data.langs[c] ? S.data.langs[c][LI[S.lang]] : c);
const cn = c => { const x = S.data.countries.find(k => k.code === c); return x ? x[S.lang] : ''; };
const loc = () => ({ ru: 'ru-RU', fr: 'fr-FR', en: 'en-GB' })[S.lang];

async function api(method, url, body) {
  const opt = { method, headers: {} };
  if (body instanceof FormData) opt.body = body;
  else if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  const r = await fetch(url, opt);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'generic'); e.code = j.error || 'generic'; e.status = r.status; throw e; }
  return j;
}
function toast(msg) {
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; document.body.appendChild(d);
  setTimeout(() => d.remove(), 2600);
}
const errText = e => t('e_' + e.code) !== 'e_' + e.code ? t('e_' + e.code) : t('e_generic');

/* ---------- logo animé ---------- */
const MP = 'M108 160 V40 H131 L150 72 L169 40 H192 V160 H172 V124 A22 28 0 0 0 128 124 V160 Z';
const YB = 'M76 40 H62 A30 30 0 0 0 62 100 H76 Z M76 58 H64 A12 12 0 0 0 64 82 H76 Z';
const YR = 'M74 40 H98 V160 H74 Z M56 98 H84 L60 160 H30 Z';
let lid = 0;
function logo(dark = false) {
  const u = 'lg' + (lid++);
  const ya = dark ? ['#ffffff', '#c9dbe3'] : ['#2a93b8', '#0a4660'];
  const ex = dark ? '#8aa3ae' : '#05293a';
  return `<svg class="logo" viewBox="0 0 220 200" aria-hidden="true" style="overflow:visible"><defs><linearGradient id="${u}y" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ya[0]}"/><stop offset="1" stop-color="${ya[1]}"/></linearGradient><linearGradient id="${u}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2603f"/><stop offset="1" stop-color="#9c3a24"/></linearGradient><linearGradient id="${u}w" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2d8db0"/><stop offset="1" stop-color="#0a4a62"/></linearGradient><clipPath id="${u}c"><path d="${MP}"/></clipPath><clipPath id="${u}r"><rect x="22" y="164" width="176" height="30"/></clipPath></defs>
<g class="sun"><circle cx="176" cy="22" r="20" fill="#f2b632" opacity=".25" class="halo"/><circle cx="176" cy="22" r="11" fill="#f2b632"/></g>
<g class="ly"><g transform="translate(3.5 4)" opacity=".85"><path d="${YB}" fill="${ex}" fill-rule="evenodd"/><path d="${YR}" fill="${ex}"/></g><path d="${YB}" fill="url(#${u}y)" fill-rule="evenodd"/><path d="${YR}" fill="url(#${u}y)"/></g>
<g class="lm"><path d="${MP}" fill="#6e2716" transform="translate(3.5 4)" opacity=".85"/><path d="${MP}" fill="url(#${u}m)"/><path d="M110 42 H129 L134 50 H110Z M171 42 H190 V50 H166Z" fill="#fff" opacity=".25"/><g clip-path="url(#${u}c)"><rect class="shine" x="60" y="30" width="26" height="150" fill="#fff" opacity=".35"/></g></g>
<g clip-path="url(#${u}r)"><path class="wv" d="M-10 178${' q7 -9 14 0 t14 0'.repeat(10)}" fill="none" stroke="${dark ? '#9fd3e6' : `url(#${u}w)`}" stroke-width="7" stroke-linecap="round"/></g></svg>`;
}

/* ---------- avatars ---------- */
function avatar(u, cls = 'av') {
  if (u && u.avatar) return `<img class="${cls}" src="${esc(u.avatar)}" alt="" loading="lazy">`;
  const colors = ['#0f5e7a', '#b8452c', '#4f8f7b', '#8a3a6b', '#2f6fa0', '#c0632f'];
  const n = u ? (u.id || u.user_id || 0) : 0;
  return `<span class="${cls}" style="background:${colors[n % colors.length]}">${esc((u && u.name ? u.name : '?').charAt(0).toUpperCase())}</span>`;
}

/* ---------- en-tête et pied de page ---------- */
function renderShell() {
  document.documentElement.lang = S.lang;
  $('#brand').innerHTML = `${logo()}<span><b>ЯЗЫКОВОЙ<br>МОСТ</b><small>LE PONT DES LANGUES</small></span>`;
  const r = route().name;
  const links = [['', 'nav_home'], ['tandem', 'nav_tandem'], ['events', 'nav_events'], ['chat', 'nav_chat']];
  if (S.user && S.user.role === 'admin') links.push(['admin', 'nav_admin']);
  $('#menu').innerHTML = links.map(([h, k]) => `<a href="#/${h}" class="${r === h ? 'on' : ''}">${esc(t(k))}${h === 'chat' && S.unread.size ? ' •' : ''}</a>`).join('');
  $$('.lang button').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === S.lang));
  $('#me').innerHTML = S.user
    ? `<a href="#/profile" title="${esc(t('nav_profile'))}">${avatar(S.user)}</a><button class="btn alt small" id="logout">${esc(t('nav_logout'))}</button>`
    : `<a class="btn small" href="#/login">${esc(t('nav_login'))}</a>`;
  const lo = $('#logout'); if (lo) lo.onclick = async () => { await api('POST', '/api/logout'); S.user = null; closeStream(); location.hash = '#/'; renderShell(); render(); };
  $('#foot').innerHTML = `<div class="wrap"><div><strong>ЯМ — ${esc(t('h1'))}</strong><p>${esc(t('slogan'))}</p></div><p>${esc(t('author'))}: Louis Kantala Sansi · ${S.lang === 'ru' ? 'Калуга' : S.lang === 'fr' ? 'Kalouga' : 'Kaluga'}<br><a href="#/privacy">${esc(t('privacy'))}</a> · ${esc(t('platform'))}</p></div>`;
}
$('#burger').onclick = () => { const m = $('#menu'); m.classList.toggle('open'); $('#burger').setAttribute('aria-expanded', m.classList.contains('open')); };
$$('.lang button').forEach(b => b.onclick = () => { S.lang = b.dataset.l; try { localStorage.setItem('ym-lang', S.lang); } catch (e) { /* */ } renderShell(); render(); });

/* ---------- routeur ---------- */
function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, qs] = h.split('?');
  return { name: name || '', params: new URLSearchParams(qs || '') };
}
window.addEventListener('hashchange', () => { $('#menu').classList.remove('open'); renderShell(); render(); window.scrollTo(0, 0); });

function render() {
  if (S.globe && route().name !== '') { S.globe.destroy(); S.globe = null; }
  const r = route();
  const views = { '': home, login, profile, tandem, events: eventsPage, chat, admin, privacy };
  (views[r.name] || home)(r.params);
}

/* ---------- accueil ---------- */
const AX = [
  ['ax1', '#b8452c', '<circle cx="150" cy="140" r="70" fill="#9c3a24"/><g fill="#f2b632"><circle cx="95" cy="62" r="14"/><rect x="81" y="78" width="28" height="40" rx="12"/></g><g fill="#fff"><circle cx="150" cy="52" r="14"/><rect x="136" y="68" width="28" height="50" rx="12"/></g><g fill="#bfe2ee"><circle cx="205" cy="62" r="14"/><rect x="191" y="78" width="28" height="40" rx="12"/></g>'],
  ['ax2', '#f2b632', '<path d="M0 18 Q150 52 300 18" stroke="#13212b" stroke-width="2" fill="none"/><path d="M40 30h24l-4 22h-16zM205 38h24l-4 22h-16z" fill="#b8452c"/><path d="M95 38h24l-4 22h-16zM255 30h24l-4 22h-16z" fill="#0f5e7a"/><path d="M150 42h24l-4 22h-16z" fill="#fff"/><ellipse cx="100" cy="96" rx="34" ry="12" fill="#fff"/><ellipse cx="200" cy="96" rx="34" ry="12" fill="#fff"/><circle cx="100" cy="92" r="12" fill="#b8452c"/><circle cx="200" cy="92" r="12" fill="#4f8f7b"/>'],
  ['ax3', '#4f8f7b', '<rect x="50" y="14" width="200" height="96" rx="10" fill="#6e2716"/><rect x="58" y="22" width="184" height="80" rx="6" fill="#f5e6c8"/><rect x="70" y="32" width="60" height="40" rx="4" fill="#fff" transform="rotate(-4 100 52)"/><rect x="142" y="34" width="56" height="30" rx="4" fill="#f2b632" transform="rotate(3 170 49)"/><rect x="150" y="70" width="70" height="24" rx="4" fill="#bfe2ee"/><circle cx="100" cy="34" r="4" fill="#b8452c"/><circle cx="170" cy="36" r="4" fill="#b8452c"/>'],
  ['ax4', '#0f5e7a', '<rect x="60" y="20" width="180" height="96" rx="12" fill="#0a2433"/><rect x="72" y="32" width="74" height="72" rx="8" fill="#bfe2ee"/><rect x="154" y="32" width="74" height="72" rx="8" fill="#fdf0d8"/><circle cx="109" cy="60" r="12" fill="#b8452c"/><rect x="95" y="76" width="28" height="28" rx="10" fill="#b8452c"/><circle cx="191" cy="60" r="12" fill="#0f5e7a"/><rect x="177" y="76" width="28" height="28" rx="10" fill="#0f5e7a"/><circle cx="268" cy="30" r="9" fill="#f2b632"/>'],
  ['ax5', '#b8452c', '<rect x="70" y="16" width="160" height="96" rx="10" fill="#fbf8f3"/><rect x="70" y="16" width="160" height="16" rx="8" fill="#13212b"/><circle cx="82" cy="24" r="3" fill="#f2b632"/><path d="M84 92h132v8H84z" fill="#b8452c"/><path d="M84 92c10-22 30-22 40 0M128 92c10-22 30-22 40 0M172 92c10-22 30-22 44 0" stroke="#b8452c" stroke-width="6" fill="none"/><rect x="84" y="42" width="70" height="8" rx="3" fill="#0f5e7a"/>'],
];
function evRow(e, compact) {
  const d = new Date(e.starts_at), past = d < new Date();
  const fD = new Intl.DateTimeFormat(loc(), { day: 'numeric' }).format(d);
  const fW = new Intl.DateTimeFormat(loc(), { weekday: 'short', month: 'short' }).format(d);
  const fT = new Intl.DateTimeFormat(loc(), { hour: '2-digit', minute: '2-digit' }).format(d);
  const full = e.capacity && e.count >= e.capacity;
  let act;
  if (past) act = `<span class="pill" style="background:rgba(255,255,255,.15)">${esc(t('past'))}</span>`;
  else if (e.registered) act = `<button class="btn light small" data-unreg="${e.id}">✓ ${esc(t('registered'))}</button>`;
  else if (full) act = `<span class="pill" style="background:rgba(255,255,255,.15)">${esc(t('full'))}</span>`;
  else act = `<button class="btn sun small" data-reg="${e.id}">${esc(t('reg'))}</button>`;
  return `<div class="ev"><div class="d">${fD}<small>${esc(fW)}</small></div><div class="tm">${fT}</div>
  <div class="body"><h3>${esc(e.title)}</h3><div class="meta"><span class="pill ${e.format}">${esc(t(e.format))}</span>${e.place ? `<span>${esc(e.place)}</span>` : ''}${e.languages ? `<span>${esc(e.languages)}</span>` : ''}<span>${e.count} ${esc(t('people'))}${e.capacity ? ` / ${e.capacity} ${esc(t('seats'))}` : ''}</span></div>
  ${!compact && e.description ? `<p class="desc">${esc(e.description)}</p>` : ''}${e.link ? `<p class="desc"><a href="${esc(e.link)}" target="_blank" rel="noopener">${esc(t('link'))} ↗</a></p>` : ''}</div>
  <div class="act">${act}</div></div>`;
}
function bindEventButtons(root, after) {
  root.onclick = async ev => {
    const r = ev.target.closest('[data-reg]'), u = ev.target.closest('[data-unreg]');
    if (!r && !u) return;
    if (!S.user) { location.hash = '#/login'; return; }
    if (!S.user.consent) { toast(t('need_profile')); location.hash = '#/profile'; return; }
    try {
      if (r) await api('POST', `/api/events/${r.dataset.reg}/register`); else await api('DELETE', `/api/events/${u.dataset.unreg}/register`);
      after();
    } catch (e) { toast(e.code === 'full' ? t('full') : t('e_generic')); }
  };
}
function countUp(el, to) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !to) { el.textContent = to; return; }
  const t0 = performance.now();
  const step = now => { const p = Math.min(1, (now - t0) / 1400); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

async function home() {
  const k = S.lang === 'ru' ? 'Калуга' : S.lang === 'fr' ? 'Kalouga' : 'Kaluga';
  app.innerHTML = `
<section class="hero band"><div class="wrap">
  <div>
    <h1>${esc(t('h1'))}<span>${esc(t('h1s'))}</span></h1>
    <div class="acts"><a class="btn sun" href="${S.user ? '#/tandem' : '#/login'}">${esc(S.user ? t('go_tandem') : t('join'))}</a><a class="btn ghost" href="#how">${esc(t('how'))}</a></div>
    <div class="stats">
      <div class="stat"><b id="s-m">0</b><span>${esc(t('st_members'))}</span></div>
      <div class="stat"><b id="s-l">0</b><span>${esc(t('st_langs'))}</span></div>
      <div class="stat"><b id="s-c">0</b><span>${esc(t('st_countries'))}</span></div>
      <div class="stat"><b id="s-e">0</b><span>${esc(t('st_events'))}</span></div>
    </div>
    <div class="live"><i></i>${esc(t('live'))} · ${k}</div>
  </div>
  <div class="globe" id="globe"><span class="tip">${esc(t('globe_tip'))}</span></div>
</div></section>

<section class="band"><div class="wrap why">
  <div class="reveal"><h2>${esc(t('why_t'))}</h2><p class="lead">${esc(t('why_l'))}</p>
    <div class="points"><div><b>1</b><p>${esc(t('why1'))}</p></div><div><b>2</b><p>${esc(t('why2'))}</p></div><div><b>3</b><p>${esc(t('why3'))}</p></div></div></div>
  <figure class="quote reveal" style="margin:0"><svg viewBox="0 0 54 40" width="54" height="40" aria-hidden="true"><path d="M0 40V22C0 9 7 2 20 0v8c-7 2-10 6-10 12h10v20zm30 0V22C30 9 37 2 50 0v8c-7 2-10 6-10 12h10v20z" fill="#f2b632"/></svg><p style="margin-top:14px">${esc(t('quote'))}</p><small>— Louis Kantala Sansi</small></figure>
</div></section>

<section class="band axes" id="how"><div class="wrap"><h2 class="reveal">${esc(t('ax_t'))}</h2><div class="agrid">
  ${AX.map(([key, bg, art]) => `<article class="ax reveal"><svg viewBox="0 0 300 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="300" height="120" fill="${bg}"/>${art}</svg><span class="tag">${esc(t(key + 't'))}</span><h3>${esc(t(key))}</h3><p>${esc(t(key + 'd'))}</p></article>`).join('')}
</div></div></section>

<section class="band"><div class="wrap prog">
  <div class="reveal"><h2>${esc(t('pr_t'))}</h2><p class="lead">${esc(t('pr_l'))}</p></div>
  <ol class="steps reveal">${[1, 2, 3, 4, 5, 6].map(i => `<li><b>${i}</b><span>${esc(t('pr' + i))}</span></li>`).join('')}</ol>
</div></section>

<section class="band events"><div class="wrap">
  <h2>${esc(t('ev_t'))}</h2><p class="lead">${esc(t('ev_l'))}</p>
  <div class="evlist" id="h-ev"></div>
  <p style="margin-top:22px"><a class="btn light" href="#/events">${esc(t('ev_all'))} →</a></p>
</div></section>

<section class="band" id="h-ph" hidden><div class="wrap"><h2>${esc(t('ph_t'))}</h2><div class="gal" id="gal"></div></div></section>

<section class="band" style="background:var(--soft)"><div class="wrap">
  <h2 class="reveal">${esc(t('lg_t'))}</h2><p class="lead">${esc(t('lg_l'))}</p><div class="langs" id="langs"></div>
</div></section>

<section class="band"><div class="wrap">
  <h2 class="reveal">${esc(t('gl_t'))}</h2><p class="lead">${esc(t('gl_l'))}</p>
  <div class="goals">
    <div class="goal"><b>30–50</b><p>${esc(t('gl1'))}</p><div class="bar"><i id="b-m"></i></div><small id="n-m"></small></div>
    <div class="goal"><b>4</b><p>${esc(t('gl2'))}</p></div>
    <div class="goal"><b>5+</b><p>${esc(t('gl3'))}</p><div class="bar"><i id="b-l" style="background:var(--sun)"></i></div><small id="n-l"></small></div>
    <div class="goal"><b>4</b><p>${esc(t('gl4'))}</p></div>
    <div class="goal"><b>1+</b><p>${esc(t('gl5'))}</p></div>
  </div>
  <p class="panel" style="margin-top:30px;font-weight:700">${esc(t('impact'))}</p>
</div></section>

<section class="band" style="padding-top:0"><div class="wrap">
  <h2 class="reveal">${esc(t('org_t'))}</h2><p class="lead">${esc(t('org_l'))}</p>
  <div class="org"><div class="boss reveal"><h3>${esc(t('org0'))}</h3><p>${esc(t('org0d'))}</p><strong>Louis Kantala Sansi</strong></div><div class="stem"></div>
  <div class="roles">${[1, 2, 3, 4].map(i => `<div class="role reveal"><h3>${esc(t('org' + i))}</h3><p>${esc(t('org' + i + 'd'))}</p></div>`).join('')}</div></div>
</div></section>

<section class="band road"><div class="wrap">
  <h2>${esc(t('rd_t'))}</h2>
  <div class="route">${[1, 2, 3, 4].map(i => `<div class="stop"><i>${i}</i><div><h3>${esc(t('rd' + i))}</h3><p>${esc(t('rd' + i + 'd'))}</p></div></div>`).join('')}</div>
  <p class="vision">${esc(t('vision'))}</p>
</div></section>

<section class="band"><div class="wrap">
  <h2 class="reveal">${esc(t('pa_t'))}</h2><p class="lead">${esc(t('pa_l'))}</p>
  <div class="pgrid"><div class="panel pbox reveal"><h3>${esc(t('pa1'))}</h3><ul>${[1, 2, 3, 4, 5].map(i => `<li>${esc(t('pp' + i))}</li>`).join('')}</ul></div>
  <div class="panel pbox r reveal"><h3>${esc(t('pa2'))}</h3><ul>${[1, 2, 3, 4, 5].map(i => `<li>${esc(t('rs' + i))}</li>`).join('')}</ul></div></div>
</div></section>

<section class="band join"><div class="wrap">
  <h2>${esc(t('cta_t'))}</h2><p class="lead">${esc(t('cta_l'))}</p>
  <div class="acts"><a class="btn light" href="${S.user ? '#/tandem' : '#/login'}">${esc(S.user ? t('go_tandem') : t('join'))}</a><a class="btn ghost" href="#/events">${esc(t('nav_events'))}</a></div>
  <p class="lead" style="margin-top:34px;font-weight:700;color:#fff">«${esc(t('quote2'))}»</p>
</div></section>`;

  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.remove('pre'); io.unobserve(e.target); } }), { threshold: 0.08 });
  $$('.reveal').forEach(el => { if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('pre'); io.observe(el); } });

  // globe 3D (chargé à part, la page reste utilisable sans)
  const box = $('#globe');
  import('./globe.js').then(async m => {
    if (!S.land) S.land = await fetch('/land.json').then(r => r.json());
    if (!document.body.contains(box)) return;
    if (S.globe) S.globe.destroy();
    S.globe = m.createGlobe(box, S.land, S.data.kaluga);
    if (S.globe) S.globe.setPoints(globePoints(), ambientPoints());
  }).catch(() => { /* WebGL indisponible : on garde la page */ });

  const loadEvents = async () => {
    const { events } = await api('GET', '/api/events');
    const up = events.filter(e => new Date(e.starts_at) > new Date()).slice(0, 4);
    if (!$('#h-ev')) return;
    $('#h-ev').innerHTML = up.length ? up.map(e => evRow(e, true)).join('') : `<div class="empty" style="margin-top:18px">${esc(t('ev_none'))}</div>`;
  };
  bindEventButtons($('#h-ev'), loadEvents);
  loadEvents().catch(() => {});

  api('GET', '/api/photos').then(({ photos }) => {
    if (!photos.length || !$('#gal')) return;
    $('#h-ph').hidden = false;
    $('#gal').innerHTML = photos.map(p => `<figure><img src="/uploads/${esc(p.file)}" alt="${esc(p.caption)}" loading="lazy">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure>`).join('');
  }).catch(() => {});

  try { S.stats = await api('GET', '/api/stats'); } catch (e) { return; }
  const st = S.stats;
  if (!$('#langs')) return;
  countUp($('#s-m'), st.members); countUp($('#s-l'), st.languages); countUp($('#s-c'), st.countries); countUp($('#s-e'), st.upcoming);
  const max = Math.max(1, ...st.languages_list.map(x => x.n));
  $('#langs').innerHTML = st.languages_list.length
    ? st.languages_list.map((x, i) => `<span style="--w:${(x.n / max).toFixed(2)};animation-delay:${i * 60}ms">${esc(ln(x.code))}<em>${x.n}</em></span>`).join('')
    : `<div class="empty" style="width:100%">${esc(t('lg_none'))}</div>`;
  setTimeout(() => {
    const bm = $('#b-m'), bl = $('#b-l'); if (!bm) return;
    bm.style.width = Math.min(100, st.members / 30 * 100) + '%'; $('#n-m').textContent = `${t('now')}: ${st.members}`;
    bl.style.width = Math.min(100, st.languages / 5 * 100) + '%'; $('#n-l').textContent = `${t('now')}: ${st.languages}`;
  }, 300);
  if (S.globe) S.globe.setPoints(globePoints(), ambientPoints());
}
// pays reliés à Kalouga en fond : le projet est ouvert à toutes les nationalités (les vrais membres s'affichent en plus, en rouge)
const AMBIENT = ['FR', 'ES', 'CG', 'TG', 'CI', 'CM', 'SN', 'MA', 'EG', 'NG', 'CN', 'IN', 'VN', 'BR', 'CO', 'KZ', 'UZ', 'TR', 'DE', 'US', 'AO', 'ID'];
function ambientPoints() { return AMBIENT.map(c => S.data.countries.find(k => k.code === c)).filter(Boolean).map(x => ({ lat: x.lat, lon: x.lon })); }
function globePoints() {
  return (S.stats ? S.stats.countries_list : []).map(c => { const x = S.data.countries.find(k => k.code === c.code); return x ? { lat: x.lat, lon: x.lon, n: c.n } : null; }).filter(Boolean);
}

/* ---------- connexion ---------- */
function login(params) {
  if (S.user) { location.hash = S.user.consent ? '#/' : '#/profile'; return; }
  const err = params.get('error');
  app.innerHTML = `<section class="page"><div class="wrap login"><div class="panel">
  <div style="width:84px;margin-bottom:10px">${logo()}</div>
  <h2>${esc(t('lg_title'))}</h2><p class="lead" style="font-size:17px">${esc(t('lg_sub'))}</p>
  ${S.cfg.yandex ? `<a class="btn yabtn" href="/auth/yandex" style="margin-top:22px"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#fff"/><path d="M13.3 6h-1.2c-2.1 0-3.3 1.1-3.3 2.8 0 1.6.8 2.5 2.3 3.5l1.2.8L9 18h-2l3.2-4.8C8.4 11.9 7.4 10.7 7.4 8.8 7.4 6.3 9.1 4.6 12.1 4.6h3V18h-1.8z" fill="#fc3f1d"/></svg>${esc(t('yandex'))}</a><div class="or">${esc(t('or'))}</div>` : '<div style="height:20px"></div>'}
  <form id="f1"><label class="f">${esc(t('email'))}<input type="email" id="em" autocomplete="email" required></label>
  <p class="note" style="margin-top:8px">${esc(t('domains'))}</p>
  <p class="err" id="er">${err ? esc(t('e_' + err) || t('e_generic')) : ''}</p>
  <button class="btn" style="width:100%">${esc(t('send_code'))}</button></form>
  <form id="f2" hidden><p><b>${esc(t('code_sent'))}</b> <span id="sent"></span></p>
  <label class="f" style="margin-top:12px">${esc(t('code'))}<input type="text" id="cd" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required style="font-size:26px;letter-spacing:.4em;text-align:center"></label>
  <p class="err" id="er2"></p><button class="btn" style="width:100%">${esc(t('verify'))}</button>
  <button type="button" class="btn alt small" id="back" style="margin-top:10px">${esc(t('change_email'))}</button></form>
  ${S.cfg.devLogin ? `<p class="note" style="margin-top:12px">${esc(t('dev_note'))}</p>` : ''}
  </div></div></section>`;
  let email = '';
  $('#f1').onsubmit = async e => {
    e.preventDefault(); email = $('#em').value.trim();
    const b = e.submitter || $('#f1 button'); b.disabled = true;
    try { await api('POST', '/api/auth/email/start', { email }); $('#f1').hidden = true; $('#f2').hidden = false; $('#sent').textContent = email; $('#cd').focus(); }
    catch (x) { $('#er').textContent = errText(x); }
    b.disabled = false;
  };
  $('#f2').onsubmit = async e => {
    e.preventDefault();
    try { const r = await api('POST', '/api/auth/email/verify', { email, code: $('#cd').value.trim() }); S.user = r.user; renderShell(); location.hash = S.user.consent ? '#/' : '#/profile'; }
    catch (x) { $('#er2').textContent = errText(x); }
  };
  $('#back').onclick = () => { $('#f2').hidden = true; $('#f1').hidden = false; };
}

/* ---------- profil ---------- */
function langPicker(id, sel, cls = '') {
  return `<div class="pick ${cls}" id="${id}">${Object.keys(S.data.langs).map(c => `<button type="button" data-c="${c}" aria-pressed="${sel.includes(c)}">${esc(ln(c))}</button>`).join('')}</div>`;
}
function profile() {
  if (!S.user) { location.hash = '#/login'; return; }
  const u = S.user;
  const countries = [...S.data.countries].sort((a, b) => a[S.lang].localeCompare(b[S.lang], loc()));
  app.innerHTML = `<section class="page"><div class="wrap"><div class="panel">
  <div style="display:flex;align-items:center;gap:14px">${avatar(u)}<div><h2>${esc(t('pf_title'))}</h2>${u.consent ? `<p class="note">${esc(t('joined'))} ${new Intl.DateTimeFormat(loc(), { month: 'long', year: 'numeric' }).format(new Date(u.createdAt))}</p>` : `<p class="note">${esc(t('pf_new'))}</p>`}</div></div>
  <form id="pf" style="display:grid;gap:18px;margin-top:22px">
    <div class="grid2"><label class="f">${esc(t('name'))}<input type="text" id="nm" maxlength="60" value="${esc(u.name)}" required></label>
    <label class="f">${esc(t('country'))}<select id="ct" required><option value="">${esc(t('choose'))}</option>${countries.map(c => `<option value="${c.code}" ${u.country === c.code ? 'selected' : ''}>${esc(c[S.lang])}</option>`).join('')}</select></label></div>
    <div class="f" style="display:grid;gap:8px"><b>${esc(t('speaks'))} <span class="note">(${esc(t('max6'))})</span></b>${langPicker('sp', u.speaks)}</div>
    <div class="f" style="display:grid;gap:8px"><b>${esc(t('learns'))} <span class="note">(${esc(t('max6'))})</span></b>${langPicker('le', u.learns, 'l')}</div>
    <label class="f">${esc(t('bio'))}<textarea id="bi" maxlength="300" placeholder="${esc(t('bio_ph'))}">${esc(u.bio)}</textarea></label>
    <label style="display:flex;gap:10px;align-items:center;font-weight:700"><input type="checkbox" id="tq" ${u.inTandem !== false ? 'checked' : ''} style="width:22px;height:22px">${esc(t('in_tandem'))}</label>
    ${u.consent ? '' : `<label style="display:flex;gap:10px;align-items:flex-start;font-weight:700"><input type="checkbox" id="cs" style="width:22px;height:22px;flex:none;margin-top:2px"><span>${esc(t('consent'))} <a href="#/privacy" target="_blank">${esc(t('consent_link'))}</a>.</span></label>`}
    <p class="err" id="pe"></p>
    <div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between"><button class="btn">${esc(t('save'))}</button><span style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn alt small" id="out">${esc(t('nav_logout'))}</button>${u.consent ? `<button type="button" class="btn alt small" id="del">${esc(t('delete_acc'))}</button>` : ''}</span></div>
  </form></div></div></section>`;
  const toggle = id => $('#' + id).onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const on = b.getAttribute('aria-pressed') === 'true';
    if (!on && $$(`#${id} [aria-pressed=true]`).length >= 6) return;
    b.setAttribute('aria-pressed', !on);
  };
  toggle('sp'); toggle('le');
  const sel = id => $$(`#${id} [aria-pressed=true]`).map(b => b.dataset.c);
  $('#pf').onsubmit = async e => {
    e.preventDefault();
    const body = { name: $('#nm').value, country: $('#ct').value, speaks: sel('sp'), learns: sel('le'), bio: $('#bi').value, inTandem: $('#tq').checked, consent: $('#cs') ? $('#cs').checked : true };
    if (!body.name.trim() || !body.country || !body.speaks.length) { $('#pe').textContent = t('e_fields'); return; }
    if (!body.consent) { $('#pe').textContent = t('e_consent'); return; }
    try { const first = !S.user.consent; const r = await api('PUT', '/api/profile', body); S.user = r.user; renderShell(); toast(t('saved')); if (first) location.hash = '#/tandem'; else profile(); }
    catch (x) { $('#pe').textContent = x.code === 'consent' ? t('e_consent') : t('e_fields'); }
  };
  $('#out').onclick = async () => { await api('POST', '/api/logout'); S.user = null; closeStream(); renderShell(); location.hash = '#/'; };
  let armed = false;
  const del = $('#del'); if (del) del.onclick = async () => {
    if (!armed) { armed = true; del.textContent = t('delete_confirm'); del.classList.add('danger'); return; }
    await api('DELETE', '/api/profile'); S.user = null; closeStream(); renderShell(); location.hash = '#/';
  };
}

/* ---------- tandems ---------- */
function tandem() {
  const def = S.user && S.user.speaks && S.user.speaks[0] ? S.user.speaks[0] : 'fr';
  const defL = S.user && S.user.learns && S.user.learns[0] ? S.user.learns[0] : (def === 'ru' ? 'en' : 'ru');
  const opts = v => Object.keys(S.data.langs).map(c => `<option value="${c}" ${c === v ? 'selected' : ''}>${esc(ln(c))}</option>`).join('');
  app.innerHTML = `<section class="page"><div class="wrap">
  <h2>${esc(t('td_title'))}</h2><p class="lead">${esc(t('td_l'))}</p>
  <div class="panel" style="margin-top:22px"><div class="tsel">
    <label class="f">${esc(t('speaks'))}<select id="ts">${opts(def)}</select></label>
    <button class="swap" id="sw" type="button" aria-label="⇄">⇄</button>
    <label class="f">${esc(t('learns'))}<select id="tl">${opts(defL)}</select></label>
  </div></div>
  <p style="margin-top:22px;font:700 20px Unbounded,sans-serif" id="tf"></p>
  <div class="people" id="pp"></div></div></section>`;
  const run = async () => {
    const out = $('#pp');
    if (!S.user || !S.user.consent) {
      $('#tf').textContent = '';
      out.innerHTML = `<div class="empty" style="grid-column:1/-1">${esc(t(S.user ? 'need_profile' : 'td_login'))}<br><br><a class="btn" href="${S.user ? '#/profile' : '#/login'}">${esc(t(S.user ? 'nav_profile' : 'join'))}</a></div>`;
      return;
    }
    try {
      const { people } = await api('GET', `/api/tandem?speak=${$('#ts').value}&learn=${$('#tl').value}`);
      $('#tf').textContent = `${t('td_found')}: ${people.length}`;
      out.innerHTML = people.length ? people.map(p => `<article class="pc ${p.best ? 'best' : ''}">${avatar(p)}<div><h3>${esc(p.name)}</h3><div class="note">${esc(cn(p.country))}</div>
        ${p.bio ? `<p style="margin-top:6px;font-size:15px">${esc(p.bio)}</p>` : ''}
        <div class="chips" style="margin-top:8px">${p.speaks.map(c => `<span class="chip">${esc(t('sp') + ': ' + ln(c))}</span>`).join('')}${p.learns.map(c => `<span class="chip l">${esc(t('le') + ': ' + ln(c))}</span>`).join('')}</div>
        <span class="badge">${esc(p.best ? '★ ' + t('td_best') : t('td_part'))}</span><br><button class="btn small" data-dm="${p.id}">${esc(t('td_write'))}</button></div></article>`).join('')
        : `<div class="empty" style="grid-column:1/-1">${esc(t('td_none'))}</div>`;
    } catch (e) { out.innerHTML = `<div class="empty" style="grid-column:1/-1">${esc(t('e_generic'))}</div>`; }
  };
  $('#ts').onchange = run; $('#tl').onchange = run;
  $('#sw').onclick = () => { const a = $('#ts').value; $('#ts').value = $('#tl').value; $('#tl').value = a; run(); };
  $('#pp').onclick = async e => { const b = e.target.closest('[data-dm]'); if (!b) return; const { room } = await api('POST', `/api/chat/dm/${b.dataset.dm}`); S.room = room; location.hash = '#/chat'; };
  run();
}

/* ---------- rencontres ---------- */
function eventsPage() {
  app.innerHTML = `<section class="band events" style="min-height:70vh"><div class="wrap"><h2>${esc(t('ev_t'))}</h2><p class="lead">${esc(t('ev_l'))}</p><div class="evlist" id="evl"></div></div></section>`;
  const load = async () => {
    const { events } = await api('GET', '/api/events');
    if (!$('#evl')) return;
    const up = events.filter(e => new Date(e.starts_at) > new Date()), past = events.filter(e => new Date(e.starts_at) <= new Date()).reverse();
    $('#evl').innerHTML = (up.length ? up.map(e => evRow(e)).join('') : `<div class="empty" style="margin-top:18px">${esc(t('ev_none'))}</div>`) + past.map(e => evRow(e)).join('');
  };
  bindEventButtons($('#evl'), load);
  load().catch(() => {});
}

/* ---------- chat ---------- */
function closeStream() { if (S.es) { S.es.close(); S.es = null; } }
function openStream() {
  if (S.es || !S.user || !S.user.consent) return;
  S.es = new EventSource('/api/chat/stream');
  S.es.onmessage = ev => {
    const d = JSON.parse(ev.data);
    if (d.type === 'message') {
      if (route().name === 'chat' && d.message.room === S.room) appendMsg(d.message);
      else if (d.message.user_id !== S.user.id) {
        S.unread.add(d.message.room); renderShell();
        if (route().name === 'chat' && S.reloadRooms && !$(`.rooms [data-room="${d.message.room}"]`)) S.reloadRooms(); else markRooms();
      }
    } else if (d.type === 'delete') { const el = $(`[data-mid="${d.id}"]`); if (el) el.remove(); }
  };
}
function roomName(r, dms) {
  if (r === 'general') return t('ch_general');
  if (r.startsWith('lang-')) return ln(r.slice(5));
  const d = (dms || []).find(x => x.room === r);
  return d && d.user ? d.user.name : t('ch_dms');
}
function msgHtml(m) {
  const mine = S.user && m.user_id === S.user.id;
  const time = new Intl.DateTimeFormat(loc(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(m.created_at));
  return `<div class="msg ${mine ? 'mine' : ''}" data-mid="${m.id}">${avatar({ id: m.user_id, name: m.name, avatar: m.avatar })}<div><div class="who">${esc(m.name)}<small>${esc(cn(m.country))} · ${esc(time)}</small>${S.user.role === 'admin' ? ` <button class="del" data-del="${m.id}">${esc(t('ch_del'))}</button>` : ''}</div><div class="txt">${esc(m.body)}</div></div></div>`;
}
function appendMsg(m) {
  const box = $('#msgs'); if (!box || $(`[data-mid="${m.id}"]`)) return;
  const empty = $('#msgs .empty'); if (empty) empty.remove();
  box.insertAdjacentHTML('beforeend', msgHtml(m)); box.scrollTop = box.scrollHeight;
}
function markRooms() { $$('.rooms [data-room]').forEach(b => { const d = b.querySelector('.dot'); if (d) d.classList.toggle('on', S.unread.has(b.dataset.room)); }); }
async function chat() {
  if (!S.user) { location.hash = '#/login'; return; }
  if (!S.user.consent) { toast(t('need_profile')); location.hash = '#/profile'; return; }
  openStream();
  app.innerHTML = `<section class="page" style="padding-bottom:30px"><div class="wrap" style="max-width:1240px"><div class="chat" id="cw"><aside class="rooms" id="rooms"></aside>
  <div class="conv"><header><button type="button" id="cb" aria-label="←">←</button><span id="rt"></span></header><div class="msgs" id="msgs"></div>
  <form class="send" id="sf"><input type="text" id="mi" maxlength="1000" placeholder="${esc(t('ch_ph'))}" autocomplete="off"><button class="btn small">${esc(t('ch_send'))}</button></form></div></div>
  <p class="note" style="margin-top:10px">${esc(t('ch_rules'))}</p></div></section>`;
  let dms = [];
  const loadRooms = async () => {
    const r = await api('GET', '/api/chat/rooms'); dms = r.dms;
    if (!$('#rooms')) return;
    if (S.room.startsWith('dm-') && !dms.find(d => d.room === S.room)) {
      const other = S.room.slice(3).split('-').map(Number).find(x => x !== S.user.id);
      let user = { id: other, name: '…' };
      try { user = (await api('GET', `/api/users/${other}`)).user; } catch (e) { /* */ }
      dms.unshift({ room: S.room, user });
    }
    const btn = (room, label) => `<button type="button" data-room="${room}" aria-current="${room === S.room}">${label}<span class="dot"></span></button>`;
    $('#rooms').innerHTML = btn('general', esc(t('ch_general'))) + `<h4>${esc(t('ch_langs'))}</h4>` + r.rooms.filter(x => x.startsWith('lang-')).map(x => btn(x, esc(roomName(x)))).join('')
      + (dms.length ? `<h4>${esc(t('ch_dms'))}</h4>` + dms.map(d => btn(d.room, `${avatar(d.user || {}, 'av')} ${esc(d.user ? d.user.name : '')}`)).join('') : '');
    markRooms();
  };
  const openRoom = async room => {
    S.room = room; S.unread.delete(room); renderShell();
    if (!$('#rt')) return;
    $$('.rooms [data-room]').forEach(b => b.setAttribute('aria-current', b.dataset.room === room));
    $('#rt').textContent = roomName(room, dms);
    $('#cw').classList.add('inroom');
    const { messages } = await api('GET', `/api/chat/${room}/messages`);
    if (!$('#msgs')) return;
    $('#msgs').innerHTML = messages.length ? messages.map(msgHtml).join('') : `<div class="empty">${esc(t('ch_empty'))}</div>`;
    $('#msgs').scrollTop = $('#msgs').scrollHeight;
    markRooms();
  };
  $('#rooms').onclick = e => { const b = e.target.closest('[data-room]'); if (b) openRoom(b.dataset.room); };
  $('#cb').onclick = () => $('#cw').classList.remove('inroom');
  $('#msgs').onclick = async e => { const b = e.target.closest('[data-del]'); if (b) { await api('DELETE', `/api/admin/messages/${b.dataset.del}`); } };
  $('#sf').onsubmit = async e => {
    e.preventDefault(); const v = $('#mi').value.trim(); if (!v) return;
    $('#mi').value = '';
    try { const { message } = await api('POST', `/api/chat/${S.room}`, { body: v }); appendMsg(message);  }
    catch (x) { toast(x.code === 'rate' ? t('e_rate') : t('e_generic')); $('#mi').value = v; }
  };
  S.reloadRooms = loadRooms;
  await loadRooms();
  if (window.matchMedia('(min-width: 761px)').matches || S.room !== 'general') openRoom(S.room);
}

/* ---------- administration ---------- */
async function admin(params) {
  if (!S.user || S.user.role !== 'admin') { location.hash = '#/'; return; }
  const tab = params.get('t') || 'events';
  app.innerHTML = `<section class="page"><div class="wrap"><h2>${esc(t('ad_title'))}</h2>
  <div class="tabs">${[['events', 'ad_events'], ['members', 'ad_members'], ['photos', 'ad_photos']].map(([k, l]) => `<button type="button" data-t="${k}" aria-pressed="${k === tab}">${esc(t(l))}</button>`).join('')}</div>
  <div id="ad"></div></div></section>`;
  $('.tabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) location.hash = '#/admin?t=' + b.dataset.t; };
  const box = $('#ad');
  const confirmBtn = (b, fn) => { if (b.dataset.armed) return fn(); b.dataset.armed = 1; b.textContent = t('ad_confirm'); };
  if (tab === 'events') {
    const form = (e = {}) => {
      const dt = e.starts_at ? new Date(new Date(e.starts_at).getTime() - new Date(e.starts_at).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
      return `<form class="panel" id="ef" data-id="${e.id || ''}" style="display:grid;gap:14px"><h3>${esc(e.id ? t('ad_edit') : t('ad_new'))}</h3>
      <label class="f">${esc(t('ad_title_f'))}<input type="text" name="title" maxlength="140" required value="${esc(e.title)}"></label>
      <div class="grid2"><label class="f">${esc(t('ad_when'))}<input type="datetime-local" name="startsAt" required value="${dt}"></label>
      <label class="f">${esc(t('ad_format'))}<select name="format"><option value="off" ${e.format !== 'on' ? 'selected' : ''}>${esc(t('off'))}</option><option value="on" ${e.format === 'on' ? 'selected' : ''}>${esc(t('on'))}</option></select></label></div>
      <div class="grid2"><label class="f">${esc(t('ad_place'))}<input type="text" name="place" maxlength="200" value="${esc(e.place)}"></label>
      <label class="f">${esc(t('ad_langs'))}<input type="text" name="languages" maxlength="100" value="${esc(e.languages)}"></label></div>
      <div class="grid2"><label class="f">${esc(t('ad_link'))}<input type="url" name="link" maxlength="300" value="${esc(e.link)}"></label>
      <label class="f">${esc(t('ad_cap'))}<input type="number" name="capacity" min="1" value="${e.capacity || ''}"></label></div>
      <label class="f">${esc(t('ad_desc'))}<textarea name="description" maxlength="2000">${esc(e.description)}</textarea></label>
      <p class="err" id="ee"></p><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn">${esc(e.id ? t('ad_update') : t('ad_create'))}</button>${e.id ? `<button type="button" class="btn alt" id="ec">${esc(t('ad_cancel'))}</button>` : ''}</div></form>`;
    };
    let list = [];
    const load = async (editing) => {
      list = (await api('GET', '/api/events')).events;
      box.innerHTML = form(editing) + `<div class="panel" style="margin-top:18px">${list.length ? list.map(e => `<div class="adm-ev"><div><b>${esc(e.title)}</b><div class="note">${esc(new Intl.DateTimeFormat(loc(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(e.starts_at)))} · ${esc(t(e.format))} · ${e.count} ${esc(t('people'))}</div><div class="note" id="rg${e.id}"></div></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn alt small" data-rg="${e.id}">${esc(t('ad_regs'))}</button><button class="btn alt small" data-ed="${e.id}">${esc(t('ad_edit'))}</button><button class="btn danger small" data-dl="${e.id}">${esc(t('ad_delete'))}</button></div></div>`).join('') : `<div class="empty">${esc(t('ev_none'))}</div>`}</div>`;
      $('#ef').onsubmit = async ev => {
        ev.preventDefault();
        const f = Object.fromEntries(new FormData(ev.target));
        f.startsAt = new Date(f.startsAt).toISOString();
        const id = ev.target.dataset.id;
        try { await api(id ? 'PUT' : 'POST', id ? `/api/admin/events/${id}` : '/api/admin/events', f); toast(t('saved')); load(); }
        catch (x) { $('#ee').textContent = t('e_generic'); }
      };
      const ec = $('#ec'); if (ec) ec.onclick = () => load();
    };
    box.onclick = async ev => {
      const ed = ev.target.closest('[data-ed]'), dl = ev.target.closest('[data-dl]'), rg = ev.target.closest('[data-rg]');
      if (ed) { load(list.find(e => e.id === Number(ed.dataset.ed))); window.scrollTo(0, 0); }
      if (dl) confirmBtn(dl, async () => { await api('DELETE', `/api/admin/events/${dl.dataset.dl}`); load(); });
      if (rg) { const { people } = await api('GET', `/api/admin/events/${rg.dataset.rg}/registrations`); $('#rg' + rg.dataset.rg).textContent = people.map(p => `${p.name} (${p.email || '—'})`).join(', ') || '—'; }
    };
    load();
  } else if (tab === 'members') {
    const load = async () => {
      const { users } = await api('GET', '/api/admin/users');
      box.innerHTML = `<div class="panel scroll"><table class="tbl"><thead><tr><th>#</th><th>${esc(t('name'))}</th><th>Email</th><th>${esc(t('country'))}</th><th>${esc(t('speaks'))}</th><th></th></tr></thead><tbody>
      ${users.map(u => `<tr><td>${u.id}</td><td>${esc(u.name)}${u.role === 'admin' ? ' ★' : ''}</td><td>${esc(u.email || 'Yandex ID')}</td><td>${esc(cn(u.country))}</td><td>${esc(u.speaks.map(ln).join(', '))}</td><td>${u.role === 'admin' ? '' : `<button class="btn ${u.banned ? 'alt' : 'danger'} small" data-ban="${u.id}" data-v="${!u.banned}">${esc(t(u.banned ? 'ad_unban' : 'ad_ban'))}</button>`}</td></tr>`).join('')}</tbody></table></div>`;
    };
    box.onclick = ev => { const b = ev.target.closest('[data-ban]'); if (b) confirmBtn(b, async () => { await api('POST', `/api/admin/users/${b.dataset.ban}/ban`, { banned: b.dataset.v === 'true' }); load(); }); };
    load();
  } else {
    const load = async () => {
      const { photos } = await api('GET', '/api/photos');
      box.innerHTML = `<form class="panel" id="up" style="display:grid;gap:12px"><label class="f">${esc(t('ad_upload'))} (JPG, PNG, WebP · 8 MB)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required></label><label class="f">${esc(t('ad_caption'))}<input type="text" name="caption" maxlength="200"></label><div><button class="btn">${esc(t('ad_upload'))}</button></div></form>
      <div class="thumbs">${photos.map(p => `<figure><img src="/uploads/${esc(p.file)}" alt=""><button class="btn danger small" data-pd="${p.id}">✕</button><figcaption class="note">${esc(p.caption)}</figcaption></figure>`).join('')}</div>`;
      $('#up').onsubmit = async ev => { ev.preventDefault(); try { await api('POST', '/api/admin/photos', new FormData(ev.target)); toast(t('saved')); load(); } catch (x) { toast(t('e_generic')); } };
    };
    box.onclick = ev => { const b = ev.target.closest('[data-pd]'); if (b) confirmBtn(b, async () => { await api('DELETE', `/api/admin/photos/${b.dataset.pd}`); load(); }); };
    load();
  }
}

/* ---------- politique de confidentialité (texte juridique en russe) ---------- */
function privacy() {
  const op = esc(S.cfg.operator || 'Louis Kantala Sansi'), mail = esc(S.cfg.contact || ''), site = esc(S.cfg.site || location.origin);
  const note = S.lang === 'ru' ? '' : `<p class="panel" style="margin-top:16px">${S.lang === 'fr' ? 'Le texte juridique ci-dessous est en russe, langue officielle de l’opérateur. En résumé : nous collectons uniquement ton prénom, ton e-mail, ton pays, tes langues et tes messages, pour faire fonctionner la communauté. Les données sont stockées sur un serveur en Russie, ne sont ni vendues ni transmises, et tu peux supprimer ton compte à tout moment depuis ton profil.' : 'The legal text below is in Russian, the operator’s official language. In short: we only collect your first name, e-mail, country, languages and messages to run the community. Data is stored on a server in Russia, never sold or shared, and you can delete your account at any time from your profile.'}</p>`;
  app.innerHTML = `<section class="page"><div class="wrap policy"><h2 style="font-size:clamp(26px,3vw,40px);margin-top:0">Политика конфиденциальности</h2>${note}
  <p>Настоящая Политика определяет порядок обработки персональных данных пользователей сайта ${site} (далее — Сайт) в соответствии с Федеральным законом от 27.07.2006 № 152-ФЗ «О персональных данных».</p>
  <h2>1. Оператор</h2><p>Оператор персональных данных: ${op}${mail ? `, адрес для обращений: ${mail}` : ''}.</p>
  <h2>2. Какие данные мы обрабатываем</h2><ul><li>имя;</li><li>адрес электронной почты или идентификатор Яндекс ID и изображение профиля Яндекс;</li><li>страна;</li><li>языки, на которых вы говорите и которые изучаете;</li><li>текст «О себе», если вы его заполнили;</li><li>сообщения в чате и записи на встречи.</li></ul>
  <h2>3. Цели обработки</h2><p>Регистрация и вход на Сайт; подбор языковых партнёров; организация встреч и запись на них; общение участников в чате; подсчёт обезличенной статистики сообщества (число участников, языков и стран).</p>
  <h2>4. Правовое основание</h2><p>Согласие субъекта персональных данных, которое пользователь даёт отдельно при заполнении профиля, отмечая соответствующий пункт.</p>
  <h2>5. Хранение и защита</h2><p>Данные хранятся на сервере, расположенном на территории Российской Федерации. Передача соединения защищена (HTTPS). Данные не продаются и не передаются третьим лицам, кроме случаев, предусмотренных законом. Вход выполняется через Яндекс ID или одноразовый код, отправляемый на электронную почту.</p>
  <h2>6. Видимость данных</h2><p>Имя, страна, языки и текст «О себе» видны другим зарегистрированным участникам в разделе «Тандем», если вы не отключили эту опцию в профиле. Сообщения в общих комнатах чата видны всем участникам комнаты. Неавторизованным посетителям показывается только обезличенная статистика.</p>
  <h2>7. Срок обработки и права пользователя</h2><p>Данные обрабатываются до удаления аккаунта. Вы можете в любой момент изменить данные в профиле или удалить аккаунт кнопкой «Удалить мой аккаунт» — данные будут удалены, а согласие отозвано. Также вы можете направить запрос оператору${mail ? ` по адресу ${mail}` : ''}.</p>
  <h2>8. Файлы cookie</h2><p>Сайт использует только технически необходимые cookie для поддержания сеанса входа. Рекламные и аналитические cookie не используются.</p>
  </div></section>`;
}

/* ---------- démarrage ---------- */
(async function start() {
  [S.data, S.cfg] = await Promise.all([fetch('/data.json').then(r => r.json()), api('GET', '/api/config').catch(() => ({}))]);
  try { S.user = (await api('GET', '/api/me')).user; } catch (e) { S.user = null; }
  renderShell(); render(); openStream();
})();
