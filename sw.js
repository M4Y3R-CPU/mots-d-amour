importScripts('./idb.js');

const CACHE = 'mots-v5';
const ASSETS = [
  './',
  './index.html',
  './idb.js',
  './paper.css',
  './sketch.js',
  './art/luvu.png',
  './art/heart-big.png',
  './art/h-lime.png',
  './art/h-orange.png',
  './art/h-magenta.png',
  './art/h-blue.png',
  './art/h-mint.png',
  './art/h-peach.png',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/badge-96.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Réseau d'abord (pour avoir les mises à jour), cache si hors-ligne.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('/admin.html') || url.pathname.endsWith('.json')) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))),
  );
});

self.addEventListener('push', (e) => {
  let msg;
  try {
    msg = e.data.json();
  } catch {
    msg = { body: e.data ? e.data.text() : '' };
  }
  msg.id = msg.id || `m-${Date.now()}`;
  msg.sentAt = msg.sentAt || new Date().toISOString();
  msg.title = msg.title || 'Un petit mot pour toi 💌';

  e.waitUntil((async () => {
    if (!msg.test) await idbPut(msg);
    await self.registration.showNotification(msg.title, {
      body: msg.body,
      icon: './icons/icon-192.png',
      badge: './icons/badge-96.png',
      tag: 'mot-' + msg.id,
      vibrate: [80, 60, 80],
      data: { url: './?m=' + encodeURIComponent(msg.id) },
    });
    const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
    clients.forEach((c) => c.postMessage({ type: 'new-message', id: msg.id }));
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of clients) {
      if (c.url.startsWith(self.registration.scope) && 'focus' in c) {
        c.postMessage({ type: 'new-message' });
        return c.focus();
      }
    }
    return self.clients.openWindow(target);
  })());
});
