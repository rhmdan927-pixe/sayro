/* SAYRØ / سايرو — Smart PWA Service Worker (v1086 — Lazy Owner CMS + Offline) */
const CACHE_VERSION = 'sayro-pwa-v1086';
const OFFLINE_MEDIA_CACHE = 'sayro-offline-pages-v1';
const COVERS_CACHE = 'sayro-covers-v2';

const CORE_ASSETS = [
  './',
  './index.html',
  './css/styles.css?v=1086',
  './js/01-core.js?v=1086',
  './js/02-views.js?v=1086',
  './js/03-media.js?v=1086',
  './js/05-social.js?v=1086',
  './js/06-v100-arcade.js?v=1086',
  './manifest.json?v=1086',
  './icon-192.png?v=1086',
  './icon-512.png?v=1086',
  './apple-touch-icon.png?v=1086'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_VERSION && k !== OFFLINE_MEDIA_CACHE && k !== COVERS_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never cache Firebase / APIs / external embed frames / lazy Owner CMS bundle
  if (
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('firebase') ||
    url.hostname.includes('identitytoolkit') ||
    url.hostname.includes('workers.dev') ||
    url.hostname.includes('graphql.anilist.co') ||
    url.pathname.endsWith('/04-owner.js')
  ) {
    return;
  }

  // Same-origin HTML/CSS/JS: Network-first with cache fallback
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  // Cover images: Cache-first
  if (req.destination === 'image') {
    event.respondWith(
      caches.open(COVERS_CACHE).then((cache) =>
        cache.match(req).then((hit) => {
          if (hit) return hit;
          return fetch(req).then((res) => {
            if (res && res.status === 200) cache.put(req, res.clone()).catch(() => {});
            return res;
          }).catch(() => hit);
        })
      )
    );
  }
});

self.addEventListener('message', (e) => { if (e && e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
