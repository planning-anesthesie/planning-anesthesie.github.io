// Cache hors ligne : l'appli s'ouvre sans réseau. Changer VERSION à chaque mise à jour des fichiers.
const VERSION = 'planning-service-v82';
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './supabase.js'
];
const CDN = ['fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', e => {
  e.waitUntil(
    caches
      .open(VERSION)
      .then(c => c.addAll(FILES))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches
      .keys()
      .then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const same = u.origin === location.origin;
  if (!same && !CDN.includes(u.hostname)) return; // API Supabase : jamais en cache
  if (same) {
    // Réseau d'abord pour l'appli (mises à jour immédiates), cache si hors ligne
    e.respondWith(
      fetch(u.href, { cache: 'no-cache', credentials: 'same-origin' })
        .then(res => {
          if (res.ok) {
            const cp = res.clone();
            caches.open(VERSION).then(c => c.put(e.request, cp));
          }
          return res;
        })
        .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
    );
  } else {
    e.respondWith(
      caches.match(e.request).then(
        r =>
          r ||
          fetch(e.request).then(res => {
            const cp = res.clone();
            caches.open(VERSION).then(c => c.put(e.request, cp));
            return res;
          })
      )
    );
  }
});

// Notifications de rappel (envoyées par la fonction Supabase « rappels »)
self.addEventListener('push', e => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch (_) {
    d = { body: e.data ? e.data.text() : '' };
  }
  const cat = /echange/.test(d.url || '')
    ? 'echange'
    : /définitif/.test(d.title || '')
      ? 'final'
      : /#chat/.test(d.url || '')
        ? 'chat'
        : /#modifs/.test(d.url || '')
          ? 'modifs'
          : /#reunion/.test(d.url || '')
            ? 'reunion'
            : 'rappel';
  // une seule alerte par catégorie sur l'appareil : les précédentes non lues sont regroupées (« 3 nouveaux… »)
  e.waitUntil(
    self.registration.getNotifications().then(old => {
      let n = 1;
      // réunions : jamais regroupées, chacune a son jour et son heure
      for (const o of old)
        if (cat !== 'reunion' && (o.data && o.data.cat) === cat) {
          n += o.data.n || 1;
          o.close();
        }
      const title =
        n > 1 && cat === 'chat'
          ? n + ' nouveaux messages dans le chat'
          : n > 1 && cat === 'modifs'
            ? n + ' nouvelles alertes sur les propositions'
            : n > 1 && cat === 'echange'
              ? n + " nouvelles alertes d'échange"
              : d.title || 'Planning de service';
      return self.registration.showNotification(title, {
        body: (n > 1 ? 'Dernier : ' : '') + (d.body || 'Pensez à compléter votre planning.'),
        icon: './icon-192.png',
        badge: './icon-192.png',
        tag: cat + '-' + Date.now(),
        renotify: true,
        silent: false,
        vibrate: [200, 100, 200],
        data: { url: d.url || './', cat, n }
      });
    })
  );
});
// l'appli ouverte sur cet appareil demande d'effacer les alertes déjà vues
self.addEventListener('message', e => {
  if (e.data === 'clear-notifs')
    e.waitUntil(self.registration.getNotifications().then(l => l.forEach(n => n.close())));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
      const u = (e.notification.data && e.notification.data.url) || './';
      for (const c of l)
        if ('focus' in c) {
          if (/echanges/.test(u)) c.postMessage('echanges');
          else if (/#chat/.test(u)) c.postMessage('chat');
          else if (/#modifs/.test(u)) c.postMessage('modifs');
          else if (/#reunion-/.test(u)) c.postMessage(u.split('#')[1]);
          return c.focus();
        }
      return clients.openWindow((e.notification.data && e.notification.data.url) || './');
    })
  );
});
