/* SAYRØ / سايرو — Smart PWA Service Worker (v88 — Persistent Offline Manga Vault) */
const CACHE_VERSION = 'sayro-pwa-v88';
const OFFLINE_MEDIA_CACHE = 'sayro-offline-pages-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json?v=88',
  './icon-192.png?v=88',
  './icon-512.png?v=88',
  './apple-touch-icon.png?v=88'
];

const BYPASS_HOSTS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebaseinstallations.googleapis.com',
  'firebasestorage.googleapis.com',
  'generativelanguage.googleapis.com',
  'aiplatform.googleapis.com',
  'workers.dev',
  'graphql.anilist.co',
  'api.jikan.moe',
  'archive.org',
  'r2.dev',
  'dropbox.com',
  'dl.dropboxusercontent.com',
  'anisrc.ru',
  'vidora.ac',
  '1337embed.wtf',
  'videasy.org',
  'megaplay.buzz'
];

const STATIC_EXT_RX = /\.(?:html|css|js|json|png|jpg|jpeg|webp|svg|ico|woff2?)$/i;
const IMAGE_EXT_RX = /\.(?:png|jpe?g|webp|gif|avif)(?:\?|#|$)/i;

function isCacheableResponse(res) {
  if (!res || !(res.ok || res.type === 'opaque')) return false;
  const cc = (res.headers && res.headers.get('cache-control') || '').toLowerCase();
  if (cc.includes('no-store') || cc.includes('private')) return false;
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => Promise.allSettled(
        CORE_ASSETS.map((asset) => cache.add(asset).catch(() => {}))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k !== CACHE_VERSION && k !== OFFLINE_MEDIA_CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.destination === 'video' || req.destination === 'audio') return;
  if (req.headers.has('range') || req.headers.has('authorization')) return;

  let url;
  try { url = new URL(req.url); } catch { return; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // 1. Offline Manga Pages & Covers Vault: serve saved offline images seamlessly even in Airplane Mode!
  const isImageReq = req.destination === 'image' || IMAGE_EXT_RX.test(url.pathname);
  if (isImageReq && url.origin !== self.location.origin) {
    event.respondWith(
      caches.open(OFFLINE_MEDIA_CACHE).then((mediaCache) =>
        mediaCache.match(req.url).then((saved) => {
          if (saved) return saved;
          return fetch(req).catch(() => mediaCache.match(req, { ignoreVary: true }));
        })
      )
    );
    return;
  }

  if (BYPASS_HOSTS.some((h) => url.hostname.includes(h))) return;
  if (/\.(m3u8|ts|mp4|webm|mkv)(\?|#|$)/i.test(url.pathname)) return;

  const isNav = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  if (isNav) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.type === 'basic' && isCacheableResponse(res)) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put('./index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html') || caches.match('./')))
    );
    return;
  }

  const isSameOriginStatic = url.origin === self.location.origin && (url.pathname.endsWith('/') || STATIC_EXT_RX.test(url.pathname));
  const isStaticCDN = /fonts\.(googleapis|gstatic)\.com|cdn\.tailwindcss\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/i.test(url.hostname);
  if (isSameOriginStatic || isStaticCDN) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const netFetch = fetch(req)
          .then((res) => {
            if (isCacheableResponse(res)) {
              const copy = res.clone();
              caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || netFetch;
      })
    );
  }
});
