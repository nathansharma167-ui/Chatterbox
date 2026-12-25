'use strict';
/* Chatterbox client: REST + Server-Sent Events for chat, WebRTC for voice and video calls. */
const $ = s => document.querySelector(s);
const PATHS = {
  chat: 'M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 2-2z',
  phone: 'M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.4 11.4 0 0 0 .57 3.6 1 1 0 0 1-.25 1z',
  video: 'M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11z',
  people: 'M16 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3zM8 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-2.3 0-7 1.2-7 3.5V19h14v-2.5C15 14.2 10.3 13 8 13zm8 0c-.3 0-.6 0-1 .1 1.2.8 2 2 2 3.4V19h6v-2.5c0-2.3-4.7-3.5-7-3.5z',
  me: 'M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-3.3 0-10 1.7-10 5v3h20v-3c0-3.3-6.7-5-10-5z',
  mic: 'M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11z',
  slash: 'M3.3 4.7 4.7 3.3 20.7 19.3 19.3 20.7z',
  plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z',
  send: 'M2 21l21-9L2 3v7l15 2-15 2z',
  back: 'M15.4 5.4 14 4l-8 8 8 8 1.4-1.4L8.8 12z',
  down: 'M7.4 8.6 12 13.2l4.6-4.6L18 10l-6 6-6-6z',
  smile: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c.83 0 1.5-.67 1.5-1.5S16.33 8 15.5 8 14 8.67 14 9.5s.67 1.5 1.5 1.5zm-7 0c.83 0 1.5-.67 1.5-1.5S9.33 8 8.5 8 7 8.67 7 9.5 7.67 11 8.5 11zm3.5 6.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z',
  spark: 'M12 2.5l2.1 5.9 5.9 2.1-5.9 2.1L12 18.5l-2.1-5.9L4 10.5l5.9-2.1zM19 15.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z',
  flip: 'M20 4h-3.2L15 2H9L7.2 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm-5 11.5V13H9v2.5L5.5 12 9 8.5V11h6V8.5l3.5 3.5z',
  swap: 'M16 17.01V10h-2v7.01h-3L15 21l4-3.99zM9 3 5 6.99h3V14h2V6.99h3z',
  pip: 'M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z'
};
/* Liquid Glass (Beta) uses a rounded outline icon set; the classic look keeps the filled icons above */
const LGP = {
  spark: 'M12 3.2l2 5.5 5.5 2-5.5 2-2 5.5-2-5.5-5.5-2 5.5-2zM18.8 16.2l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z',
  chat: 'M12 3.6c4.6 0 8.4 3.1 8.4 7s-3.8 7-8.4 7c-.9 0-1.7-.1-2.5-.3L5 19.8l1-3.4C4.4 15.2 3.6 13 3.6 10.6c0-3.9 3.8-7 8.4-7z',
  phone: 'M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.4 11.4 0 0 0 .57 3.6 1 1 0 0 1-.25 1z',
  video: 'M3.5 8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2zM15.5 10.5l5-3v9l-5-3',
  people: 'M9 11.4a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM3 19c0-3 2.7-5 6-5s6 2 6 5M16.3 5.3a3 3 0 0 1 0 5.8M18 14.2c1.8.6 3 2.2 3 4.8',
  me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.6 20c0-3.5 3.3-5.8 7.4-5.8s7.4 2.3 7.4 5.8',
  plus: 'M12 4.5H7A2.5 2.5 0 0 0 4.5 7v10A2.5 2.5 0 0 0 7 19.5h10a2.5 2.5 0 0 0 2.5-2.5v-5M18.4 3.8a1.9 1.9 0 0 1 2.7 2.7L12.2 15.4l-3.7.9.9-3.7z',
  send: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  back: 'M15 5l-7 7 7 7'
};
const isLG = () => document.documentElement.classList.contains('lg');
const ic = n => { const ks = n.split('+'), lg = isLG() && ks.every(k => LGP[k]); return '<svg class="ic' + (lg ? ' ol' : '') + '" viewBox="0 0 24 24">' + ks.map(k => '<path d="' + (lg ? LGP : PATHS)[k] + '"/>').join('') + '</svg>'; };
function refreshIcons() {
  $('#newBtn').innerHTML = ic('plus'); $('#back').innerHTML = ic('back'); $('.send').innerHTML = ic('send');
  $('#vcallBtn').innerHTML = ic('video'); $('#callBtn').innerHTML = ic('phone'); { const ab = $('#aiSend'); if (ab) ab.innerHTML = ic('send'); }
  for (const b of document.querySelectorAll('#tabs button')) { const t = tabsList().find(x => x[0] === b.dataset.k), v = b.querySelector('svg'); if (t && v) v.outerHTML = ic(t[2]); }
}
const COLORS = [210, 260, 320, 10, 35, 150, 185];
const state = { tab: 'chats', active: null, reply: null };
let me = null, users = new Map(), convos = new Map(), calls = new Map(), msgs = [], cfg = { iceServers: [] };
let es = null, connectedOnce = false, color = 210, authMode = 'up';
const typingFrom = {};

const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
/* GIF messages are text starting with "[gif] " plus a GIPHY or Tenor link, drawn as an image */
const GIF_OK = /^https:\/\/(?:media\d*|i)\.giphy\.com\/|^https:\/\/(?:media|c)\.tenor\.com\//;
const gifOf = t => { if (typeof t !== 'string' || t.slice(0, 6) !== '[gif] ') return null; const u = t.slice(6).trim(); return GIF_OK.test(u) && u.length < 600 ? u : null; };
const plain = t => gifOf(t) ? '🖼 GIF' : t;
const cid = (a, b) => [a, b].sort().join('_');
const rid16 = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
const U = id => users.get(id);
const nameOf = id => id === 'echo' ? 'Echo' : (U(id) && U(id).name) || 'Someone';
const isSelfId = id => !!me && id === me.id;
const dname = id => isSelfId(id) ? 'You (Message yourself)' : nameOf(id);
const isOnline = id => !!(U(id) && U(id).online);
function avatar(id, cls) {
  const u = U(id), a = el('div', 'av' + (cls ? ' ' + cls : ''), (nameOf(id)[0] || '?').toUpperCase());
  const h = u ? u.hue : 210;
  a.style.background = 'linear-gradient(145deg,hsl(' + h + ',75%,62%),hsl(' + ((h + 40) % 360) + ',65%,45%))';
  if (u && u.av) { const im = el('img'); im.alt = ''; im.draggable = false; im.src = '/api/avatar/' + id + '?v=' + u.av; im.onerror = () => im.remove(); a.append(im); }
  if (isOnline(id) && (!me || id !== me.id)) a.append(el('span', 'on'));
  return a;
}
const fmtT = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtD = t => {
  const d = new Date(t), n = new Date();
  if (d.toDateString() === n.toDateString()) return fmtT(t);
  const y = new Date(n - 864e5);
  return d.toDateString() === y.toDateString() ? 'Yesterday' : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
};
const durS = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

async function api(path, body) {
  const post = body !== undefined;
  const r = await fetch('/api/' + path, { method: post ? 'POST' : 'GET', headers: post ? { 'Content-Type': 'application/json' } : undefined, body: post ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  let j = {}; try { j = await r.json(); } catch (e) { /* empty */ }
  if (!r.ok) {
    if (r.status === 401 && me && path !== 'login' && path !== 'delete-account' && path !== 'password') { sessionLost(); }
    const e = new Error(j.error || ('Error ' + r.status)); e.status = r.status; throw e;
  }
  return j;
}
function sheet(title, items, extra) {
  const s = $('#sheet'); s.textContent = '';
  if (title) s.append(el('h3', null, title));
  if (extra) s.append(extra);
  for (const it of items) {
    const b = el('button', 'btn' + (it.bad ? ' bad' : '') + (it.pri ? ' pri' : ''), it.label);
    b.onclick = async () => { if (it.keep) { await it.fn(); return; } $('#sheetOv').hidden = true; if (it.fn) it.fn(); };
    s.append(b);
  }
  $('#sheetOv').hidden = false;
}
$('#sheetOv').onclick = e => { if (e.target.id === 'sheetOv') e.target.hidden = true; };
const say = t => sheet(t, [{ label: 'OK' }]);
function swatches(box, get, set) {
  box.textContent = '';
  for (const h of COLORS) {
    const b = el('button', 'sw' + (h === get() ? ' on' : '')); b.type = 'button';
    b.style.background = 'hsl(' + h + ',75%,55%)'; b.setAttribute('aria-label', 'Colour ' + h);
    b.onclick = () => { set(h); swatches(box, get, set); }; box.append(b);
  }
}

/* ---------- theme ---------- */
function applyTheme() {
  let t = 'auto'; try { t = localStorage.getItem('cb_theme') || 'auto'; } catch (e) { /* */ }
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme:dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
}
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', applyTheme);
const getTheme = () => { try { return localStorage.getItem('cb_theme') || 'auto'; } catch (e) { return 'auto'; } };

/* ---------- auth ---------- */
function showAuth(mode) {
  $('#boot').hidden = true; $('#app').hidden = true; $('#auth').hidden = false;
  swatches($('#sws'), () => color, h => { color = h; }); setMode(mode || authMode);
}
function setMode(m) {
  authMode = m; $('#sgUp').classList.toggle('on', m === 'up'); $('#sgIn').classList.toggle('on', m === 'in');
  $('#upForm').hidden = m !== 'up'; $('#inForm').hidden = m !== 'in';
}
$('#sgUp').onclick = () => setMode('up'); $('#sgIn').onclick = () => setMode('in');
$('#upForm').onsubmit = async e => {
  e.preventDefault(); const err = $('#upErr'); err.textContent = ''; $('#upBtn').disabled = true;
  try {
    await api('signup', { name: $('#fName').value, username: $('#fUser').value, password: $('#fPass').value, about: $('#fAbout').value, hue: color });
    $('#fPass').value = ''; await start();
  } catch (x) { err.textContent = x.message; } finally { $('#upBtn').disabled = false; }
};
$('#inForm').onsubmit = async e => {
  e.preventDefault(); const err = $('#inErr'); err.textContent = ''; $('#inBtn').disabled = true;
  try { await api('login', { username: $('#lUser').value, password: $('#lPass').value }); $('#lPass').value = ''; await start(); }
  catch (x) { err.textContent = x.message; } finally { $('#inBtn').disabled = false; }
};
function sessionLost() { if (es) es.close(); me = null; dropCall(); closeChat(); showAuth('in'); }
async function logout() { try { await api('logout', {}); } catch (e) { /* */ } if (es) es.close(); me = null; dropCall(); closeChat(); state.tab = 'chats'; showAuth('in'); }

/* ---------- data ---------- */
function load(d) {
  me = d.me; me.social = d.me.social || { friends: [], inc: [], out: [] }; applyPrefs(); users = new Map(d.users.map(u => [u.id, u])); users.set(me.id, Object.assign({}, users.get(me.id), { online: true }));
  convos = new Map(d.convos.map(c => [c.id, c])); calls = new Map(d.calls.map(c => [c.id, c])); cfg.iceServers = d.iceServers || [];
}
async function start() {
  const d = await api('bootstrap'); load(d); enter(); connect();
}
async function resync() {
  try { const d = await api('bootstrap'); load(d); renderTabs(); renderAll(); if (state.active) { const r = await api('chat?with=' + state.active); msgs = r.messages; renderMsgs(true); ack(); } } catch (e) { /* */ }
}
function totalUnread() { let n = 0; for (const c of convos.values()) n += c.unread || 0; return n; }
function title() { const n = totalUnread(); document.title = (n ? '(' + n + ') ' : '') + 'Chatterbox'; }

function connect() {
  if (es) es.close();
  es = new EventSource('/api/events');
  const on = (n, f) => es.addEventListener(n, ev => { try { f(JSON.parse(ev.data)); } catch (x) { console.error(x); } });
  es.onopen = () => { if (connectedOnce) resync(); connectedOnce = true; };
  on('msg', ({ m, unread }) => {
    addMsg(m); const other = (m.from === me.id || m.from === 'echo') ? m.to : m.from;
    const c = Object.assign({ id: m.chat, other, unread: 0 }, convos.get(m.chat), { other, last: m.text, lastAt: m.ts, lastFrom: m.from, unread });
    convos.set(m.chat, c); if (m.from !== me.id) delete typingFrom[m.from];
    if (state.active === other && m.to === me.id) ack(); else { renderTabs(); renderList(); }
    renderHead(); title();
  });
  on('msgup', ({ m, unread }) => {
    const i = msgs.findIndex(x => x.id === m.id); if (i >= 0) { msgs[i] = m; renderMsgs(); }
    const c = convos.get(m.chat); if (c) { if (c.lastAt === m.ts && m.deleted) c.last = 'This message was deleted'; c.unread = unread; renderList(); renderTabs(); title(); }
  });
  on('convo', ({ chat, unread }) => { const c = convos.get(chat); if (c) { c.unread = unread; renderTabs(); renderList(); title(); } });
  on('presence', p => { const u = U(p.id); if (u) { u.online = p.online; u.lastSeen = p.lastSeen; renderList(); renderHead(); } });
  on('user', ({ user }) => { users.set(user.id, Object.assign({}, U(user.id), user)); if (me && user.id === me.id) { Object.assign(me, { name: user.name, about: user.about, hue: user.hue, av: user.av }); users.get(me.id).online = true; } renderList(); renderHead(); });
  on('social', ({ social }) => { me.social = social; if (state.active && !isFriend(state.active)) closeChat(); renderTabs(); renderList(); });
  on('userx', ({ id }) => { users.delete(id); for (const [k, c] of [...convos]) if (c.other === id) convos.delete(k); if (state.active === id) closeChat(); renderList(); });
  on('typing', ({ from }) => { typingFrom[from] = Date.now(); renderHead(); setTimeout(renderHead, 4200); });
  on('signal', handleSignal);
  on('call', ({ call }) => {
    calls.set(call.id, call);
    if (callState && callState.id === call.id && callState.dir === 'in' && callState.phase === 'ringing' && call.state !== 'ringing') dropCall();
    if (state.tab === 'calls') renderList();
  });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && me && es && es.readyState === 2) connect(); });

/* ---------- shell ---------- */
function enter() {
  $('#boot').hidden = true; $('#auth').hidden = true; $('#app').hidden = false;
  applyLook(); rebuildTabs(); freshList(); renderAll(); title(); pushBoot();
}
const aiOn = () => { try { return isLG() && localStorage.getItem('cb_ai') !== '0'; } catch (e) { return isLG(); } };
const tabsList = () => [['chats', 'Chats', 'chat'], ['calls', 'Calls', 'phone'], ...(aiOn() ? [['ai', 'CharAi', 'spark']] : []), ['people', 'People', 'people'], ['me', 'Me', 'me']];
let tabsBuilt = false;
function rebuildTabs() { const t = $('#tabs'); if (state.tab === 'ai' && !aiOn()) state.tab = 'chats'; tabsBuilt = false; for (const b of [...t.querySelectorAll('button')]) b.remove(); renderTabs(); refreshIcons(); relensSoon(); }
function freshList() { const L = $('#list'); L.classList.remove('fresh'); void L.offsetWidth; L.classList.add('fresh'); clearTimeout(freshList.t); freshList.t = setTimeout(() => L.classList.remove('fresh'), 1000); }
function renderTabs() {
  const t = $('#tabs');
  if (!tabsBuilt) {
    tabsBuilt = true; const ln = el('span', 'lens'); ln.id = 'lens'; t.append(ln);
    for (const [k, l, i] of tabsList()) { const b = el('button'); b.dataset.k = k; b.innerHTML = ic(i); b.append(el('span', null, l)); b.onclick = () => { state.tab = k; $('#q').value = ''; freshList(); renderTabs(); renderAll(); }; t.append(b); }
  }
  const hasU = totalUnread() > 0;
  for (const b of t.querySelectorAll('button')) {
    b.classList.toggle('on', b.dataset.k === state.tab); const d = b.querySelector('.bd');
    const has = b.dataset.k === 'chats' ? hasU : b.dataset.k === 'people' ? !!(me && soc().inc.length) : null;
    if (has !== null) { if (has && !d) b.append(el('span', 'bd')); if (!has && d) d.remove(); }
  }
  placeLens();
}
function placeLens() {
  const b=document.querySelector('#tabs button.on'),l=$('#lens');if(!b||!l||!b.offsetWidth)return;
  const was=l.dataset.p;if(!was)l.style.transition='none';
  l.style.width=b.offsetWidth+'px';l.style.transform='translateX('+b.offsetLeft+'px)';
  if(!was){void l.offsetWidth;l.style.transition=''}
  else if(was!==state.tab){l.classList.remove('mv');void l.offsetWidth;l.classList.add('mv')}l.dataset.p=state.tab;
}
function relens() { const l = $('#lens'); if (!l) return; l.style.transition = 'none'; l.classList.remove('mv'); const b = document.querySelector('#tabs button.on'); if (b && b.offsetWidth) { l.style.width = b.offsetWidth + 'px'; l.style.transform = 'translateX(' + b.offsetLeft + 'px)'; } void l.offsetWidth; l.style.transition = ''; }
function relensSoon() { relens(); requestAnimationFrame(() => { relens(); setTimeout(relens, 120); setTimeout(relens, 450); }); }
addEventListener('resize', placeLens); if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeLens);
function renderAll() {
  if (!me) return;
  if (state.tab === 'ai' && !aiOn()) state.tab = 'chats';
  $('#ttl').textContent = { chats: 'Chats', calls: 'Calls', ai: 'CharAi', people: 'People', me: 'Me' }[state.tab];
  $('#aiBar').hidden = state.tab !== 'ai'; $('#list').classList.toggle('aiv', state.tab === 'ai');
  $('#srch').hidden = state.tab === 'me' || state.tab === 'calls' || state.tab === 'ai';
  $('#q').placeholder = state.tab === 'people' ? 'Search name or @username' : 'Search chats';
  $('#newBtn').hidden = state.tab === 'me' || state.tab === 'ai'; renderList(); renderHead(); renderCallUI();
}
$('#q').oninput = renderList;
$('#newBtn').onclick = () => { state.tab = 'people'; renderTabs(); renderAll(); $('#q').focus(); };

/* ---------- lists ---------- */
function renderGreet() {
  const g = $('#greet'); if (!g) return;
  if (!isLG() || state.tab !== 'chats' || !me) { g.textContent = ''; return; }
  const h = new Date().getHours(), n = totalUnread(), who = ((me.name || '').split(' ')[0]) || '';
  g.textContent = (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + (who ? ', ' + who : '') + (n ? ' · ' + n + ' unread' : '');
}
const soc = () => (me && me.social) || { friends: [], inc: [], out: [] };
const isFriend = id => isSelfId(id) || soc().friends.includes(id);
async function friendAct(id, action) { try { const r = await api('friend', { id, action }); me.social = r.social; } catch (e) { say(e.message); } renderTabs(); renderList(); }
function personRow(p) {
  const sc = soc(), r = el('div', 'row prow'); r.append(avatar(p.id)); const m = el('div', 'mid');
  m.append(el('div', 'nm', p.name), el('div', 'sub', '@' + p.username + ' · ' + (p.about || ''))); r.append(m);
  const act = el('div', 'pact'), mk = (t, cls, fn) => { const b = el('button', 'btn sm' + (cls ? ' ' + cls : ''), t); b.type = 'button'; b.onclick = e => { e.stopPropagation(); fn(); }; return b; };
  if (sc.friends.includes(p.id)) act.append(mk('Chat', '', () => { state.tab = 'chats'; renderTabs(); renderAll(); openChat(p.id); }));
  else if (sc.inc.includes(p.id)) act.append(mk('Accept', 'pri', () => friendAct(p.id, 'accept')), mk('✕', '', () => friendAct(p.id, 'decline')));
  else if (sc.out.includes(p.id)) act.append(mk('Requested', 'dim', () => friendAct(p.id, 'cancel')));
  else act.append(mk('Add', 'pri', () => friendAct(p.id, 'request')));
  r.append(act);
  r.onclick = () => { if (sc.friends.includes(p.id)) { state.tab = 'chats'; renderTabs(); renderAll(); openChat(p.id); } else contactInfo(p.id); };
  return r;
}
function renderList() {
  if (!me) return;
  const L = $('#list'); L.textContent = ''; const q = $('#q').value.trim().toLowerCase().replace(/^@/, '');
  renderGreet();
  if (state.tab === 'chats') {
    if (isLG() && !q) {
      const on = [...users.values()].filter(u => u.id !== me.id && u.online && isFriend(u.id) && !((me.settings && me.settings.blocked) || []).includes(u.id));
      if (on.length) {
        const strip = el('div', 'strip'); strip.append(el('h5', null, 'Online now')); const sc = el('div', 'sc');
        for (const u of on.slice(0, 14)) { const b = el('button', 'so'); b.append(avatar(u.id, 'l'), el('span', null, (dname(u.id) || '').split(' ')[0])); b.onclick = () => openChat(u.id); sc.append(b); }
        strip.append(sc); L.append(strip);
      }
    }
    let rows = [...convos.values()].filter(c => c.lastAt && U(c.other) && isFriend(c.other)).sort((a, b) => b.lastAt - a.lastAt);
    if (q) rows = rows.filter(c => dname(c.other).toLowerCase().includes(q));
    if (!rows.length) {
      const e = el('div', 'empty'); e.append(el('p', null, q ? 'No matching chats.' : 'No chats yet.'));
      if (!q) { const b = el('button', 'btn pri', 'Find people'); b.onclick = () => $('#newBtn').click(); e.append(b); } L.append(e); return;
    }
    for (const c of rows) {
      const r = el('button', 'row' + (state.active === c.other ? ' sel' : '')); r.append(avatar(c.other));
      const m = el('div', 'mid'); m.append(el('div', 'nm', dname(c.other)), el('div', 'sub', c.lastAt <= clearedAt(c.other) ? 'Say hi 👋' : prefs().previews || isSelfId(c.other) ? (c.lastFrom === me.id && !isSelfId(c.other) ? 'You: ' : '') + plain(c.last) : 'Message'));
      const mt = el('div', 'meta'); mt.append(el('div', 'tm', fmtD(c.lastAt))); if (c.unread) mt.append(el('div', 'dot', String(c.unread)));
      r.append(m, mt); r.onclick = () => openChat(c.other); L.append(r);
    }
  } else if (state.tab === 'calls') {
    const rows = [...calls.values()].sort((a, b) => b.ts - a.ts).slice(0, 60);
    if (!rows.length) { L.append(el('div', 'empty', 'No calls yet. Open a chat and tap the phone or video button.')); return; }
    for (const c of rows) {
      const out = c.from === me.id, o = out ? c.to : c.from; if (!U(o)) continue;
      const missed = !out && c.state === 'missed';
      const st = c.answeredAt ? 'Answered' + (c.endedAt ? ' · ' + durS(c.endedAt - c.answeredAt) : '') : c.state === 'declined' ? 'Declined' : c.state === 'ringing' ? 'Ringing' : out ? 'No answer' : 'Missed';
      const r = el('button', 'row'); r.append(avatar(o)); const m = el('div', 'mid');
      m.append(el('div', 'nm' + (missed ? ' bad' : ''), nameOf(o)), el('div', 'sub' + (missed ? ' bad' : ''), (out ? '↗ ' : '↙ ') + (c.video ? 'Video' : 'Voice') + ' · ' + st));
      r.append(m, el('div', 'tm', fmtD(c.ts))); r.onclick = () => startCall(o, c.video); L.append(r);
    }
  } else if (state.tab === 'ai') {
    renderAI(L);
  } else if (state.tab === 'people') {
    const bl = (me.settings && me.settings.blocked) || [], sc = soc();
    let rows = [...users.values()].filter(p => p.id !== me.id && !bl.includes(p.id));
    if (q) rows = rows.filter(p => (p.name || '').toLowerCase().includes(q) || (p.username || '').includes(q));
    rows.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const selfHit = !q || 'you yourself me notes message'.includes(q) || (me.name || '').toLowerCase().includes(q) || (me.username || '').includes(q);
    const reqs = rows.filter(p => sc.inc.includes(p.id)); rows = rows.filter(p => !sc.inc.includes(p.id));
    if (reqs.length) { L.append(el('h5', 'lh', 'Friend requests · ' + reqs.length)); for (const p of reqs) L.append(personRow(p)); L.append(el('h5', 'lh', 'People')); }
    if (selfHit) { const r = el('button', 'row'); r.append(avatar(me.id)); const m = el('div', 'mid'); m.append(el('div', 'nm', 'You (Message yourself)'), el('div', 'sub', 'Notes to self. Whatever you send is echoed back.')); r.append(m); r.onclick = () => { state.tab = 'chats'; renderTabs(); renderAll(); openChat(me.id); }; L.append(r); }
    if (!rows.length && !reqs.length && selfHit && !q) { L.append(el('div', 'empty', 'No one else has signed up yet. Share this site and they will appear here after they create an account.')); return; }
    if (!rows.length && !reqs.length) { L.append(el('div', 'empty', 'No registered user matches that.')); return; }
    for (const p of rows) L.append(personRow(p));
  } else renderMe(L);
}

/* ---------- me / settings ---------- */
function toggle(on, fn) { const l = el('label', 'tgl'), i = el('input'); i.type = 'checkbox'; i.checked = on; i.onchange = () => fn(i.checked); l.append(i, el('i')); return l; }
function srow(label, right, fn, cls) { const r = el(fn ? 'button' : 'div', 'sr' + (cls ? ' ' + cls : '')); r.append(el('div', 'mid', label)); if (right) r.append(right); if (fn) r.onclick = fn; return r; }
function group(title, rows) { const g = el('div', 'sg'); if (title) g.append(el('h4', null, title)); rows.forEach(r => g.append(r)); return g; }
function renderMe(L) {
  const card = el('button', 'sg prof row'); card.append(avatar(me.id, 'l'));
  const m = el('div', 'mid'); m.append(el('div', 'nm', me.name), el('div', 'sub', '@' + me.username), el('div', 'sub', me.about)); card.append(m, el('span', 'v', 'Edit')); card.onclick = editProfile; L.append(card);
  const seg = el('div', 'seg sm');
  for (const [k, l] of [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]) {
    const b = el('button', getTheme() === k ? 'on' : '', l); b.type = 'button';
    b.onclick = () => { try { localStorage.setItem('cb_theme', k); } catch (e) { /* */ } applyTheme(); renderList(); }; seg.append(b);
  }
  let solid = false; try { solid = localStorage.getItem('cb_solid') === '1'; } catch (e) { /* */ }
  let lg = false; try { lg = localStorage.getItem('cb_lg') === '1'; } catch (e) { /* */ }
  L.append(group('Appearance', [srow('Liquid Glass (Beta)', toggle(lg, on => { try { localStorage.setItem('cb_lg', on ? '1' : '0'); } catch (e) { /* */ } document.documentElement.classList.toggle('lg', on); rebuildTabs(); renderAll(); })), srow('Theme', seg), srow('Chat wallpaper', el('span', 'v', 'Change ›'), () => wallSheet('wall')), srow('Call background', el('span', 'v', 'Change ›'), () => wallSheet('callbg')), ...(lg ? [srow('Reduce glass effects', toggle(solid, on => { try { localStorage.setItem('cb_solid', on ? '1' : '0'); } catch (e) { /* */ } document.documentElement.classList.toggle('solid', on); })), srow('CharAi assistant', toggle(aiOn(), on => { try { localStorage.setItem('cb_ai', on ? '1' : '0'); } catch (e) { /* */ } rebuildTabs(); renderAll(); }))] : [])]));
  const s = me.settings;
  const sz = el('div', 'seg sm'); for (const [k, l] of [['s', 'S'], ['m', 'M'], ['l', 'L']]) { const b = el('button', prefs().textSize === k ? 'on' : '', l); b.type = 'button'; b.onclick = () => saveSettings({ textSize: k }).then(() => renderMe($('#list'))); sz.append(b); }
  L.append(group('Chats', [srow('Message text size', sz), srow('Show message previews', toggle(prefs().previews, on => saveSettings({ previews: on }))), srow('Do not disturb (don’t ring for calls)', toggle(prefs().dnd, on => saveSettings({ dnd: on })))]));
  L.append(group('Privacy', [
    srow('Show online status and last seen', toggle(!s.hideSeen, on => saveSettings({ hideSeen: !on }))),
    srow('Read receipts', toggle(!s.noReceipts, on => saveSettings({ noReceipts: !on }))),
    srow('Blocked people', el('span', 'v', s.blocked.length ? String(s.blocked.length) : 'None'), blockedList)
  ]));
  L.append(group('Notifications', [pushRow()]));
  L.append(group('Account', [srow('Change username', null, editProfile), srow('Change password', null, changePassword), srow('Log out', null, logout), srow('Delete account', null, deleteAccount, 'bad')]));
  L.append(group('About', [srow('Chatterbox 1.0', el('span', 'v', 'Calls are peer to peer')), srow('Messages are stored on the server that hosts this app.', null)]));
}
const prefs = () => Object.assign({ textSize: 'm', previews: true, dnd: false, cleared: {} }, me && me.settings);
function applyPrefs() { document.documentElement.style.setProperty('--msg', ({ s: '14px', m: '16px', l: '19px' })[prefs().textSize] || '16px'); }
async function saveSettings(p) { try { const r = await api('settings', p); me.settings = r.settings; } catch (e) { say(e.message); } applyPrefs(); renderList(); renderMsgs(); }
const clearedAt = id => (prefs().cleared || {})[[me.id, id].sort().join('_')] || 0;
function editProfile() {
  let hue = me.hue; const w = el('div'); const n = el('input', 'fld'); n.value = me.name; n.maxLength = 40; n.placeholder = 'Name';
  const un = el('input', 'fld'); un.value = me.username; un.maxLength = 20; un.placeholder = 'Username'; un.autocapitalize = 'none'; un.style.marginTop = '8px'; const err = el('div', 'err');
  const a = el('input', 'fld'); a.value = me.about || ''; a.maxLength = 80; a.placeholder = 'About'; a.style.marginTop = '8px';
  const sw = el('div', 'swatches'); sw.style.margin = '12px 0 4px'; swatches(sw, () => hue, h => { hue = h; });
  const ph = el('div', 'pphoto'), hold = el('div'), pb = el('div', 'pbtns'); hold.append(avatar(me.id, 'l'));
  const redraw = () => { hold.textContent = ''; hold.append(avatar(me.id, 'l')); };
  const ch = el('button', 'btn sm', 'Choose photo'); ch.type = 'button'; ch.onclick = () => pickAvatar(redraw);
  const rm = el('button', 'btn sm', 'Remove photo'); rm.type = 'button'; rm.onclick = async () => { try { await api('avatar', { remove: true }); me.av = 0; users.get(me.id).av = 0; redraw(); renderList(); } catch (e) { err.textContent = e.message; } };
  pb.append(ch); if (me.av) pb.append(rm); ph.append(hold, pb);
  w.append(ph, n, un, a, sw, err);
  sheet('Edit profile', [{ label: 'Save', pri: true, keep: true, fn: async () => { err.textContent = ''; try { if (un.value.trim().toLowerCase() !== me.username) await api('username', { username: un.value }); await api('profile', { name: n.value, about: a.value, hue }); $('#sheetOv').hidden = true; } catch (e) { err.textContent = e.message; } } }, { label: 'Cancel' }], w);
}
function photoToJpeg(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      URL.revokeObjectURL(url); const S = 360, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), m = Math.min(im.width, im.height);
      g.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, S, S);
      let q = 0.85, d = c.toDataURL('image/jpeg', q); while (d.length > 90000 && q > 0.3) { q -= 0.1; d = c.toDataURL('image/jpeg', q); }
      d.length > 90000 ? no(new Error('That photo is too large.')) : ok(d);
    };
    im.onerror = () => { URL.revokeObjectURL(url); no(new Error('Could not open that photo.')); }; im.src = url;
  });
}
function pickAvatar(done) {
  const f = el('input'); f.type = 'file'; f.accept = 'image/*';
  f.onchange = async () => {
    const file = f.files && f.files[0]; if (!file) return;
    try { const r = await api('avatar', { data: await photoToJpeg(file) }); me.av = r.av; users.get(me.id).av = r.av; if (done) done(); renderList(); renderHead(); } catch (e) { say(e.message); }
  };
  f.click();
}
function blockedList() {
  const w = el('div');
  const ids = me.settings.blocked.filter(id => U(id));
  if (!ids.length) w.append(el('div', 'empty', 'You haven’t blocked anyone.'));
  for (const id of ids) {
    const r = el('div', 'sr'); r.append(avatar(id, 's')); r.append(el('div', 'mid', nameOf(id)));
    const b = el('button', 'btn', 'Unblock'); b.onclick = async () => { const x = await api('block', { id, block: false }); me.settings.blocked = x.blocked; $('#sheetOv').hidden = true; renderList(); }; r.append(b); w.append(r);
  }
  sheet('Blocked people', [{ label: 'Done' }], w);
}
function changePassword() {
  const w = el('div'), o = el('input', 'fld'), n = el('input', 'fld'), err = el('div', 'err');
  o.type = n.type = 'password'; o.placeholder = 'Current password'; n.placeholder = 'New password (8+ characters)'; n.style.marginTop = '8px'; o.autocomplete = 'current-password'; n.autocomplete = 'new-password'; w.append(o, n, err);
  sheet('Change password', [{ label: 'Update', pri: true, keep: true, fn: async () => { try { await api('password', { old: o.value, new: n.value }); $('#sheetOv').hidden = true; say('Password updated. Other devices were logged out.'); } catch (e) { err.textContent = e.message; } } }, { label: 'Cancel' }], w);
}
function deleteAccount() {
  const w = el('div'), p = el('input', 'fld'), err = el('div', 'err'); p.type = 'password'; p.placeholder = 'Enter your password to confirm'; p.autocomplete = 'current-password';
  w.append(el('p', 'sub', 'This permanently deletes your account, your chats and your call history.'), p, err);
  sheet('Delete account?', [{ label: 'Delete forever', bad: true, keep: true, fn: async () => { try { await api('delete-account', { password: p.value }); $('#sheetOv').hidden = true; if (es) es.close(); me = null; closeChat(); showAuth('up'); } catch (e) { err.textContent = e.message; } } }, { label: 'Cancel' }], w);
}
function contactInfo(id) {
  const o = id || state.active; if (!o || !U(o)) return; if (isSelfId(o)) return; const u = U(o); const w = el('div', 'info');
  w.append(avatar(o, 'l'), el('h2', null, u.name), el('p', null, '@' + u.username), el('p', null, u.about || ''), el('p', null, u.online ? 'Online' : u.lastSeen ? 'Last seen ' + fmtD(u.lastSeen) : ''));
  const isB = me.settings.blocked.includes(o), sc = soc(), fr = sc.friends.includes(o), items = [];
  if (fr) items.push({ label: 'Voice call', fn: () => startCall(o, false) }, { label: 'Video call', fn: () => startCall(o, true) }, { label: 'Unfriend', bad: true, fn: () => sheet('Unfriend ' + u.name + '?', [{ label: 'Unfriend', bad: true, fn: () => friendAct(o, 'remove') }, { label: 'Cancel' }]) });
  else if (sc.inc.includes(o)) items.push({ label: 'Accept friend request', pri: true, fn: () => friendAct(o, 'accept') }, { label: 'Decline', fn: () => friendAct(o, 'decline') });
  else if (sc.out.includes(o)) items.push({ label: 'Cancel friend request', fn: () => friendAct(o, 'cancel') });
  else items.push({ label: 'Add friend', pri: true, fn: () => friendAct(o, 'request') });
  items.push({ label: isB ? 'Unblock' : 'Block', bad: !isB, fn: async () => { const x = await api('block', { id: o, block: !isB }); me.settings.blocked = x.blocked; renderList(); } });
  if (fr) items.push({ label: 'Clear chat for me', bad: true, fn: () => saveSettings({ clearChat: o }) });
  items.push({ label: 'Close' }); sheet(null, items, w);
}
$('#hInfo').onclick = () => contactInfo();

/* ---------- chat ---------- */
function renderHead() {
  if (!state.active || !U(state.active)) return; const o = state.active;
  $('#hAvW').textContent = ''; $('#hAvW').append(avatar(o, 's')); $('#hNm').textContent = dname(o); $('#callBtn').hidden = $('#vcallBtn').hidden = isSelfId(o);
  const sub = $('#hSub'); const typing = Date.now() - (typingFrom[o] || 0) < 4000;
  sub.className = 'sub' + (typing ? ' typing' : '');
  sub.textContent = isSelfId(o) ? 'Notes to self' : typing ? 'typing…' : isOnline(o) ? 'online' : U(o).lastSeen ? 'last seen ' + fmtD(U(o).lastSeen) : '@' + U(o).username;
}
function closeChat() {
  state.active = null; state.reply = null; for (const x of ['#hd', '#msgs', '#dock', '#eT', '#eB']) $(x).hidden = true;
  $('#ph').hidden = false; $('#app').classList.remove('chat');
}
async function openChat(other) {
  if (!U(other)) return; if (!isFriend(other)) { contactInfo(other); return; } state.active = other; state.reply = null; $('#rpl').hidden = true;
  $('#ph').hidden = true; for (const x of ['#hd', '#msgs', '#dock', '#eT', '#eB']) $(x).hidden = false;
  $('#app').classList.add('chat'); msgs = []; $('#msgs').dataset.s = ''; renderHead(); renderList(); renderMsgs();
  try { const r = await api('chat?with=' + other); if (state.active === other) { msgs = r.messages; renderMsgs(true); } } catch (e) { say(e.message); }
  ack(); if (innerWidth > 760) $('#txt').focus();
}
$('#back').onclick = () => { closeChat(); renderList(); };
function ack() {
  if (!state.active) return; const id = cid(me.id, state.active), c = convos.get(id);
  if (c && c.unread) { c.unread = 0; renderTabs(); renderList(); title(); }
  api('read', { chat: id }).catch(() => { });
}
function addMsg(m) {
  if (!state.active || m.chat !== cid(me.id, state.active) || msgs.some(x => x.id === m.id)) return;
  msgs.push(m); renderMsgs(true);
}
function renderMsgs(scroll) {
  const box = $('#msgs'); if (box.hidden) return;
  const near = box.scrollHeight - box.scrollTop - box.clientHeight < 180 || !box.dataset.s;
  box.textContent = ''; let day = '';
  const shown = msgs.filter(x => x.ts > clearedAt(state.active));
  if (box.dataset.c !== String(state.active)) { box._ids = new Set(); box._at = new Map(); }
  const ids = box._ids, at = box._at, nowT = Date.now();
  if (!ids.size) shown.forEach(x => ids.add(x.id)); else for (const x of shown) if (!ids.has(x.id)) { ids.add(x.id); at.set(x.id, nowT); }
  if (!shown.length) box.append(el('div', 'chat-empty', 'No messages yet. Say hi 👋'));
  for (const m of shown) {
    const d = new Date(m.ts).toDateString();
    if (d !== day) { day = d; box.append(el('div', 'day', new Date(m.ts).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }))); }
    const rx = Object.values(m.reacts || {}), mine = m.from === me.id;
    const b = el('div', 'b' + (at.has(m.id) && nowT - at.get(m.id) < 700 ? ' in' : '') + (mine ? ' me' : '') + (m.deleted ? ' del' : '') + (rx.length ? ' hasrx' : ''));
    if (m.reply && !m.deleted) { const q = el('div', 'rq'); q.append(el('b', null, m.reply.name), document.createTextNode(m.reply.text)); b.append(q); }
    const gu = !m.deleted && gifOf(m.text);
    if (gu) { const im = new Image(); im.className = 'gif'; im.loading = 'lazy'; im.alt = 'GIF'; im.referrerPolicy = 'no-referrer'; im.src = gu; im.onload = () => { if (near) box.scrollTop = box.scrollHeight; }; b.append(im); b.classList.add('gifb'); }
    else b.append(document.createTextNode(m.deleted ? 'This message was deleted' : m.text));
    const t = el('div', 't'); t.append(el('span', null, fmtT(m.ts))); if (mine && !m.deleted && !isSelfId(state.active)) t.append(el('span', 'tick' + (m.read ? ' rd' : ''), m.read ? '✓✓' : '✓')); b.append(t);
    if (rx.length && !m.deleted) b.append(el('span', 'rx', [...new Set(rx)].join('') + (rx.length > 1 ? ' ' + rx.length : '')));
    if (!m.deleted) b.onclick = () => msgMenu(m); box.append(b);
  }
  box.dataset.c = String(state.active); box.dataset.n = shown.length;
  if (near) { box.scrollTop = box.scrollHeight; box.dataset.s = 1; }
}
function msgMenu(m) {
  const chat = m.chat, w = el('div', 'emo');
  for (const e of ['👍', '❤️', '😂', '😮', '😢', '🙏']) { const b = el('button', null, e); b.onclick = () => { $('#sheetOv').hidden = true; api('react', { chat, id: m.id, emoji: e }).catch(x => say(x.message)); }; w.append(b); }
  const items = [{ label: 'Reply', fn: () => { state.reply = { name: m.from === me.id ? 'You' : nameOf(m.from), text: plain(m.text).slice(0, 80) }; $('#rplT').textContent = state.reply.name + ': ' + state.reply.text; $('#rpl').hidden = false; $('#txt').focus(); } },
    { label: 'Copy', fn: () => { try { navigator.clipboard.writeText(m.text); } catch (e) { /* */ } } }];
  if (m.from === me.id) items.push({ label: 'Delete for everyone', bad: true, fn: () => api('delete', { chat, id: m.id }).catch(x => say(x.message)) });
  items.push({ label: 'Cancel' }); sheet(null, items, w);
}
$('#rplX').onclick = () => { state.reply = null; $('#rpl').hidden = true; };
$('#comp').onsubmit = async e => {
  e.preventDefault(); const t = $('#txt').value.trim(); if (!t || !state.active) return;
  $('#txt').value = ''; const payload = { to: state.active, text: t, reply: state.reply }; state.reply = null; $('#rpl').hidden = true;
  try { const r = await api('send', payload); addMsg(r.m); } catch (err) { $('#txt').value = t; say(err.message); }
};
let lastTyping = 0;
$('#txt').oninput = () => { if (state.active && Date.now() - lastTyping > 2500) { lastTyping = Date.now(); api('typing', { to: state.active }).catch(() => { }); } };
$('#vcallBtn').onclick = () => state.active && startCall(state.active, true);
$('#callBtn').onclick = () => state.active && startCall(state.active, false);

/* ---------- calls: signalling goes through the server, audio and video go peer to peer ---------- */
let dc = null; const REACTS = ['👍', '❤️', '😂', '😮', '👏', '🔥', '🎉', '😢'];
let callState = null, pc = null, localStream = null, outIce = [], iceReady = false, callTick = 0;
const rv = document.createElement('video'); rv.className = 'rv'; rv.autoplay = true; rv.playsInline = true; rv.setAttribute('playsinline', '');
const lv = document.createElement('video'); lv.className = 'lv'; lv.autoplay = true; lv.muted = true; lv.playsInline = true; lv.setAttribute('playsinline', '');
const sig = (type, data) => callState ? api('signal', { to: callState.other, callId: callState.id, type, data }).catch(() => { }) : Promise.resolve();
function mediaErr(e) {
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'Microphone or camera access was blocked. Allow it in your browser or phone settings, then try again.';
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'No microphone or camera was found on this device.';
  if (n === 'NotReadableError') return 'Your microphone or camera is being used by another app.';
  return 'Could not start the call: ' + ((e && e.message) || 'unknown error');
}
const getMedia = video => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: video ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false });
function newPC() {
  const p = new RTCPeerConnection({ iceServers: cfg.iceServers });
  p.ondatachannel = e => setupDC(e.channel);
  p.onicecandidate = e => { if (!e.candidate || !callState) return; const c = e.candidate.toJSON(); if (iceReady) sig('ice', c); else outIce.push(c); };
  p.ontrack = e => { rv.srcObject = e.streams[0]; rv.play().catch(() => { }); if (callState) renderCallUI(); };
  p.onconnectionstatechange = () => {
    if (!callState) return; const s = p.connectionState;
    if (s === 'connected' && callState.phase !== 'active') { callState.phase = 'active'; callState.t0 = Date.now(); renderCallUI(); }
    if (s === 'failed') { sig('end', { reason: 'failed' }); dropCall(); showEnd('Call failed', 'failed', true, 'Could not connect the call. This usually happens when the two phones are on different networks (Wi-Fi and mobile data). Try the same Wi-Fi, or ask whoever runs the app to add a free TURN relay.'); }
  };
  return p;
}
function flushOut() { iceReady = true; for (const c of outIce) sig('ice', c); outIce = []; }
async function flushPending() { for (const c of callState.pending) await pc.addIceCandidate(c).catch(() => { }); callState.pending = []; }
function attachLocal() { lv.srcObject = localStream; lv.play().catch(() => { }); }

async function startCall(other, video) {
  if (callState) { say('You are already on a call.'); return; }
  if (!U(other)) return; if (!isFriend(other)) { say('Add ' + nameOf(other) + ' as a friend first.'); return; }
  if (!navigator.mediaDevices || !window.RTCPeerConnection || !window.isSecureContext) { say('Calls need a secure (https) connection and a modern browser.'); return; }
  const id = rid16(); callState = { id, other, video, dir: 'out', phase: 'calling', pending: [] }; renderCallUI();
  try { localStream = await getMedia(video); } catch (e) { dropCall(); say(mediaErr(e)); return; }
  if (!callState || callState.id !== id) { stopLocal(); return; }
  pc = newPC(); setupDC(pc.createDataChannel('cb')); localStream.getTracks().forEach(t => pc.addTrack(t, localStream)); attachLocal();
  try {
    await pc.setLocalDescription(await pc.createOffer());
    const r = await api('signal', { to: other, callId: id, type: 'invite', data: { video, sdp: pc.localDescription } });
    if (!callState || callState.id !== id) { api('signal', { to: other, callId: id, type: 'end' }).catch(() => { }); return; }
    if (!r.delivered) { dropCall(); if (r.reason === 'offline') showEnd('Not available', 'declined', true, nameOf(other) + ' is offline right now. They will see a missed call.'); else showEnd('Call failed', 'failed', true, 'This person can’t be reached.'); return; }
    flushOut();
  } catch (e) { dropCall(); say(e.message); }
}
async function acceptCall() {
  const cs = callState; if (!cs || cs.phase !== 'ringing') return; cs.phase = 'connecting'; renderCallUI();
  try { localStream = await getMedia(cs.video); } catch (e) { sig('decline', { reason: 'media' }); dropCall(); say(mediaErr(e)); return; }
  if (callState !== cs) { stopLocal(); return; }
  try {
    pc = newPC(); localStream.getTracks().forEach(t => pc.addTrack(t, localStream)); attachLocal();
    await pc.setRemoteDescription(cs.offer); await flushPending();
    await pc.setLocalDescription(await pc.createAnswer());
    await api('signal', { to: cs.other, callId: cs.id, type: 'answer', data: { sdp: pc.localDescription } });
    flushOut();
  } catch (e) { sig('end', { reason: 'error' }); dropCall(); showEnd('Call failed', 'failed', true, navigator.onLine === false ? 'Check your internet connection and try again.' : e.message); }
}
const declineCall = () => { sig('decline', {}); dropCall(); Ring.sfx('end'); };
const endCall = reason => { sig('end', { reason }); dropCall(); Ring.sfx('end'); };
function stopLocal() { if (localStream) localStream.getTracks().forEach(t => t.stop()); localStream = null; }
function dropCall() {
  clearInterval(callTick); if (pc) { try { pc.close(); } catch (e) { /* */ } } pc = null; dc = null; stopLocal();
  rv.srcObject = null; lv.srcObject = null; callState = null; iceReady = false; outIce = []; renderCallUI();
}
async function handleSignal({ from, callId, type, data }) {
  if (type === 'invite') {
    if (callState && callState.id === callId) return;
    if (callState) { api('signal', { to: from, callId, type: 'decline', data: { reason: 'busy' } }).catch(() => { }); return; }
    if (prefs().dnd) { api('signal', { to: from, callId, type: 'decline', data: { reason: 'dnd' } }).catch(() => { }); return; }
    callState = { id: callId, other: from, video: !!(data && data.video), dir: 'in', phase: 'ringing', offer: data && data.sdp, pending: [] };
    renderCallUI(); try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch (e) { /* */ } return;
  }
  if (!callState || callState.id !== callId) return;
  const n = nameOf(callState.other);
  try {
    if (type === 'answer' && pc) { await pc.setRemoteDescription(data.sdp); await flushPending(); callState.phase = 'connecting'; renderCallUI(); }
    else if (type === 'ice') { if (pc && pc.remoteDescription) await pc.addIceCandidate(data).catch(() => { }); else callState.pending.push(data); }
    else if (type === 'decline') { const busy = data && data.reason === 'busy'; dropCall(); showEnd(busy ? 'Line busy' : 'Call declined', 'declined', true, n + (busy ? ' is on another call.' : ' declined the call.')); }
    else if (type === 'end') { const was = callState.phase; dropCall(); if (data && data.reason === 'noanswer') showEnd('No answer', 'declined', true, n + ' didn’t answer.'); else if (data && (data.reason === 'failed' || data.reason === 'error')) showEnd('Call failed', 'failed', true, 'The connection was lost.'); else if (was === 'active' || was === 'connecting') showEnd('Call ended', 'end', false, n); else Ring.sfx('end'); }
  } catch (e) { console.error(e); }
}

const Ring=(()=>{let ctx=null,tm=null,mode=null;
  const unlock=()=>{try{ctx=ctx||new(window.AudioContext||window.webkitAudioContext)();if(ctx.state!=='running')ctx.resume()}catch(e){}};
  ['pointerdown','touchstart','keydown','click'].forEach(e=>addEventListener(e,unlock,{passive:true}));
  function tone(f,t,d,v){const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.02);g.gain.setValueAtTime(v,t+d-.05);g.gain.linearRampToValueAtTime(0,t+d);o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+d+.02)}
  function once(){if(!ctx||ctx.state!=='running')return;const t=ctx.currentTime+.02;
    if(mode==='in'){for(let k=0;k<2;k++){const s=t+k*.5;for(let j=0;j<4;j++){tone(j%2?1046:784,s+j*.1,.09,.16)}}}
    else if(mode==='out'){tone(440,t,1,.1);tone(480,t,1,.1)}
    if(mode==='in'&&navigator.vibrate)try{navigator.vibrate([300,150,300])}catch(e){}}
  const DT={'1':[697,1209],'2':[697,1336],'3':[697,1477],'4':[770,1209],'5':[770,1336],'6':[770,1477],'7':[852,1209],'8':[852,1336],'9':[852,1477],'*':[941,1209],'0':[941,1336],'#':[941,1477]};
  function sfx(k){unlock();if(!ctx||ctx.state!=='running')return;const t=ctx.currentTime+.02;
    if(k==='end'){tone(520,t,.14,.16);tone(390,t+.18,.14,.16);tone(290,t+.36,.24,.16)}
    else if(k==='declined'){for(let i=0;i<3;i++){tone(480,t+i*.5,.25,.13);tone(620,t+i*.5,.25,.13)}}
    else if(k==='failed'){tone(660,t,.16,.16);tone(520,t+.2,.16,.16);tone(380,t+.4,.16,.16);tone(260,t+.6,.4,.16)}
    else if(DT[k]){tone(DT[k][0],t,.14,.09);tone(DT[k][1],t,.14,.09)}}
  return{sfx,set(m){if(m===mode)return;mode=m;clearInterval(tm);tm=null;if(!m)return;unlock();once();tm=setInterval(once,m==='in'?2200:3000)}}})();
let endHide = null;
function showEnd(text, sound, bad, sub) {
  clearTimeout(endHide); Ring.set(null); Ring.sfx(sound); const ov = $('#callOv'), card = $('#callCard'); ov.hidden = false; card.className = 'call glass end' + (bad ? ' bad' : '');
  const kids = [el('div', 'big', bad ? '⚠️' : '📞'), el('h2', null, text)]; if (sub) kids.push(el('p', null, sub)); card.replaceChildren(...kids);
  endHide = setTimeout(() => { endHide = null; if (!callState) ov.hidden = true; }, 2600);
}
addEventListener('offline', () => { if (callState && me) { const n = nameOf(callState.other); dropCall(); showEnd('Call failed', 'failed', true, 'Check your internet connection and try again.'); } });
function setupDC(ch) {
  dc = ch;
  ch.onmessage = e => { try { const d = JSON.parse(e.data); if (d && d.t === 'r' && REACTS.includes(d.e)) floatReact(d.e); } catch (x) { /* ignore */ } };
}
function floatReact(e) {
  const ov = $('#callOv'); if (!ov || ov.hidden) return;
  const f = el('div', 'fl', e); f.style.left = (18 + Math.random() * 64) + '%'; ov.append(f); setTimeout(() => f.remove(), 3200);
}
function sendReact(e) { floatReact(e); try { if (dc && dc.readyState === 'open') dc.send(JSON.stringify({ t: 'r', e })); } catch (x) { /* ignore */ } }
async function flipCam() {
  const cs = callState; if (!cs || !cs.video || !localStream || cs.flipping) return;
  cs.flipping = true; const next = cs.facing === 'environment' ? 'user' : 'environment';
  try {
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: next }, width: { ideal: 640 }, height: { ideal: 480 } } });
    const nt = st.getVideoTracks()[0]; nt.enabled = !cs.camOff;
    const sn = pc && pc.getSenders().find(x => x.track && x.track.kind === 'video'); if (sn) await sn.replaceTrack(nt);
    localStream.getVideoTracks().forEach(t => { localStream.removeTrack(t); t.stop(); }); localStream.addTrack(nt);
    lv.srcObject = localStream; lv.play().catch(() => { }); cs.facing = next;
  } catch (e) { /* the device may have one camera only */ }
  cs.flipping = false; renderCallUI();
}
function renderCallUI() {
  const ov = $('#callOv'), card = $('#callCard');
  Ring.set(callState && me ? (callState.phase === 'ringing' ? 'in' : callState.phase === 'calling' ? 'out' : null) : null);
  if (!callState || !me) { if (!endHide) { ov.hidden = true; card.textContent = ''; } return; }
  clearTimeout(endHide); endHide = null;
  const cs = callState, live = cs.phase === 'active';
  ov.hidden = false; card.className = 'call glass' + (cs.phase === 'calling' || cs.phase === 'ringing' ? ' ring' : '') + (cs.video ? ' vid' : '') + (live ? ' live' : '') + (cs.swap ? ' swap' : '') + (cs.noself ? ' noself' : '') + (cs.facing === 'environment' ? ' back' : '');
  rv.classList.toggle('hid', !cs.video || !rv.srcObject);
  const kids = [rv]; if (cs.video && localStream) kids.push(lv);
  kids.push(avatar(cs.other), el('h2', null, nameOf(cs.other)));
  const status = el('p', null, cs.phase === 'calling' ? 'Calling…' : cs.phase === 'ringing' ? 'Incoming ' + (cs.video ? 'video' : 'voice') + ' call' : cs.phase === 'connecting' ? 'Connecting…' : durS(Date.now() - cs.t0));
  if (live) status.id = 'ctime'; kids.push(status);
  const acts = el('div', 'acts');
  const btn = (cls, fn, label, icon) => { const b = el('button', 'rnd ' + cls); b.setAttribute('aria-label', label); b.innerHTML = ic(icon); b.onclick = fn; return b; };
  if (cs.phase === 'ringing') acts.append(btn('no hang', declineCall, 'Decline', 'phone'), btn('ok', acceptCall, 'Accept', 'phone'));
  else {
    if (live || cs.phase === 'connecting') {
      acts.append(btn('gl' + (cs.muted ? ' act' : ''), () => { cs.muted = !cs.muted; if (localStream) localStream.getAudioTracks().forEach(t => { t.enabled = !cs.muted; }); renderCallUI(); }, cs.muted ? 'Unmute' : 'Mute', cs.muted ? 'mic+slash' : 'mic'));
      if (cs.video) acts.append(btn('gl' + (cs.camOff ? ' act' : ''), () => { cs.camOff = !cs.camOff; if (localStream) localStream.getVideoTracks().forEach(t => { t.enabled = !cs.camOff; }); renderCallUI(); }, cs.camOff ? 'Camera on' : 'Camera off', cs.camOff ? 'video+slash' : 'video'));
    }
    acts.append(btn('no hang', () => endCall('hangup'), 'End call', 'phone'));
    if (live) {
      const kb = btn('gl' + (cs.pad ? ' act' : ''), () => { cs.pad = !cs.pad; renderCallUI(); }, cs.pad ? 'Hide keypad' : 'Keypad', 'phone'); kb.textContent = '⌨️'; acts.insertBefore(kb, acts.lastChild);
    }
  }
  if (live && cs.pad) {
    const d = el('div', 'dig', cs.dig || '\u00a0'), pad = el('div', 'pad');
    for (const k of '123456789*0#') { const b = el('button', null, k); b.type = 'button'; b.onclick = () => { cs.dig = ((cs.dig || '') + k).slice(-18); d.textContent = cs.dig; Ring.sfx(k); try { const sn = pc && pc.getSenders().find(x => x.track && x.track.kind === 'audio'); if (sn && sn.dtmf) sn.dtmf.insertDTMF(k, 120, 60); } catch (e) { /* */ } }; pad.append(b); }
    kids.push(d, pad);
  }
  const vdock = cs.video && cs.phase !== 'ringing' && (live || cs.phase === 'connecting');
  if (vdock) {
    /* video call: one small control pill and a hang up button along the bottom, so the other person stays visible */
    const row = el('div', 'vrow'), x = (cls, fn, label, icon) => btn('gl xs' + cls, fn, label, icon);
    row.append(
      x(cs.muted ? ' act' : '', () => { cs.muted = !cs.muted; if (localStream) localStream.getAudioTracks().forEach(t => { t.enabled = !cs.muted; }); renderCallUI(); }, cs.muted ? 'Unmute' : 'Mute', cs.muted ? 'mic+slash' : 'mic'),
      x(cs.camOff ? ' act' : '', () => { cs.camOff = !cs.camOff; if (localStream) localStream.getVideoTracks().forEach(t => { t.enabled = !cs.camOff; }); renderCallUI(); }, cs.camOff ? 'Camera on' : 'Camera off', cs.camOff ? 'video+slash' : 'video'));
    if (live) row.append(x(cs.tray ? ' act' : '', () => { cs.tray = !cs.tray; renderCallUI(); }, 'React', 'smile'));
    if (localStream) row.append(
      x('', flipCam, 'Flip camera', 'flip'),
      x(cs.swap ? ' act' : '', () => { cs.swap = !cs.swap; renderCallUI(); }, 'Swap view', 'swap'),
      x(cs.noself ? ' act' : '', () => { cs.noself = !cs.noself; renderCallUI(); }, cs.noself ? 'Show mine' : 'Hide mine', 'pip'));
    if (live) { const kb = x(cs.pad ? ' act' : '', () => { cs.pad = !cs.pad; renderCallUI(); }, cs.pad ? 'Hide keypad' : 'Keypad', 'phone'); kb.textContent = '⌨️'; row.append(kb); }
    const dock = el('div', 'vdock'); dock.append(row, btn('no hang md', () => endCall('hangup'), 'End call', 'phone'));
    if (live && cs.tray) { const tr = el('div', 'rtray'); for (const e of REACTS) { const b3 = el('button', null, e); b3.type = 'button'; b3.onclick = () => sendReact(e); tr.append(b3); } kids.push(tr); }
    kids.push(dock);
  } else {
    kids.push(acts);
    if (live) {
      const bar = el('div', 'camb'), w = el('div', 'cbi'); w.append(btn('gl sm' + (cs.tray ? ' act' : ''), () => { cs.tray = !cs.tray; renderCallUI(); }, 'React', 'smile'), el('span', null, 'React')); bar.append(w);
      if (cs.tray) { const tr = el('div', 'rtray'); for (const e of REACTS) { const b3 = el('button', null, e); b3.type = 'button'; b3.onclick = () => sendReact(e); tr.append(b3); } kids.push(tr); }
      kids.push(bar);
    }
  }
  card.replaceChildren(...kids); rv.play().catch(() => { }); lv.play().catch(() => { });
  clearInterval(callTick); if (live) callTick = setInterval(() => { const t = $('#ctime'); if (t && callState && callState.t0) t.textContent = durS(Date.now() - callState.t0); }, 1000);
}

/* ---------- Liquid Glass: light direction and lens refraction ---------- */
(function () {
  const r = document.documentElement; let raf = 0, px = .25, py = 0;
  const upd = () => { raf = 0; r.style.setProperty('--ang', (Math.atan2(py - .5, px - .5) * 180 / Math.PI + 90).toFixed(0) + 'deg'); };
  const mv = e => { px = e.clientX / innerWidth; py = e.clientY / innerHeight; if (!raf) raf = requestAnimationFrame(upd); };
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') mv(e); }, { passive: true });
  addEventListener('pointerdown', mv, { passive: true });
  const ua = navigator.userAgent;
  if (!/Chrome\/|Edg\//.test(ua) || /iPhone|iPad|iPod|CriOS|EdgiOS/.test(ua)) return;
  const map = (bx, by) => {
    const g = (id, x1, y1, x2, y2, c) => "<linearGradient id='" + id + "' x1='" + x1 + "' y1='" + y1 + "' x2='" + x2 + "' y2='" + y2 + "'><stop offset='0' stop-color='" + c + "'/><stop offset='1' stop-color='rgb(128,128,128)' stop-opacity='0'/></linearGradient>";
    const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><defs>" + g('l', 0, 0, 1, 0, 'rgb(255,128,128)') + g('r', 1, 0, 0, 0, 'rgb(0,128,128)') + g('t', 0, 0, 0, 1, 'rgb(128,255,128)') + g('b', 0, 1, 0, 0, 'rgb(128,0,128)') + "</defs><rect width='100' height='100' fill='rgb(128,128,128)'/><rect width='" + bx + "' height='100' fill='url(#l)'/><rect x='" + (100 - bx) + "' width='" + bx + "' height='100' fill='url(#r)'/><rect width='100' height='" + by + "' fill='url(#t)'/><rect y='" + (100 - by) + "' width='100' height='" + by + "' fill='url(#b)'/></svg>";
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  };
  const f = (id, bx, by, sc) => "<filter id='" + id + "' x='0' y='0' width='1' height='1' color-interpolation-filters='sRGB'><feImage href=\"" + map(bx, by) + "\" preserveAspectRatio='none' result='m'/>" +
    [['r', sc * .85, '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0'], ['g', sc, '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0'], ['b', sc * 1.15, '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0']].map(([c, k, m]) => "<feDisplacementMap in='SourceGraphic' in2='m' scale='" + k.toFixed(0) + "' xChannelSelector='R' yChannelSelector='G' result='d" + c + "'/><feColorMatrix in='d" + c + "' values='" + m + "' result='" + c + "'/>").join('') +
    "<feBlend in='r' in2='g' mode='screen' result='rg'/><feBlend in='rg' in2='b' mode='screen'/></filter>";
  const d = document.createElement('div'); d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  d.innerHTML = "<svg xmlns='http://www.w3.org/2000/svg' width='0' height='0'><defs>" + f('lgB', 9, 9, 38) + f('lgW', 4, 30, 24) + '</defs></svg>';
  document.body.append(d); r.classList.add('refract');
})();

/* ---------- boot ---------- */
addEventListener('error', e => { const b = $('#boot'); if (b && !$('#app').hidden === false && $('#auth').hidden) { b.textContent = 'Something went wrong: ' + (e.message || 'unknown error'); b.hidden = false; } });
(async function () {
  applyTheme();
  try { await start(); }
  catch (e) { if (e.status === 401) showAuth('up'); else { $('#boot').textContent = 'Could not reach the server. ' + e.message; } }
})();


const EMOJIS=Array.from('😀😃😄😁😆😅😂🤣😊🙂😉😍🥰😘😋😎🤩🥳😏😒😞😔😢😭😤😡🥺😱😴🤔🙄😬🤗🤫🤭😇🤪😜🤐👍👎👌✌️🤞🤝👏🙌🙏💪👋🤙👀❤️🧡💛💚💙💜🖤💔💕🔥✨🎉🎂🎁🌹☀️🌙⭐🍕🍔🍟🍣🍩☕🍺⚽🏀🎮🎵📷🚗✈️🏠💯✅❌❓❗'.replace(/\uFE0F/g,'')).filter(x=>x.trim());
(function(){const p=document.getElementById('emp'),btn=document.getElementById('emjBtn'),inp=document.getElementById('txt');if(!p||!btn)return;
  for(const e of EMOJIS){const b=document.createElement('button');b.type='button';b.textContent=e;b.onmousedown=ev=>ev.preventDefault();b.onclick=()=>{const s=inp.selectionStart==null?inp.value.length:inp.selectionStart,t=inp.selectionEnd==null?s:inp.selectionEnd;inp.value=inp.value.slice(0,s)+e+inp.value.slice(t);const c=s+e.length;try{inp.setSelectionRange(c,c)}catch(x){}inp.dispatchEvent(new Event('input'))};p.append(b)}
  btn.onmousedown=ev=>ev.preventDefault();btn.onclick=()=>{p.hidden=!p.hidden;btn.textContent=p.hidden?'😊':'⌨️'};
  document.getElementById('comp').addEventListener('submit',()=>{p.hidden=true;btn.textContent='😊'});
})();

/* ---------- wallpapers (chat and call screen), saved on this device ---------- */
const WALLS = { none: ['Default', ''], mint: ['Mint', 'linear-gradient(160deg,#d7f5e6,#b8e6d0)'], sunset: ['Sunset', 'linear-gradient(160deg,#ffd6a5,#ff9ec4 55%,#a78bfa)'], ocean: ['Ocean', 'linear-gradient(160deg,#a5d8ff,#4dabf7 60%,#364fc7)'], lavender: ['Lavender', 'linear-gradient(160deg,#e9d8fd,#c4b5fd)'], forest: ['Forest', 'linear-gradient(160deg,#2b5d3a,#0f2d1c)'], night: ['Night', 'linear-gradient(160deg,#1b1f3b,#0b0d1a)'], dots: ['Dots', 'radial-gradient(rgba(0,0,0,.1) 1.5px,transparent 1.6px) 0 0/18px 18px,#efeae2'] };
const CALLBG = { none: ['Default', ''], aurora: ['Aurora', 'linear-gradient(170deg,#0f9b8e,#5b3df5 70%,#1b1340)'], sunset: ['Sunset', 'linear-gradient(170deg,#ff9a56,#e0457b 60%,#4a1d6b)'], ocean: ['Ocean', 'linear-gradient(170deg,#38bdf8,#2563eb 60%,#0b1b4d)'], forest: ['Forest', 'linear-gradient(170deg,#3a8f5a,#14452b 70%,#081a10)'], night: ['Night', 'linear-gradient(170deg,#2b2f55,#0d0f22)'] };
function applyLook() {
  const r = document.documentElement; let w = '', c = '';
  try {
    const k = localStorage.getItem('cb_wall') || 'none';
    if (k === 'photo') { const d = localStorage.getItem('cb_wallimg'); if (d && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d)) w = 'center/cover no-repeat url("' + d + '")'; } else if (WALLS[k]) w = WALLS[k][1];
    const ck = localStorage.getItem('cb_callbg') || 'none'; if (CALLBG[ck]) c = CALLBG[ck][1];
  } catch (e) { /* */ }
  if (w) r.style.setProperty('--wall', w); else r.style.removeProperty('--wall');
  if (c) r.style.setProperty('--callbg', c); else r.style.removeProperty('--callbg');
  r.classList.toggle('wp', !!w); r.classList.toggle('cbg', !!c);
}
function pickPhoto() {
  const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
  i.onchange = () => {
    const f = i.files && i.files[0]; if (!f) return; const url = URL.createObjectURL(f), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1100 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      try { localStorage.setItem('cb_wallimg', c.toDataURL('image/jpeg', .72)); localStorage.setItem('cb_wall', 'photo'); } catch (e) { say('That photo is too big to save. Try a smaller one.'); return; }
      applyLook();
    };
    im.onerror = () => { URL.revokeObjectURL(url); say('Could not read that image.'); }; im.src = url;
  };
  i.click();
}
function wallSheet(kind) {
  const map = kind === 'wall' ? WALLS : CALLBG, key = kind === 'wall' ? 'cb_wall' : 'cb_callbg'; let cur = 'none'; try { cur = localStorage.getItem(key) || 'none'; } catch (e) { /* */ }
  const g = el('div', 'wgrid');
  for (const [k, v] of Object.entries(map)) {
    const b = el('button', 'wsw' + (cur === k ? ' on' : '')); b.type = 'button'; const sw = el('i'); sw.style.background = v[1] || 'var(--glass2)'; b.append(sw, el('span', null, v[0]));
    b.onclick = () => { try { localStorage.setItem(key, k); } catch (e) { /* */ } applyLook(); $('#sheetOv').hidden = true; }; g.append(b);
  }
  const items = []; if (kind === 'wall') items.push({ label: 'Choose a photo…', fn: pickPhoto }); items.push({ label: 'Close' });
  sheet(kind === 'wall' ? 'Chat wallpaper' : 'Call background', items, g);
}

/* ---------- GIF picker ---------- */
(function () {
  const p = $('#gifp'), btn = $('#gifBtn'); if (!p || !btn) return;
  let t0 = 0, built = false;
  const q = el('input', 'fld'), msg = el('div', 'gmsg'), grid = el('div', 'gg'), paste = el('input', 'fld'), pb = el('button', 'btn pri', 'Send');
  q.placeholder = 'Search GIFs'; q.autocomplete = 'off'; q.autocapitalize = 'none'; paste.placeholder = 'Or paste a GIPHY or Tenor link'; paste.autocomplete = 'off'; paste.autocapitalize = 'none'; pb.type = 'button';
  const bot = el('div', 'gbot'); bot.append(paste, pb); p.append(q, msg, grid, bot);
  async function sendGif(u) {
    if (!GIF_OK.test(u)) { msg.textContent = 'Only GIPHY and Tenor links work.'; return; } if (!state.active) return;
    p.hidden = true; try { const r = await api('send', { to: state.active, text: '[gif] ' + u, reply: null }); addMsg(r.m); } catch (e) { say(e.message); }
  }
  pb.onclick = () => { const u = paste.value.trim(); if (u) { paste.value = ''; sendGif(u); } };
  async function load() {
    msg.textContent = 'Loading…'; grid.textContent = '';
    try {
      const r = await api('gifs?q=' + encodeURIComponent(q.value.trim()));
      if (r.nokey) { msg.textContent = 'GIF search is not set up on this site yet. You can still paste a GIPHY or Tenor link below.'; return; }
      if (r.error) { msg.textContent = r.error; return; }
      msg.textContent = r.gifs.length ? '' : 'No GIFs found.';
      for (const g of r.gifs) { const b = el('button', 'gi'); b.type = 'button'; const im = new Image(); im.src = g.thumb; im.alt = 'GIF'; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer'; b.append(im); b.onclick = () => sendGif(g.url); grid.append(b); }
    } catch (e) { msg.textContent = e.message; }
  }
  q.oninput = () => { clearTimeout(t0); t0 = setTimeout(load, 400); };
  btn.onclick = () => { p.hidden = !p.hidden; if (!p.hidden) { const e = $('#emp'); if (e) e.hidden = true; if (!built) { built = true; load(); } } };
  $('#emjBtn').addEventListener('click', () => { p.hidden = true; });
  $('#comp').addEventListener('submit', () => { p.hidden = true; });
})();

/* ---------- jump to latest (shown in Liquid Glass) ---------- */
(function () {
  const box = $('#msgs'), main = $('#main'); if (!box || !main) return;
  const tb = el('button', 'circ tobot'); tb.type = 'button'; tb.setAttribute('aria-label', 'Jump to latest'); tb.innerHTML = ic('down'); main.append(tb);
  tb.onclick = () => box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
  box.addEventListener('scroll', () => tb.classList.toggle('show', box.scrollHeight - box.scrollTop - box.clientHeight > 280), { passive: true });
  new MutationObserver(() => { tb.innerHTML = ic('down'); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
})();


/* ---------- alerts when the app is closed (web push) ---------- */
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent), isStandalone = () => navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
const pushOK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const keyBytes = k => { const p = '='.repeat((4 - k.length % 4) % 4), r = atob((k + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* needs https */ });
  navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'open' && me && U(e.data.from)) openChat(e.data.from); });
}
async function pushSubscribe() {
  const reg = await navigator.serviceWorker.ready, { key } = await api('push/key'), want = keyBytes(key);
  let sub = await reg.pushManager.getSubscription();
  if (sub && sub.options && sub.options.applicationServerKey) { const have = new Uint8Array(sub.options.applicationServerKey); if (have.length !== want.length || have.some((b, i) => b !== want[i])) { await sub.unsubscribe(); sub = null; } }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
  await api('push/sub', { sub: sub.toJSON() });
}
function installHelp() {
  sheet('Add to Home Screen first', [{ label: 'OK', pri: true }], el('p', 'hint', 'iPhone only allows alerts for apps on the Home Screen. In Safari tap the Share button, choose Add to Home Screen, then open Chatterbox from there and turn alerts on.'));
}
async function enablePush() {
  if (!pushOK()) { if (isIOS && !isStandalone()) installHelp(); else say('This browser can’t show alerts when the app is closed.'); return false; }
  if (isIOS && !isStandalone()) { installHelp(); return false; }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { say('Alerts are blocked. Allow notifications for Chatterbox in your phone settings.'); return false; }
    await pushSubscribe(); try { localStorage.setItem('cb_push', '1'); } catch (e) { /* */ } return true;
  } catch (e) { say('Could not turn on alerts: ' + e.message); return false; }
}
async function disablePush() {
  try { localStorage.setItem('cb_push', '0'); const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) { await api('push/unsub', { endpoint: sub.endpoint }).catch(() => { }); await sub.unsubscribe(); } } catch (e) { /* */ }
}
function pushRow() {
  let on = false; try { on = localStorage.getItem('cb_push') === '1' && 'Notification' in window && Notification.permission === 'granted'; } catch (e) { /* */ }
  const t = toggle(on, async v => { if (v) { const ok = await enablePush(); if (!ok) t.querySelector('input').checked = false; } else disablePush(); });
  return srow('Call and message alerts', t);
}
function pushBoot() {
  let want = false, asked = false; try { want = localStorage.getItem('cb_push') === '1'; asked = localStorage.getItem('cb_pushask') === '1'; } catch (e) { /* */ }
  if (pushOK() && want && Notification.permission === 'granted') { pushSubscribe().catch(() => { }); return; }
  const m = /[?&]open=([a-f0-9]{16})/.exec(location.search); if (m && U(m[1])) { openChat(m[1]); history.replaceState(null, '', '/'); }
  if (asked || (pushOK() && Notification.permission !== 'default') || (!pushOK() && !isIOS)) return;
  setTimeout(() => {
    try { localStorage.setItem('cb_pushask', '1'); } catch (e) { /* */ }
    if (callState) return;
    const ios = isIOS && !isStandalone();
    sheet('Get calls when the app is closed', ios ? [{ label: 'Show me how', pri: true, fn: installHelp }, { label: 'Not now' }] : [{ label: 'Turn on alerts', pri: true, fn: enablePush }, { label: 'Not now' }],
      el('p', 'hint', ios ? 'Add Chatterbox to your Home Screen to be alerted when someone calls or messages you and the app is closed.' : 'Allow notifications so you are alerted when someone calls or messages you and the app is closed.'));
  }, 1800);
}

/* ---------- CharAi (Liquid Glass only) ---------- */
const AI_K = () => 'cb_aih_' + (me && me.id);
let aiBusy = false;
const aiHist = () => { try { return JSON.parse(localStorage.getItem(AI_K()) || '[]'); } catch (e) { return []; } };
const aiSave = h => { try { localStorage.setItem(AI_K(), JSON.stringify(h.slice(-40))); } catch (e) { /* */ } };
function renderAI(L) {
  const h = aiHist(), w = el('div', 'aiw'), top = el('div', 'aitop'), lo = el('div', 'ailogo'), tx = el('div', 'mid');
  lo.innerHTML = ic('spark'); tx.append(el('div', 'nm', 'CharAi'), el('div', 'sub', 'Your assistant inside Chatterbox')); top.append(lo, tx);
  if (h.length) { const cb = el('button', 'btn sm', 'Clear'); cb.type = 'button'; cb.onclick = () => { aiSave([]); renderList(); }; top.append(cb); }
  w.append(top);
  const col = el('div', 'aim');
  if (!h.length) {
    col.append(el('div', 'b', 'Hi ' + (((me.name || '').split(' ')[0]) || 'there') + '! I’m CharAi 👋 Ask me anything, or try one of these:'));
    const chips = el('div', 'aichips');
    for (const t of ['Tell me a joke', 'Flip a coin', 'Give me a fun fact', 'Help me reply to a message']) { const b = el('button', 'btn', t); b.type = 'button'; b.onclick = () => aiSend(t); chips.append(b); }
    col.append(chips);
  }
  for (const m of h) col.append(el('div', 'b' + (m.role === 'user' ? ' me' : ''), m.content));
  if (aiBusy) { const t = el('div', 'b aidots'); t.innerHTML = '<i></i><i></i><i></i>'; col.append(t); }
  w.append(col); L.append(w); L.scrollTop = L.scrollHeight;
}
async function aiSend(text) {
  text = (text || '').trim(); if (!text || aiBusy || !me) return;
  const h = aiHist(); h.push({ role: 'user', content: text.slice(0, 1000) }); aiSave(h); aiBusy = true; if (state.tab === 'ai') renderList();
  let reply;
  try { reply = (await api('ai', { messages: h.slice(-12) })).reply; } catch (e) { reply = e.message || 'Something went wrong.'; }
  const h2 = aiHist(); h2.push({ role: 'assistant', content: reply }); aiSave(h2); aiBusy = false; if (state.tab === 'ai') renderList();
}
$('#aiBar').onsubmit = e => { e.preventDefault(); const i = $('#aiTxt'), v = i.value; i.value = ''; aiSend(v); };
