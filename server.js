'use strict';
/* Chatterbox server: accounts, chat, presence and WebRTC call signalling.
   No npm dependencies. Realtime push uses Server-Sent Events, actions use JSON POSTs. */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC = __dirname;
const PRIVATE = new Set(['server.js', 'package.json', 'package-lock.json', 'README.md', 'data']);
const RING_MS = 45000;
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = path.join(DATA_DIR, 'db.json');

/* ---------- storage (one JSON file, written atomically) ---------- */
let db = { users: {}, sessions: {}, messages: {}, calls: {} };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))); } catch (e) { /* first run */ }
let saveTimer = null;
function writeNow() {
  clearTimeout(saveTimer); saveTimer = null;
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, DB_FILE);
}
const save = () => { if (!saveTimer) saveTimer = setTimeout(() => { try { writeNow(); } catch (e) { console.error('save failed', e); } }, 500); };
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { try { writeNow(); } catch (e) {} process.exit(0); });

/* ---------- helpers ---------- */
const rid = (n = 8) => crypto.randomBytes(n).toString('hex');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const chatId = (a, b) => [a, b].sort().join('_');
const isId = s => typeof s === 'string' && /^[a-f0-9]{16}$/.test(s);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const scrypt = (pw, salt) => new Promise((ok, no) => crypto.scrypt(pw, salt, 64, (e, k) => e ? no(e) : ok(k.toString('hex'))));
const safeEq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const blocked = (a, b) => (db.users[a] && db.users[a].settings.blocked.includes(b)) || (db.users[b] && db.users[b].settings.blocked.includes(a));
function iceServers() {
  try { if (process.env.ICE_SERVERS) return JSON.parse(process.env.ICE_SERVERS); } catch (e) { console.error('ICE_SERVERS is not valid JSON'); }
  return [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
}

/* ---------- realtime (SSE) ---------- */
const conns = new Map(); // userId -> Set<res>
const online = id => !!(conns.get(id) && conns.get(id).size);
function push(res, event, data) { res.write('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n'); }
function send(id, event, data) { const s = conns.get(id); if (s) for (const r of s) push(r, event, data); }
function sendAll(event, data) { for (const id of conns.keys()) send(id, event, data); }
setInterval(() => { for (const s of conns.values()) for (const r of s) r.write(': hb\n\n'); }, 25000);

function pub(u) {
  const hide = u.settings.hideSeen;
  return { id: u.id, username: u.username, name: u.name, about: u.about, hue: u.hue,
    online: hide ? false : online(u.id), lastSeen: hide ? null : u.lastSeen };
}
const unreadOf = (chat, uid) => (db.messages[chat] || []).filter(m => m.to === uid && !m.seen && !m.deleted).length;
function convoOf(chat, uid) {
  const list = db.messages[chat]; if (!list || !list.length) return null;
  const last = list[list.length - 1], other = (last.from === uid || last.from === 'echo') ? last.to : last.from;
  if (!db.users[other]) return null;
  return { id: chat, other, last: last.deleted ? 'This message was deleted' : last.text, lastAt: last.ts, lastFrom: last.from, unread: unreadOf(chat, uid) };
}
const callsOf = uid => Object.values(db.calls).filter(c => c.from === uid || c.to === uid).sort((a, b) => b.ts - a.ts).slice(0, 60);
const mineChats = uid => Object.keys(db.messages).filter(k => k.split('_').includes(uid));

/* ---------- http plumbing ---------- */
function json(res, code, obj, headers) {
  res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, headers));
  res.end(JSON.stringify(obj));
}
const bad = (res, msg, code = 400) => json(res, code, { error: msg });
function body(req) {
  return new Promise((ok, no) => {
    let s = ''; req.on('data', c => { s += c; if (s.length > 100000) { no(new Error('too large')); req.destroy(); } });
    req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { no(e); } });
    req.on('error', no);
  });
}
function cookies(req) { const o = {}; (req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return o; }
function authUser(req) {
  const t = cookies(req).cb; if (!t) return null;
  const s = db.sessions[sha(t)]; if (!s) return null;
  return db.users[s.uid] || null;
}
function startSession(req, res, uid) {
  const t = rid(32); db.sessions[sha(t)] = { uid, created: Date.now() }; save();
  const secure = req.headers['x-forwarded-proto'] === 'https' || req.socket.encrypted;
  return 'cb=' + t + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000' + (secure ? '; Secure' : '');
}
const attempts = new Map();
function tooMany(ip) { const a = attempts.get(ip); return a && a.n >= 10 && Date.now() - a.t < 600000; }
function fail(ip) { const a = attempts.get(ip); if (!a || Date.now() - a.t > 600000) attempts.set(ip, { n: 1, t: Date.now() }); else a.n++; }
const ipOf = req => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

/* ---------- API ---------- */
const open = {
  async 'POST /api/signup'(req, res, b) {
    const username = str(b.username, 20).toLowerCase(), name = str(b.name, 40), about = str(b.about, 80) || 'Hey there! I am using Chatterbox';
    const pw = typeof b.password === 'string' ? b.password : '', hue = Number.isInteger(b.hue) ? ((b.hue % 360) + 360) % 360 : 210;
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return bad(res, 'Username needs 3 to 20 letters, numbers or underscores.');
    if (!name) return bad(res, 'Please enter your name.');
    if (pw.length < 8 || pw.length > 100) return bad(res, 'Password needs at least 8 characters.');
    if (Object.values(db.users).some(u => u.username === username)) return bad(res, 'That username is taken.', 409);
    const id = rid(8), salt = rid(16);
    const u = db.users[id] = { id, username, name, about, hue, salt, hash: await scrypt(pw, salt), created: Date.now(), lastSeen: Date.now(), settings: { hideSeen: false, noReceipts: false, blocked: [], textSize: 'm', previews: true, dnd: false, cleared: {} } };
    save(); sendAll('user', { user: pub(u) });
    json(res, 200, { ok: true }, { 'Set-Cookie': startSession(req, res, id) });
  },
  async 'POST /api/login'(req, res, b) {
    const ip = ipOf(req); if (tooMany(ip)) return bad(res, 'Too many attempts. Try again in a few minutes.', 429);
    const u = Object.values(db.users).find(x => x.username === str(b.username, 20).toLowerCase());
    const ok = u && typeof b.password === 'string' && safeEq(await scrypt(b.password, u.salt), u.hash);
    if (!ok) { fail(ip); return bad(res, 'Wrong username or password.', 401); }
    json(res, 200, { ok: true }, { 'Set-Cookie': startSession(req, res, u.id) });
  }
};

const priv = {
  async 'POST /api/logout'(req, res, b, u) {
    const h = sha(cookies(req).cb); delete db.sessions[h]; save();
    const open = conns.get(u.id); if (open) for (const r of [...open]) if (r._sess === h) r.end();
    json(res, 200, { ok: true }, { 'Set-Cookie': 'cb=; Max-Age=0; Path=/' });
  },
  async 'GET /api/bootstrap'(req, res, b, u) {
    const convos = mineChats(u.id).map(c => convoOf(c, u.id)).filter(Boolean);
    json(res, 200, { me: Object.assign(pub(u), { settings: u.settings, online: true, lastSeen: u.lastSeen }), users: Object.values(db.users).map(pub), convos, calls: callsOf(u.id), iceServers: iceServers() });
  },
  async 'GET /api/events'(req, res, b, u) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 2500\n\n');
    let s = conns.get(u.id); if (!s) conns.set(u.id, s = new Set());
    const was = s.size > 0; res._sess = sha(cookies(req).cb); s.add(res);
    if (!was) sendAll('presence', { id: u.id, online: !u.settings.hideSeen, lastSeen: u.settings.hideSeen ? null : Date.now() });
    req.on('close', () => {
      s.delete(res);
      if (!s.size) { conns.delete(u.id); u.lastSeen = Date.now(); save(); sendAll('presence', { id: u.id, online: false, lastSeen: u.settings.hideSeen ? null : u.lastSeen }); }
    });
  },
  async 'GET /api/chat'(req, res, b, u, url) {
    const w = url.searchParams.get('with'); if (!isId(w) || !db.users[w]) return bad(res, 'Unknown user');
    json(res, 200, { messages: (db.messages[chatId(u.id, w)] || []).slice(-300).map(({ seen, ...m }) => m) });
  },
  async 'POST /api/send'(req, res, b, u) {
    const to = b.to, text = str(b.text, 2000);
    if (!isId(to) || !db.users[to]) return bad(res, 'Unknown user');
    if (!text) return bad(res, 'Empty message');
    if (blocked(u.id, to)) return bad(res, "You can't message this person.", 403);
    const chat = chatId(u.id, to);
    const m = { id: rid(6), chat, from: u.id, to, text, ts: Date.now(), reply: null, reacts: {}, deleted: false, read: false, seen: false };
    if (b.reply && typeof b.reply === 'object') m.reply = { name: str(b.reply.name, 40), text: str(b.reply.text, 80) };
    (db.messages[chat] = db.messages[chat] || []).push(m); save();
    const { seen, ...out } = m;
    if (to === u.id) {
      m.seen = true; m.read = true; out.read = true;
      const e = { id: rid(6), chat, from: 'echo', to: u.id, text, ts: m.ts + 1, reply: null, reacts: {}, deleted: false, read: true, seen: true };
      db.messages[chat].push(e); save();
      send(u.id, 'msg', { m: out, unread: 0 }); send(u.id, 'msg', { m: e, unread: 0 });
      return json(res, 200, { m: out });
    }
    send(u.id, 'msg', { m: out, unread: 0 }); send(to, 'msg', { m: out, unread: unreadOf(chat, to) });
    json(res, 200, { m: out });
  },
  async 'POST /api/react'(req, res, b, u) {
    const m = findMsg(b.chat, b.id, u); if (!m) return bad(res, 'Not found', 404);
    if (m.deleted) return bad(res, 'Deleted');
    const e = str(b.emoji, 8); if (!e) return bad(res, 'Bad emoji');
    if (m.reacts[u.id] === e) delete m.reacts[u.id]; else m.reacts[u.id] = e;
    save(); emitUp(m); json(res, 200, { ok: true });
  },
  async 'POST /api/delete'(req, res, b, u) {
    const m = findMsg(b.chat, b.id, u); if (!m || m.from !== u.id) return bad(res, 'Not found', 404);
    m.deleted = true; m.text = ''; m.reacts = {}; m.reply = null; save(); emitUp(m); json(res, 200, { ok: true });
  },
  async 'POST /api/read'(req, res, b, u) {
    if (typeof b.chat !== 'string' || !b.chat.split('_').includes(u.id)) return bad(res, 'Not found', 404);
    const list = db.messages[b.chat] || [];
    let changed = false;
    for (const m of list) if (m.to === u.id && !m.seen) { m.seen = true; changed = true; if (!u.settings.noReceipts) { m.read = true; emitUp(m); } }
    if (changed) save();
    send(u.id, 'convo', { chat: b.chat, unread: 0 }); json(res, 200, { ok: true });
  },
  async 'POST /api/typing'(req, res, b, u) {
    if (isId(b.to) && db.users[b.to] && !blocked(u.id, b.to)) send(b.to, 'typing', { from: u.id });
    json(res, 200, { ok: true });
  },
  async 'POST /api/signal'(req, res, b, u) { return signal(res, b, u); },
  async 'POST /api/profile'(req, res, b, u) {
    const name = str(b.name, 40); if (!name) return bad(res, 'Please enter your name.');
    u.name = name; u.about = str(b.about, 80); if (Number.isInteger(b.hue)) u.hue = ((b.hue % 360) + 360) % 360;
    save(); sendAll('user', { user: pub(u) }); json(res, 200, { ok: true });
  },
  async 'POST /api/settings'(req, res, b, u) {
    if (typeof b.hideSeen === 'boolean') u.settings.hideSeen = b.hideSeen;
    if (typeof b.noReceipts === 'boolean') u.settings.noReceipts = b.noReceipts;
    const st = u.settings;
    if (['s', 'm', 'l'].includes(b.textSize)) st.textSize = b.textSize;
    if (typeof b.previews === 'boolean') st.previews = b.previews;
    if (typeof b.dnd === 'boolean') st.dnd = b.dnd;
    if (isId(b.clearChat) && db.users[b.clearChat]) { st.cleared = st.cleared || {}; st.cleared[chatId(u.id, b.clearChat)] = Date.now(); }
    save(); sendAll('user', { user: pub(u) }); json(res, 200, { settings: u.settings });
  },
  async 'POST /api/username'(req, res, b, u) {
    const nu = str(b.username, 20).toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(nu)) return bad(res, 'Username needs 3 to 20 letters, numbers or underscores.');
    if (Object.values(db.users).some(x => x.username === nu && x.id !== u.id)) return bad(res, 'That username is taken.', 409);
    u.username = nu; save(); sendAll('user', { user: pub(u) }); json(res, 200, { ok: true });
  },
  async 'POST /api/block'(req, res, b, u) {
    if (!isId(b.id) || !db.users[b.id]) return bad(res, 'Unknown user');
    const s = u.settings.blocked, i = s.indexOf(b.id);
    if (b.block && i < 0) s.push(b.id); if (!b.block && i >= 0) s.splice(i, 1);
    save(); json(res, 200, { blocked: s });
  },
  async 'POST /api/password'(req, res, b, u) {
    if (typeof b.new !== 'string' || b.new.length < 8 || b.new.length > 100) return bad(res, 'New password needs at least 8 characters.');
    if (typeof b.old !== 'string' || !safeEq(await scrypt(b.old, u.salt), u.hash)) return bad(res, 'Current password is wrong.', 401);
    u.salt = rid(16); u.hash = await scrypt(b.new, u.salt);
    const keep = sha(cookies(req).cb);
    for (const k of Object.keys(db.sessions)) if (db.sessions[k].uid === u.id && k !== keep) delete db.sessions[k];
    save(); json(res, 200, { ok: true });
  },
  async 'POST /api/delete-account'(req, res, b, u) {
    if (typeof b.password !== 'string' || !safeEq(await scrypt(b.password, u.salt), u.hash)) return bad(res, 'Password is wrong.', 401);
    for (const c of mineChats(u.id)) delete db.messages[c];
    for (const k of Object.keys(db.sessions)) if (db.sessions[k].uid === u.id) delete db.sessions[k];
    for (const k of Object.keys(db.calls)) if (db.calls[k].from === u.id || db.calls[k].to === u.id) delete db.calls[k];
    for (const o of Object.values(db.users)) o.settings.blocked = o.settings.blocked.filter(x => x !== u.id);
    delete db.users[u.id]; save();
    const s = conns.get(u.id); if (s) for (const r of s) r.end(); conns.delete(u.id);
    sendAll('userx', { id: u.id });
    json(res, 200, { ok: true }, { 'Set-Cookie': 'cb=; Max-Age=0; Path=/' });
  }
};

function findMsg(chat, id, u) {
  if (typeof chat !== 'string' || !chat.split('_').includes(u.id)) return null;
  return (db.messages[chat] || []).find(m => m.id === id) || null;
}
function emitUp(m) {
  const { seen, ...out } = m;
  send(m.from, 'msgup', { m: out, unread: unreadOf(m.chat, m.from) }); send(m.to, 'msgup', { m: out, unread: unreadOf(m.chat, m.to) });
}

/* ---------- calls: the server only relays signalling; audio and video flow peer to peer ---------- */
const ringTimers = new Map();
function callUpdate(c) { save(); send(c.from, 'call', { call: c }); send(c.to, 'call', { call: c }); }
function finish(c, state) {
  c.state = state; c.endedAt = Date.now(); clearTimeout(ringTimers.get(c.id)); ringTimers.delete(c.id); callUpdate(c);
}
function signal(res, b, u) {
  const { to, callId, type, data } = b;
  if (!isId(to) || !db.users[to] || to === u.id) return bad(res, 'Unknown user');
  if (!['invite', 'answer', 'ice', 'decline', 'end'].includes(type)) return bad(res, 'Bad signal');
  if (type === 'invite') {
    if (!isId(callId)) return bad(res, 'Bad call id');
    const c = db.calls[callId] = { id: callId, from: u.id, to, video: !!(data && data.video), state: 'ringing', ts: Date.now(), answeredAt: null, endedAt: null };
    if (blocked(u.id, to)) { c.state = 'missed'; c.endedAt = Date.now(); save(); send(u.id, 'call', { call: c }); return json(res, 200, { delivered: false, reason: 'unavailable' }); }
    if (!online(to)) { c.state = 'missed'; c.endedAt = Date.now(); callUpdate(c); return json(res, 200, { delivered: false, reason: 'offline' }); }
    ringTimers.set(c.id, setTimeout(() => { if (c.state === 'ringing') { finish(c, 'missed'); send(c.from, 'signal', { from: c.to, callId: c.id, type: 'end', data: { reason: 'noanswer' } }); } }, RING_MS));
    callUpdate(c); send(to, 'signal', { from: u.id, callId, type, data });
    return json(res, 200, { delivered: true });
  }
  const c = db.calls[callId];
  if (!c || (c.from !== u.id && c.to !== u.id) || (c.from !== to && c.to !== to)) return bad(res, 'Unknown call', 404);
  if (c.state !== 'ringing' && c.state !== 'active') return json(res, 200, { ok: true });
  if (type === 'answer' && c.state === 'ringing' && u.id === c.to) { c.state = 'active'; c.answeredAt = Date.now(); clearTimeout(ringTimers.get(c.id)); callUpdate(c); }
  else if (type === 'decline' && c.state === 'ringing' && u.id === c.to) finish(c, 'declined');
  else if (type === 'end') finish(c, c.state === 'active' ? 'ended' : (u.id === c.from ? 'missed' : 'declined'));
  send(to, 'signal', { from: u.id, callId, type, data });
  json(res, 200, { ok: true });
}

async function api(req, res, url) {
  const key = req.method + ' ' + url.pathname;
  let h = open[key], u = null;
  if (!h) { h = priv[key]; if (!h) return bad(res, 'Not found', 404); u = authUser(req); if (!u) return bad(res, 'Please log in.', 401); }
  const b = req.method === 'POST' ? await body(req).catch(() => null) : {};
  if (b === null) return bad(res, 'Bad request');
  return h(req, res, b, u, url);
}

/* ---------- static files ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon' };
function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname); if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC + path.sep) || PRIVATE.has(path.relative(PUBLIC, file).split(path.sep)[0])) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(self)');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'");
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    return serveStatic(req, res, url);
  } catch (e) { console.error(e); if (!res.headersSent) bad(res, 'Server error', 500); else res.end(); }
}).listen(PORT, () => console.log('Chatterbox running on http://localhost:' + PORT));
