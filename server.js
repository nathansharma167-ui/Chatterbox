'use strict';
/* Chatterbox server: accounts, chat, presence and WebRTC call signalling.
   No npm dependencies. Realtime push uses Server-Sent Events, actions use JSON POSTs. */
const https = require('https'), http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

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

if (!db.socialMig) {
  for (const k of Object.keys(db.messages)) { const [a, b] = k.split('_'); if (a !== b && db.users[a] && db.users[b] && !(db.users[a].settings.blocked || []).includes(b) && !(db.users[b].settings.blocked || []).includes(a)) for (const [x, y] of [[a, b], [b, a]]) { const f = (db.users[x].social = db.users[x].social || { friends: [], inc: [], out: [] }).friends; if (!f.includes(y)) f.push(y); } }
  db.socialMig = true;
}

/* ---------- web push: calls and messages reach people when the app is closed. No dependencies. ---------- */
const b64u = buf => Buffer.from(buf).toString('base64url');
const PUSH_HOSTS = /^https:\/\/(?:[\w-]+\.)*(?:push\.apple\.com|fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//;
let vapid = null;
function getVapid() {
  if (vapid) return vapid;
  let pub = process.env.VAPID_PUBLIC, priv = process.env.VAPID_PRIVATE;
  if (!pub || !priv) {
    if (db.vapid && db.vapid.pub) { pub = db.vapid.pub; priv = db.vapid.priv; }
    else { const jwk = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ format: 'jwk' }); pub = b64u(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')])); priv = jwk.d; db.vapid = { pub, priv }; save(); }
  }
  const raw = Buffer.from(pub, 'base64url');
  const key = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(raw.subarray(1, 33)), y: b64u(raw.subarray(33, 65)), d: priv }, format: 'jwk' });
  return (vapid = { pub, key });
}
function vapidAuth(endpoint) {
  const v = getVapid(), head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const claims = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: process.env.VAPID_SUBJECT || 'mailto:chatterbox@example.com' }));
  const sig = crypto.sign('sha256', Buffer.from(head + '.' + claims), { key: v.key, dsaEncoding: 'ieee-p1363' });
  return 'vapid t=' + head + '.' + claims + '.' + b64u(sig) + ', k=' + v.pub;
}
function encryptPush(sub, text) { /* RFC 8291, aes128gcm */
  const ua = Buffer.from(sub.keys.p256dh, 'base64url'), auth = Buffer.from(sub.keys.auth, 'base64url');
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys(); const asPub = ecdh.getPublicKey(), secret = ecdh.computeSecret(ua), salt = crypto.randomBytes(16);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', secret, auth, Buffer.concat([Buffer.from('WebPush: info\0'), ua, asPub]), 32));
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, ct]);
}
function pushTo(userId, payload) {
  const u = db.users[userId]; if (!u || !u.push || !u.push.length) return;
  const text = JSON.stringify(payload), call = payload.type === 'call';
  for (const sub of [...u.push]) {
    let data; try { data = encryptPush(sub, text); } catch (e) { continue; }
    try {
      const url = new URL(sub.endpoint);
      const rq = https.request({ method: 'POST', hostname: url.hostname, port: url.port || 443, path: url.pathname + url.search, headers: { Authorization: vapidAuth(sub.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', 'Content-Length': data.length, TTL: call ? '45' : '86400', Urgency: call ? 'high' : 'normal' } }, r => {
        r.resume(); if (r.statusCode === 404 || r.statusCode === 410) { u.push = u.push.filter(x => x.endpoint !== sub.endpoint); save(); }
      });
      rq.on('error', () => { }); rq.setTimeout(8000, () => rq.destroy()); rq.end(data);
    } catch (e) { /* bad endpoint */ }
  }
}
const pending = new Map(); // callId -> signals waiting for a callee whose app is closed

/* ---------- helpers ---------- */
const rid = (n = 8) => crypto.randomBytes(n).toString('hex');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const chatId = (a, b) => [a, b].sort().join('_');
const isId = s => typeof s === 'string' && /^[a-f0-9]{16}$/.test(s);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const scrypt = (pw, salt) => new Promise((ok, no) => crypto.scrypt(pw, salt, 64, (e, k) => e ? no(e) : ok(k.toString('hex'))));
const safeEq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const soc = u => u.social || (u.social = { friends: [], inc: [], out: [] });
const areFriends = (a, b) => !!(db.users[a] && db.users[b] && soc(db.users[a]).friends.includes(b));
const unlist = (arr, x) => { const i = arr.indexOf(x); if (i >= 0) arr.splice(i, 1); };
const sendSocial = id => { const u = db.users[id]; if (u) send(id, 'social', { social: soc(u) }); };
function unfriend(a, b) { for (const [x, y] of [[a, b], [b, a]]) { const u = db.users[x]; if (!u) continue; const s = soc(u); unlist(s.friends, y); unlist(s.inc, y); unlist(s.out, y); } }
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
  return { id: u.id, username: u.username, name: u.name, about: u.about, hue: u.hue, av: u.avV || 0,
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
    json(res, 200, { me: Object.assign(pub(u), { social: soc(u), settings: u.settings, online: true, lastSeen: u.lastSeen }), users: Object.values(db.users).map(pub), convos, calls: callsOf(u.id), iceServers: iceServers() });
  },
  async 'GET /api/events'(req, res, b, u) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 2500\n\n');
    let s = conns.get(u.id); if (!s) conns.set(u.id, s = new Set());
    const was = s.size > 0; res._sess = sha(cookies(req).cb); s.add(res);
    for (const [cid, q] of pending) { const pc = db.calls[cid]; if (pc && pc.to === u.id && pc.state === 'ringing') for (const m of q) push(res, 'signal', m); }
    if (!was) sendAll('presence', { id: u.id, online: !u.settings.hideSeen, lastSeen: u.settings.hideSeen ? null : Date.now() });
    req.on('close', () => {
      s.delete(res);
      if (!s.size) { conns.delete(u.id); u.lastSeen = Date.now(); save(); sendAll('presence', { id: u.id, online: false, lastSeen: u.settings.hideSeen ? null : u.lastSeen }); }
    });
  },
  async 'GET /api/push/key'(req, res, b, u) { json(res, 200, { key: getVapid().pub }); },
  async 'POST /api/push/sub'(req, res, b, u) {
    const s = b.sub;
    if (!s || typeof s.endpoint !== 'string' || s.endpoint.length > 700 || !PUSH_HOSTS.test(s.endpoint) || !s.keys || typeof s.keys.p256dh !== 'string' || typeof s.keys.auth !== 'string' || s.keys.p256dh.length > 200 || s.keys.auth.length > 60) return bad(res, 'Bad subscription');
    u.push = (u.push || []).filter(x => x.endpoint !== s.endpoint); u.push.push({ endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } }); if (u.push.length > 5) u.push.shift();
    save(); json(res, 200, { ok: true });
  },
  async 'POST /api/push/unsub'(req, res, b, u) { u.push = (u.push || []).filter(x => x.endpoint !== b.endpoint); save(); json(res, 200, { ok: true }); },
  async 'GET /api/gifs'(req, res, b, u, url) {
    const key = process.env.GIPHY_KEY; if (!key) return json(res, 200, { gifs: [], nokey: true });
    const q = str(url.searchParams.get('q') || '', 60);
    const ep = q ? 'search?q=' + encodeURIComponent(q) + '&' : 'trending?';
    try {
      const r = await fetch('https://api.giphy.com/v1/gifs/' + ep + 'api_key=' + encodeURIComponent(key) + '&limit=24&rating=pg-13');
      const j = await r.json(), im = g => g.images || {};
      const gifs = (j.data || []).map(g => ({ id: g.id, url: im(g).fixed_width && im(g).fixed_width.url, thumb: (im(g).fixed_width_small || im(g).fixed_width || {}).url })).filter(g => g.url && g.thumb);
      json(res, 200, { gifs });
    } catch (e) { json(res, 200, { gifs: [], error: 'GIF search is not available right now.' }); }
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
    if (to !== u.id && !areFriends(u.id, to)) return bad(res, 'You can message this person after they accept your friend request.', 403);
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
    if (!online(to)) { const st = db.users[to].settings; if (!st.dnd) pushTo(to, { type: 'msg', from: u.id, name: u.name, text: st.previews === false ? 'New message' : (text.startsWith('[gif] ') ? '🖼 GIF' : text.slice(0, 120)) }); }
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
    if (isId(b.to) && db.users[b.to] && !blocked(u.id, b.to) && areFriends(u.id, b.to)) send(b.to, 'typing', { from: u.id });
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
  async 'POST /api/friend'(req, res, b, u) {
    const id = b.id, act = b.action;
    if (!isId(id) || !db.users[id] || id === u.id) return bad(res, 'Unknown user');
    const o = db.users[id], me = soc(u), th = soc(o);
    if (act === 'request') {
      if (blocked(u.id, id)) return bad(res, "You can't add this person.", 403);
      if (me.friends.includes(id)) return json(res, 200, { social: me });
      if (me.inc.includes(id)) { unlist(me.inc, id); unlist(th.out, u.id); me.friends.push(id); th.friends.push(u.id); }
      else if (!me.out.includes(id)) { me.out.push(id); th.inc.push(u.id); if (!online(id) && !o.settings.dnd) pushTo(id, { type: 'msg', from: u.id, name: u.name, text: 'sent you a friend request 👋' }); }
    } else if (act === 'accept') {
      if (!me.inc.includes(id)) return bad(res, 'No request from this person.', 404);
      if (blocked(u.id, id)) return bad(res, "You can't add this person.", 403);
      unlist(me.inc, id); unlist(th.out, u.id); if (!me.friends.includes(id)) me.friends.push(id); if (!th.friends.includes(u.id)) th.friends.push(u.id);
    } else if (act === 'decline') { unlist(me.inc, id); unlist(th.out, u.id); unlist(th.out, id); }
    else if (act === 'cancel') { unlist(me.out, id); unlist(th.inc, u.id); }
    else if (act === 'remove') { unfriend(u.id, id); }
    else return bad(res, 'Bad action');
    save(); sendSocial(u.id); sendSocial(id); json(res, 200, { social: soc(u) });
  },
  async 'POST /api/avatar'(req, res, b, u) {
    if (b.remove) { delete u.avatar; u.avV = (u.avV || 0) + 1; save(); sendAll('user', { user: pub(u) }); return json(res, 200, { ok: true }); }
    const d = typeof b.data === 'string' ? b.data : '';
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d) || d.length > 95000) return bad(res, 'That photo is too large. Try another one.');
    const buf = Buffer.from(d.slice(23), 'base64');
    if (buf.length < 200 || buf[0] !== 0xff || buf[1] !== 0xd8) return bad(res, 'That is not a valid photo.');
    u.avatar = d.slice(23); u.avV = (u.avV || 0) + 1; save(); sendAll('user', { user: pub(u) }); json(res, 200, { ok: true, av: u.avV });
  },
  async 'POST /api/ai'(req, res, b, u) { return aiReply(res, b, u); },
  async 'POST /api/block'(req, res, b, u) {
    if (!isId(b.id) || !db.users[b.id]) return bad(res, 'Unknown user');
    const s = u.settings.blocked, i = s.indexOf(b.id);
    if (b.block && i < 0) s.push(b.id); if (!b.block && i >= 0) s.splice(i, 1);
    if (b.block) { unfriend(u.id, b.id); sendSocial(u.id); sendSocial(b.id); }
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
    for (const o of Object.values(db.users)) { o.settings.blocked = o.settings.blocked.filter(x => x !== u.id); const sc = soc(o); sc.friends = sc.friends.filter(x => x !== u.id); sc.inc = sc.inc.filter(x => x !== u.id); sc.out = sc.out.filter(x => x !== u.id); }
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
  c.state = state; c.endedAt = Date.now(); pending.delete(c.id); clearTimeout(ringTimers.get(c.id)); ringTimers.delete(c.id); callUpdate(c);
}
function signal(res, b, u) {
  const { to, callId, type, data } = b;
  if (!isId(to) || !db.users[to] || to === u.id) return bad(res, 'Unknown user');
  if (!['invite', 'answer', 'ice', 'decline', 'end'].includes(type)) return bad(res, 'Bad signal');
  if (type === 'invite') {
    if (!isId(callId)) return bad(res, 'Bad call id');
    const c = db.calls[callId] = { id: callId, from: u.id, to, video: !!(data && data.video), state: 'ringing', ts: Date.now(), answeredAt: null, endedAt: null };
    if (blocked(u.id, to) || !areFriends(u.id, to)) { c.state = 'missed'; c.endedAt = Date.now(); save(); send(u.id, 'call', { call: c }); return json(res, 200, { delivered: false, reason: 'unavailable' }); }
    const callee = db.users[to], canPush = !online(to) && callee.push && callee.push.length && !callee.settings.dnd;
    if (!online(to) && !canPush) { c.state = 'missed'; c.endedAt = Date.now(); callUpdate(c); return json(res, 200, { delivered: false, reason: 'offline' }); }
    if (canPush) { pending.set(callId, [{ from: u.id, callId, type, data }]); pushTo(to, { type: 'call', callId, from: u.id, name: u.name, video: c.video }); }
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
  const msg = { from: u.id, callId, type, data };
  if (!online(to) && pending.has(callId)) pending.get(callId).push(msg);
  send(to, 'signal', msg);
  json(res, 200, { ok: true });
}

/* ---------- CharAi: uses Claude when ANTHROPIC_API_KEY is set, otherwise a small built-in helper ---------- */
const aiRate = new Map();
function basicAi(text) {
  const t = text.toLowerCase().trim();
  if (/^(hi|hello|hey|yo|sup)\b/.test(t)) return 'Hey! I’m CharAi 👋 Ask me for a joke, the time, a coin flip, a dice roll, or some quick maths.';
  if (/joke/.test(t)) { const j = ['Why did the phone go to school? To get smarter. 📱', 'I told my Wi‑Fi a joke. It didn’t connect. 😅', 'Why was the chat so calm? Nobody left it on read. 💬']; return j[Math.floor(Math.random() * j.length)]; }
  if (/\b(time|clock)\b/.test(t)) return 'It’s ' + new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + ' (server time).';
  if (/\b(date|day|today)\b/.test(t)) return 'Today is ' + new Date().toDateString() + '.';
  if (/coin|flip/.test(t)) return Math.random() < 0.5 ? 'Heads! 🪙' : 'Tails! 🪙';
  if (/dice|roll/.test(t)) return 'You rolled a ' + (1 + Math.floor(Math.random() * 6)) + ' 🎲';
  const m = t.replace(/[x×]/g, '*').replace(/÷/g, '/').match(/^(?:what is |what's |calc |calculate )?([\d\s+\-*/().%]+)\??$/);
  if (m && /\d/.test(m[1]) && /[+\-*/%]/.test(m[1])) { try { const v = Function('"use strict";return (' + m[1] + ')')(); if (Number.isFinite(v)) return m[1].trim() + ' = ' + Math.round(v * 1e6) / 1e6; } catch (e) { /* fall through */ } }
  if (/who are you|your name/.test(t)) return 'I’m CharAi, the assistant inside Chatterbox.';
  if (/help|what can you/.test(t)) return 'I can tell jokes, the time and date, flip a coin, roll a dice and do quick maths. For smarter answers, the app owner can connect me to Claude.';
  return 'I’m in basic mode right now, so I can’t answer that yet. Try “tell me a joke”, “flip a coin” or “12 * 7”. (The app owner can switch me to full AI by adding an ANTHROPIC_API_KEY on the server.)';
}
async function aiReply(res, b, u) {
  const now = Date.now(), r = (aiRate.get(u.id) || []).filter(t => now - t < 60000);
  if (r.length >= 15) return bad(res, 'Slow down a little. Try again in a minute.', 429);
  r.push(now); aiRate.set(u.id, r);
  const msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-12).map(m => ({ role: m && m.role === 'assistant' ? 'assistant' : 'user', content: str(m && m.content, 1500) })).filter(m => m.content);
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return bad(res, 'Say something first.');
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return json(res, 200, { reply: basicAi(msgs[msgs.length - 1].content), basic: true });
  try {
    const first = []; for (const m of msgs) { if (!first.length && m.role !== 'user') continue; if (first.length && first[first.length - 1].role === m.role) first[first.length - 1].content += '\n' + m.content; else first.push(m); }
    const rr = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: process.env.AI_MODEL || 'claude-haiku-5-5', max_tokens: 600, system: 'You are CharAi, a friendly, concise assistant inside the Chatterbox chat app. Keep replies short and easy to read on a phone. The user is ' + u.name + '.', messages: first }) });
    const j = await rr.json();
    const text = j && Array.isArray(j.content) ? j.content.filter(c => c.type === 'text').map(c => c.text).join('') : '';
    if (!text) { console.error('ai error', rr.status, JSON.stringify(j).slice(0, 300)); return json(res, 200, { reply: 'Sorry, I couldn’t think of an answer just now. Try again in a moment.', error: true }); }
    json(res, 200, { reply: text.slice(0, 3000) });
  } catch (e) { console.error('ai fail', e.message); json(res, 200, { reply: 'I can’t reach my brain right now. Try again soon.', error: true }); }
}

async function api(req, res, url) {
  if (req.method === 'GET' && url.pathname.startsWith('/api/avatar/')) {
    if (!authUser(req)) return bad(res, 'Please log in.', 401);
    const t = db.users[url.pathname.slice(12)];
    if (!t || !t.avatar) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable' }); return res.end(Buffer.from(t.avatar, 'base64'));
  }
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
