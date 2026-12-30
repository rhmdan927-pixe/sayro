/* SAYRØ / سايرو — Smart PWA Service Worker (v98 — Instant Offline + Dedicated Cover Cache) */
const CACHE_VERSION = 'sayro-pwa-v98';
const OFFLINE_MEDIA_CACHE = 'sayro-offline-pages-v1';
const COVERS_CACHE = 'sayro-covers-v2';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json?v=98',
  './icon-192.png?v=98',
  './icon-512.png?v=98',
  './apple-touch-icon.png?v=98'
];
const CORE_CDN_ASSETS = [
  'https://cdn.tailwindcss.com'
];

const BYPASS_HOSTS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebaseinstallations.googleapis.com',
  'firebasestorage.googleapis.com',
  'firebaseapp.com',
  'accounts.google.com',
  'apis.google.com',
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
const COVER_HOST_RX = /(?:^|\.)(?:anilist\.co|myanimelist\.net|kitsu\.io|imgur\.com|mangadex\.org)$/i;
const STATIC_CDN_HOST_RX = /^(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.tailwindcss\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net)$/i;

function hostMatchesDomain(hostname, domain) {
  const h = String(hostname || '').toLowerCase();
  const d = String(domain || '').toLowerCase();
  return h === d || h.endsWith('.' + d);
}

function isCacheableResponse(res) {
  if (!res || !(res.ok || res.type === 'opaque')) return false;
  const cc = (res.headers && res.headers.get('cache-control') || '').toLowerCase();
  if (cc.includes('no-store') || cc.includes('private')) return false;
  return true;
}

function offlineFallbackResponse(status = 504) {
  return new Response('', { status, statusText: 'Offline' });
}

function fetchWithTimeout(req, timeoutMs = 2400) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('NET_TIMEOUT')), timeoutMs);
    fetch(req).then((res) => {
      clearTimeout(timer);
      resolve(res);
    }).catch((err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function trimCoverCache() {
  try {
    const cache = await caches.open(COVERS_CACHE);
    const keys = await cache.keys();
    if (keys.length > 420) {
      await Promise.all(keys.slice(0, keys.length - 360).map((k) => cache.delete(k)));
    }
  } catch {}
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => Promise.allSettled([
        ...CORE_ASSETS.map((asset) => cache.add(asset).catch(() => {})),
        ...CORE_CDN_ASSETS.map((cdnUrl) =>
          fetch(new Request(cdnUrl, { mode: 'no-cors' }))
            .then((res) => { if (res && (res.ok || res.type === 'opaque')) return cache.put(cdnUrl, res); })
            .catch(() => {})
        )
      ]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k !== CACHE_VERSION && k !== OFFLINE_MEDIA_CACHE && k !== COVERS_CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => trimCoverCache())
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

  // 1. External Images: Check Offline Manga Vault first, then Dedicated Covers Cache (Zero blank flicker!)
  const isImageReq = req.destination === 'image' || IMAGE_EXT_RX.test(url.pathname);
  if (isImageReq && url.origin !== self.location.origin) {
    event.respondWith(
      (async () => {
        try {
          const mediaCache = await caches.open(OFFLINE_MEDIA_CACHE);
          const savedOffline = await mediaCache.match(req.url);
          if (savedOffline) return savedOffline;

          // NEVER intercept or serve opaque cached responses to CORS Canvas fetches!
          if (req.mode === 'cors') {
            return await fetch(req);
          }

          const isCover = COVER_HOST_RX.test(url.hostname);
          if (isCover) {
            const coverCache = await caches.open(COVERS_CACHE);
            const cachedCover = await coverCache.match(req.url);
            const netPromise = fetch(req).then((res) => {
              if (res && (res.ok || res.type === 'opaque')) {
                coverCache.put(req.url, res.clone()).catch(() => {});
              }
              return res;
            }).catch(() => null);
            if (cachedCover) {
              event.waitUntil(netPromise);
              return cachedCover;
            }
            const netRes = await netPromise;
            if (netRes) return netRes;
            return offlineFallbackResponse(504);
          }

          const liveRes = await fetch(req);
          return liveRes;
        } catch {
          try {
            const mediaCache = await caches.open(OFFLINE_MEDIA_CACHE);
            const fallback = await mediaCache.match(req, { ignoreVary: true });
            if (fallback) return fallback;
          } catch {}
          return offlineFallbackResponse(504);
        }
      })()
    );
    return;
  }

  if (BYPASS_HOSTS.some((h) => hostMatchesDomain(url.hostname, h))) return;
  if (url.pathname.includes('/__/auth/') || url.searchParams.has('code') || url.searchParams.has('state')) return;
  if (/\.(m3u8|ts|mp4|webm|mkv)(\?|#|$)/i.test(url.pathname)) return;

  // 2. Navigation (index.html): Network-First with fast 2.4s timeout fallback to Cache for instant offline boot!
  const isNav = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  if (isNav) {
    event.respondWith(
      fetchWithTimeout(req, 2400)
        .then((res) => {
          if (res && res.type === 'basic' && isCacheableResponse(res)) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put('./index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req)
            .then((r) => r || caches.match('./index.html') || caches.match('./'))
            .then((r) => r || offlineFallbackResponse(503))
        )
    );
    return;
  }

  // 3. Static App Assets & CDNs (Tailwind, Google Fonts, PDF.js, HLS.js): Cache-First + Background Refresh
  const isSameOriginStatic = url.origin === self.location.origin && (url.pathname.endsWith('/') || STATIC_EXT_RX.test(url.pathname));
  const isStaticCDN = STATIC_CDN_HOST_RX.test(url.hostname);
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
          .catch(() => cached || offlineFallbackResponse(504));
        if (cached) {
          event.waitUntil(netFetch.catch(() => {}));
          return cached;
        }
        return netFetch;
      })
    );
  }
});
