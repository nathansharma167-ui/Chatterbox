/* Chatterbox service worker: shows call and message alerts when the app is closed */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (x) { /* empty push */ }
  const call = d.type === 'call', name = d.name || 'Chatterbox';
  e.waitUntil(self.registration.showNotification(call ? '📞 ' + name + ' is calling' : name, {
    body: call ? (d.video ? 'Incoming video call' : 'Incoming voice call') + ' · tap to answer' : (d.text || 'New message'),
    tag: call ? 'call-' + d.callId : 'msg-' + d.from, renotify: true, requireInteraction: call,
    vibrate: call ? [400, 200, 400, 200, 400, 200, 400] : [120],
    icon: 'icon-192.png', badge: 'icon-192.png', data: { type: d.type, from: d.from, callId: d.callId },
    actions: call ? [{ action: 'decline', title: 'Decline' }, { action: 'answer', title: 'Answer' }] : []
  }));
});
self.addEventListener('notificationclick', e => {
  const n = e.notification, d = n.data || {}; n.close();
  e.waitUntil((async () => {
    if (d.type === 'call' && e.action === 'decline') {
      try { await fetch('/api/signal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ to: d.from, callId: d.callId, type: 'decline', data: { reason: 'declined' } }) }); } catch (x) { /* offline */ }
      return;
    }
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.length) { const w = wins[0]; try { await w.focus(); } catch (x) { /* */ } w.postMessage({ type: 'open', from: d.from }); }
    else await self.clients.openWindow('/?open=' + (d.from || ''));
  })());
});
