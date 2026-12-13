'use strict';
/* ЯМ — Языковой мост : serveur (Express + PostgreSQL) */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const nodemailer = require('nodemailer');
const { q, migrate } = require('./db');

const env = process.env;
const PORT = Number(env.PORT || 3000);
const BASE_URL = (env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const SECURE = BASE_URL.startsWith('https://');
const SECRET = env.APP_SECRET || 'dev-secret-change-me';
const UPLOAD_DIR = env.UPLOAD_DIR || path.join(__dirname, 'uploads');
const DEV_LOGIN = env.DEV_LOGIN === 'true';
const ADMIN_EMAILS = (env.ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const DEFAULT_DOMAINS = 'yandex.ru,ya.ru,yandex.com,yandex.by,yandex.kz,mail.ru,inbox.ru,list.ru,bk.ru,internet.ru,rambler.ru,lenta.ru,ro.ru,autorambler.ru,myrambler.ru';
const ALLOWED_DOMAINS = (env.ALLOWED_EMAIL_DOMAINS || DEFAULT_DOMAINS).split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'data.json'), 'utf8'));
const COUNTRY_CODES = new Set(DATA.countries.map(c => c.code));
const LANG_CODES = new Set(Object.keys(DATA.langs));
const LANG_ROOMS = ['ru', 'en', 'fr', 'ar', 'zh', 'es', 'pt'];

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '50kb' }));
/* les erreurs des fonctions async remontent au gestionnaire d'erreurs */
for (const m of ['get', 'post', 'put', 'delete']) {
  const orig = app[m].bind(app);
  app[m] = (p, ...hs) => (hs.length === 0 ? orig(p) : orig(p, ...hs.map(h => (typeof h === 'function' && h.length < 4 ? (req, res, next) => Promise.resolve(h(req, res, next)).catch(next) : h))));
}

/* ---------- headers de sécurité ---------- */
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: https://avatars.yandex.net; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  if (SECURE) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  next();
});

/* ---------- utilitaires ---------- */
const sha = s => crypto.createHmac('sha256', SECRET).update(String(s)).digest('hex');
function cookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(p => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
function setCookie(res, name, value, maxAgeSec) {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSec}`];
  if (SECURE) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const bad = (res, code, msg) => res.status(code).json({ error: msg });

/* limite de débit simple en mémoire */
const hits = new Map();
function limit(key, max, windowMs) {
  const now = Date.now();
  const h = hits.get(key) || { n: 0, t: now };
  if (now - h.t > windowMs) { h.n = 0; h.t = now; }
  h.n++; hits.set(key, h);
  return h.n <= max;
}
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (now - h.t > 3600e3) hits.delete(k); }, 600e3).unref();

/* protection CSRF : les requêtes qui modifient doivent venir du site lui-même */
app.use((req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin || req.headers.referer || '';
  try {
    if (new URL(origin).host !== new URL(BASE_URL).host) return bad(res, 403, 'origin');
  } catch { return bad(res, 403, 'origin'); }
  next();
});

/* ---------- sessions ---------- */
async function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await q('INSERT INTO sessions(token,user_id,expires_at) VALUES($1,$2,now()+interval \'30 days\')', [sha(token), userId]);
  setCookie(res, 'sid', token, 30 * 86400);
}
app.use(async (req, res, next) => {
  req.user = null;
  const t = cookies(req).sid;
  if (!t) return next();
  try {
    const r = await q('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=$1 AND s.expires_at>now()', [sha(t)]);
    if (r.rows[0] && !r.rows[0].banned) req.user = r.rows[0];
  } catch (e) { console.error(e); }
  next();
});
const auth = (req, res, next) => (req.user ? next() : bad(res, 401, 'auth'));
const ready = (req, res, next) => (req.user && req.user.consent_at && req.user.name ? next() : bad(res, 403, 'profile'));
const admin = (req, res, next) => (req.user && req.user.role === 'admin' ? next() : bad(res, 403, 'admin'));

function publicUser(u) {
  if (!u) return null;
  return { id: u.id, name: u.name, country: u.country, bio: u.bio, speaks: u.speaks, learns: u.learns, avatar: u.avatar, role: u.role, inTandem: u.in_tandem, email: u.email, consent: !!u.consent_at, createdAt: u.created_at };
}

async function upsertUser({ email, yandexId, name, avatar }) {
  email = email ? email.toLowerCase() : null;
  let u = null;
  if (yandexId) u = (await q('SELECT * FROM users WHERE yandex_id=$1', [yandexId])).rows[0];
  if (!u && email) u = (await q('SELECT * FROM users WHERE email=$1', [email])).rows[0];
  const role = email && ADMIN_EMAILS.includes(email) ? 'admin' : null;
  if (u) {
    u = (await q(`UPDATE users SET yandex_id=COALESCE(yandex_id,$2), email=COALESCE(email,$3), avatar=COALESCE($4,avatar),
      name=CASE WHEN name='' THEN $5 ELSE name END, role=COALESCE($6,role) WHERE id=$1 RETURNING *`,
      [u.id, yandexId || null, email, avatar || null, name || '', role])).rows[0];
  } else {
    u = (await q('INSERT INTO users(email,yandex_id,name,avatar,role) VALUES($1,$2,$3,$4,$5) RETURNING *',
      [email, yandexId || null, name || '', avatar || null, role || 'member'])).rows[0];
  }
  return u;
}

/* ---------- e-mail ---------- */
const mailer = env.SMTP_HOST ? nodemailer.createTransport({
  host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 465), secure: Number(env.SMTP_PORT || 465) === 465,
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  connectionTimeout: 12000, greetingTimeout: 10000, socketTimeout: 15000,
}) : null;

app.post('/api/auth/email/start', async (req, res) => {
  const email = str(req.body.email, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad(res, 400, 'email');
  const domain = email.split('@')[1];
  if (!ALLOWED_DOMAINS.includes('*') && !ALLOWED_DOMAINS.includes(domain) && !ADMIN_EMAILS.includes(email)) return bad(res, 400, 'domain');
  if (!limit('ip:' + req.ip, 10, 3600e3) || !limit('em:' + email, 4, 900e3)) return bad(res, 429, 'rate');
  const code = String(crypto.randomInt(100000, 1000000));
  await q(`INSERT INTO otps(email,code_hash,expires_at,attempts) VALUES($1,$2,now()+interval '10 minutes',0)
    ON CONFLICT(email) DO UPDATE SET code_hash=$2, expires_at=now()+interval '10 minutes', attempts=0`, [email, sha(email + ':' + code)]);
  if (DEV_LOGIN && !mailer) { console.log(`[DEV] code pour ${email} : ${code}`); return res.json({ ok: true }); }
  try {
    await mailer.sendMail({
      from: env.MAIL_FROM || env.SMTP_USER, to: email,
      subject: `Код входа ЯМ — Языковой мост: ${code}`,
      text: `Ваш код для входа на сайт «Языковой мост»: ${code}\nКод действует 10 минут.\n\nVotre code de connexion : ${code}\nYour sign-in code: ${code}`,
    });
    res.json({ ok: true });
  } catch (e) { console.error('mail', e.code || '', e.message); bad(res, 502, 'mail'); }
});

app.post('/api/auth/email/verify', async (req, res) => {
  const email = str(req.body.email, 200).toLowerCase();
  const code = str(req.body.code, 10);
  if (!limit('vf:' + req.ip, 30, 900e3)) return bad(res, 429, 'rate');
  const r = (await q('SELECT * FROM otps WHERE email=$1', [email])).rows[0];
  if (!r || new Date(r.expires_at) < new Date() || r.attempts >= 5) return bad(res, 400, 'expired');
  if (r.code_hash !== sha(email + ':' + code)) {
    await q('UPDATE otps SET attempts=attempts+1 WHERE email=$1', [email]);
    return bad(res, 400, 'code');
  }
  await q('DELETE FROM otps WHERE email=$1', [email]);
  const u = await upsertUser({ email });
  if (u.banned) return bad(res, 403, 'banned');
  await createSession(res, u.id);
  res.json({ user: publicUser(u) });
});

/* ---------- Yandex ID ---------- */
app.get('/auth/yandex', (req, res) => {
  if (!env.YANDEX_CLIENT_ID) return res.redirect('/#/login?error=yandex');
  const state = crypto.randomBytes(16).toString('hex');
  setCookie(res, 'ystate', state, 600);
  const u = new URL('https://oauth.yandex.ru/authorize');
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('client_id', env.YANDEX_CLIENT_ID);
  u.searchParams.set('redirect_uri', BASE_URL + '/auth/yandex/callback');
  u.searchParams.set('state', state);
  res.redirect(u.toString());
});

app.get('/auth/yandex/callback', async (req, res) => {
  try {
    const { code, state } = req.query;
    if (!code || !state || state !== cookies(req).ystate) return res.redirect('/#/login?error=yandex');
    setCookie(res, 'ystate', '', 0);
    const tok = await fetch('https://oauth.yandex.ru/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code: String(code), client_id: env.YANDEX_CLIENT_ID, client_secret: env.YANDEX_CLIENT_SECRET }),
    }).then(r => r.json());
    if (!tok.access_token) throw new Error('token ' + JSON.stringify(tok));
    const info = await fetch('https://login.yandex.ru/info?format=json', { headers: { Authorization: 'OAuth ' + tok.access_token } }).then(r => r.json());
    if (!info.id) throw new Error('info');
    const avatar = info.default_avatar_id && !info.is_avatar_empty ? `https://avatars.yandex.net/get-yapic/${info.default_avatar_id}/islands-200` : null;
    const u = await upsertUser({ yandexId: String(info.id), email: info.default_email || null, name: info.first_name || info.display_name || '', avatar });
    if (u.banned) return res.redirect('/#/login?error=banned');
    await createSession(res, u.id);
    res.redirect(u.consent_at ? '/#/' : '/#/profile');
  } catch (e) { console.error('yandex', e.message); res.redirect('/#/login?error=yandex'); }
});

app.post('/api/logout', async (req, res) => {
  const t = cookies(req).sid;
  if (t) await q('DELETE FROM sessions WHERE token=$1', [sha(t)]);
  setCookie(res, 'sid', '', 0);
  res.json({ ok: true });
});

app.get('/api/config', (req, res) => res.json({ yandex: !!env.YANDEX_CLIENT_ID, domains: ALLOWED_DOMAINS, devLogin: DEV_LOGIN && !mailer, operator: env.OPERATOR_NAME || 'Louis Kantala Sansi', contact: env.CONTACT_EMAIL || '', site: BASE_URL }));
app.get('/api/me', (req, res) => res.json({ user: publicUser(req.user) }));

/* ---------- profil ---------- */
app.put('/api/profile', auth, async (req, res) => {
  const b = req.body;
  const name = str(b.name, 60);
  const country = COUNTRY_CODES.has(b.country) ? b.country : null;
  const langs = a => (Array.isArray(a) ? [...new Set(a.filter(x => LANG_CODES.has(x)))].slice(0, 6) : []);
  const speaks = langs(b.speaks), learns = langs(b.learns).filter(l => !speaks.includes(l));
  if (!name || !country || !speaks.length) return bad(res, 400, 'fields');
  if (!req.user.consent_at && b.consent !== true) return bad(res, 400, 'consent');
  const u = (await q(`UPDATE users SET name=$2,country=$3,bio=$4,speaks=$5,learns=$6,in_tandem=$7,consent_at=COALESCE(consent_at,now()) WHERE id=$1 RETURNING *`,
    [req.user.id, name, country, str(b.bio, 300), speaks, learns, b.inTandem !== false])).rows[0];
  res.json({ user: publicUser(u) });
});

app.delete('/api/profile', auth, async (req, res) => {
  await q('DELETE FROM users WHERE id=$1', [req.user.id]);
  setCookie(res, 'sid', '', 0);
  res.json({ ok: true });
});

/* ---------- statistiques publiques ---------- */
app.get('/api/stats', async (req, res) => {
  const r = await q(`SELECT
    (SELECT count(*) FROM users WHERE consent_at IS NOT NULL AND NOT banned)::int AS members,
    (SELECT count(DISTINCT l) FROM users, unnest(speaks) l WHERE consent_at IS NOT NULL AND NOT banned)::int AS languages,
    (SELECT count(DISTINCT country) FROM users WHERE consent_at IS NOT NULL AND NOT banned AND country IS NOT NULL)::int AS countries,
    (SELECT count(*) FROM events WHERE starts_at>now())::int AS upcoming,
    (SELECT count(*) FROM events WHERE starts_at<=now())::int AS past`);
  const c = await q(`SELECT country AS code, count(*)::int AS n FROM users WHERE consent_at IS NOT NULL AND NOT banned AND country IS NOT NULL GROUP BY country ORDER BY n DESC`);
  const l = await q(`SELECT l AS code, count(*)::int AS n FROM users, unnest(speaks) l WHERE consent_at IS NOT NULL AND NOT banned GROUP BY l ORDER BY n DESC`);
  res.json({ ...r.rows[0], countries_list: c.rows, languages_list: l.rows });
});

/* ---------- tandems (membres connectés uniquement) ---------- */
app.get('/api/tandem', ready, async (req, res) => {
  const speak = LANG_CODES.has(req.query.speak) ? req.query.speak : null;
  const learn = LANG_CODES.has(req.query.learn) ? req.query.learn : null;
  if (!speak || !learn) return bad(res, 400, 'langs');
  const r = await q(`SELECT id,name,country,bio,speaks,learns,avatar, ($2 = ANY(learns)) AS best FROM users
    WHERE consent_at IS NOT NULL AND NOT banned AND in_tandem AND id<>$1 AND $3 = ANY(speaks)
    ORDER BY best DESC, created_at DESC LIMIT 30`, [req.user.id, speak, learn]);
  res.json({ people: r.rows });
});

/* ---------- rencontres ---------- */
app.get('/api/events', async (req, res) => {
  const uid = req.user ? req.user.id : 0;
  const r = await q(`SELECT e.*, (SELECT count(*) FROM registrations r WHERE r.event_id=e.id)::int AS count,
    EXISTS(SELECT 1 FROM registrations r WHERE r.event_id=e.id AND r.user_id=$1) AS registered
    FROM events e WHERE e.starts_at > now() - interval '60 days' ORDER BY e.starts_at`, [uid]);
  const rows = r.rows.map(e => ({ ...e, link: e.registered || (req.user && req.user.role === 'admin') ? e.link : '' }));
  res.json({ events: rows });
});
app.post('/api/events/:id/register', ready, async (req, res) => {
  const id = Number(req.params.id);
  const e = (await q('SELECT e.*, (SELECT count(*) FROM registrations r WHERE r.event_id=e.id)::int AS count FROM events e WHERE id=$1', [id])).rows[0];
  if (!e) return bad(res, 404, 'event');
  if (new Date(e.starts_at) < new Date()) return bad(res, 400, 'past');
  if (e.capacity && e.count >= e.capacity) return bad(res, 400, 'full');
  await q('INSERT INTO registrations(event_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [id, req.user.id]);
  res.json({ ok: true });
});
app.delete('/api/events/:id/register', ready, async (req, res) => {
  await q('DELETE FROM registrations WHERE event_id=$1 AND user_id=$2', [Number(req.params.id), req.user.id]);
  res.json({ ok: true });
});

/* ---------- photos ---------- */
app.get('/api/photos', async (req, res) => res.json({ photos: (await q('SELECT * FROM photos ORDER BY id DESC LIMIT 60')).rows }));
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, f, cb) => cb(null, crypto.randomBytes(12).toString('hex') + ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }[f.mimetype] || '')),
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, f, cb) => cb(null, ['image/jpeg', 'image/png', 'image/webp'].includes(f.mimetype)),
});
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', setHeaders: r => r.setHeader('Content-Disposition', 'inline') }));

/* ---------- chat ---------- */
const clients = new Set(); // {res, user}
function roomAllowed(room, user) {
  if (room === 'general') return true;
  if (room.startsWith('lang-')) return LANG_ROOMS.includes(room.slice(5));
  const m = /^dm-(\d+)-(\d+)$/.exec(room);
  return !!m && (Number(m[1]) === user.id || Number(m[2]) === user.id);
}
function broadcast(room, payload) {
  const data = `data: ${JSON.stringify(payload)}\n\n`;
  for (const c of clients) if (roomAllowed(room, c.user)) c.res.write(data);
}
app.get('/api/chat/rooms', ready, async (req, res) => {
  const dms = await q(`SELECT DISTINCT m.room FROM messages m WHERE m.room ~ '^dm-' AND (m.room LIKE $1 OR m.room LIKE $2)`, [`dm-${req.user.id}-%`, `dm-%-${req.user.id}`]);
  const ids = dms.rows.map(r => r.room.slice(3).split('-').map(Number).find(x => x !== req.user.id) ?? req.user.id);
  const names = ids.length ? (await q('SELECT id,name,avatar FROM users WHERE id = ANY($1)', [ids])).rows : [];
  res.json({ rooms: ['general', ...LANG_ROOMS.map(l => 'lang-' + l)], dms: dms.rows.map((r, i) => ({ room: r.room, user: names.find(n => n.id === ids[i]) || null })) });
});
app.get('/api/users/:id', ready, async (req, res) => {
  const u = (await q('SELECT id,name,avatar,country FROM users WHERE id=$1 AND NOT banned', [Number(req.params.id)])).rows[0];
  if (!u) return bad(res, 404, 'user');
  res.json({ user: u });
});
app.post('/api/chat/dm/:uid', ready, async (req, res) => {
  const other = Number(req.params.uid);
  const o = (await q('SELECT id FROM users WHERE id=$1 AND NOT banned', [other])).rows[0];
  if (!o || other === req.user.id) return bad(res, 400, 'user');
  const [a, b] = [req.user.id, other].sort((x, y) => x - y);
  res.json({ room: `dm-${a}-${b}` });
});
app.get('/api/chat/:room/messages', ready, async (req, res) => {
  const room = req.params.room;
  if (!roomAllowed(room, req.user)) return bad(res, 403, 'room');
  const r = await q(`SELECT m.id,m.room,m.body,m.created_at,m.user_id,u.name,u.avatar,u.country FROM messages m JOIN users u ON u.id=m.user_id
    WHERE m.room=$1 AND NOT m.deleted ORDER BY m.id DESC LIMIT 80`, [room]);
  res.json({ messages: r.rows.reverse() });
});
app.post('/api/chat/:room', ready, async (req, res) => {
  const room = req.params.room;
  if (!roomAllowed(room, req.user)) return bad(res, 403, 'room');
  const body = str(req.body.body, 1000);
  if (!body) return bad(res, 400, 'empty');
  if (!limit('msg:' + req.user.id, 20, 60e3)) return bad(res, 429, 'rate');
  const m = (await q('INSERT INTO messages(room,user_id,body) VALUES($1,$2,$3) RETURNING id,room,body,created_at,user_id', [room, req.user.id, body])).rows[0];
  const msg = { ...m, name: req.user.name, avatar: req.user.avatar, country: req.user.country };
  broadcast(room, { type: 'message', message: msg });
  res.json({ message: msg });
});
app.get('/api/chat/stream', ready, (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 3000\n\n');
  const c = { res, user: req.user };
  clients.add(c);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ping); clients.delete(c); });
});

/* ---------- administration (Louis) ---------- */
function eventFields(b) {
  const starts = new Date(b.startsAt);
  if (!str(b.title, 140) || isNaN(starts)) return null;
  const cap = Number(b.capacity);
  return [str(b.title, 140), str(b.description, 2000), starts.toISOString(), b.format === 'on' ? 'on' : 'off', str(b.place, 200), str(b.link, 300), str(b.languages, 100), cap > 0 ? Math.floor(cap) : null];
}
app.post('/api/admin/events', admin, async (req, res) => {
  const f = eventFields(req.body); if (!f) return bad(res, 400, 'fields');
  res.json({ event: (await q('INSERT INTO events(title,description,starts_at,format,place,link,languages,capacity) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *', f)).rows[0] });
});
app.put('/api/admin/events/:id', admin, async (req, res) => {
  const f = eventFields(req.body); if (!f) return bad(res, 400, 'fields');
  res.json({ event: (await q('UPDATE events SET title=$1,description=$2,starts_at=$3,format=$4,place=$5,link=$6,languages=$7,capacity=$8 WHERE id=$9 RETURNING *', [...f, Number(req.params.id)])).rows[0] });
});
app.delete('/api/admin/events/:id', admin, async (req, res) => { await q('DELETE FROM events WHERE id=$1', [Number(req.params.id)]); res.json({ ok: true }); });
app.get('/api/admin/events/:id/registrations', admin, async (req, res) => {
  res.json({ people: (await q('SELECT u.id,u.name,u.email,u.country FROM registrations r JOIN users u ON u.id=r.user_id WHERE r.event_id=$1 ORDER BY r.created_at', [Number(req.params.id)])).rows });
});
app.get('/api/admin/users', admin, async (req, res) => {
  res.json({ users: (await q('SELECT id,name,email,country,speaks,learns,role,banned,created_at FROM users ORDER BY id DESC LIMIT 500')).rows });
});
app.post('/api/admin/users/:id/ban', admin, async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return bad(res, 400, 'self');
  await q('UPDATE users SET banned=$2 WHERE id=$1', [id, req.body.banned !== false]);
  await q('DELETE FROM sessions WHERE user_id=$1', [id]);
  res.json({ ok: true });
});
app.delete('/api/admin/messages/:id', admin, async (req, res) => {
  const m = (await q('UPDATE messages SET deleted=true WHERE id=$1 RETURNING id,room', [Number(req.params.id)])).rows[0];
  if (m) broadcast(m.room, { type: 'delete', id: m.id, room: m.room });
  res.json({ ok: true });
});
app.post('/api/admin/photos', admin, upload.single('photo'), async (req, res) => {
  if (!req.file) return bad(res, 400, 'file');
  res.json({ photo: (await q('INSERT INTO photos(file,caption) VALUES($1,$2) RETURNING *', [req.file.filename, str(req.body.caption, 200)])).rows[0] });
});
app.delete('/api/admin/photos/:id', admin, async (req, res) => {
  const p = (await q('DELETE FROM photos WHERE id=$1 RETURNING file', [Number(req.params.id)])).rows[0];
  if (p) fs.unlink(path.join(UPLOAD_DIR, path.basename(p.file)), () => {});
  res.json({ ok: true });
});

/* ---------- fichiers du site ---------- */
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
app.use('/api', (req, res) => bad(res, 404, 'not found'));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.use((err, req, res, next) => { console.error(err); bad(res, 500, 'server'); });

migrate().then(() => {
  app.listen(PORT, '127.0.0.1', () => console.log(`ЯМ en ligne sur ${BASE_URL} (port ${PORT})`));
}).catch(e => { console.error('Base de données inaccessible :', e.message); process.exit(1); });
