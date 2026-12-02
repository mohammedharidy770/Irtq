const CACHE_NAME = 'maqraa-artaqi-v6';

const CORE_ASSETS = [
  '/',
  '/index.html',
  '/surah.html',
  '/prayers.html',
  '/tasmee3.html',
  '/adhkar.html',
  '/adhkar-details.html',
  '/achievements.html',
  '/settings.html',
  '/favorites.html',
  '/notes.html',
  '/css/style.css',
  '/js/app.js',
  '/js/data.js',
  '/js/prayers.js',
  '/js/storage.js',
  '/data/quran-meta.json',
  '/data/surahs/1.json',
  '/data/surahs/2.json',
  '/data/adhkar.json',
  '/manifest.json',
  '/assets/icons/icon.svg',
  '/assets/icons/pwa-192x192.png',
  '/assets/icons/pwa-512x512.png',
  '/assets/icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        CORE_ASSETS.map((url) => cache.add(url).catch(() => null))
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Skip backend API routes and external audio MP3 streams
  if (url.pathname.startsWith('/api/') || url.pathname.endsWith('.mp3') || url.hostname.includes('islamic.network') || url.hostname.includes('everyayah.com')) {
    return;
  }

  // Google Fonts: Cache First
  if (url.hostname.includes('fonts.googleapis.com') || url.hostname.includes('fonts.gstatic.com')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        }).catch(() => cached);
      })
    );
    return;
  }

  // Same-origin requests
  if (url.origin === self.location.origin) {
    // Immutable Quran & Adhkar JSON data + icons: Cache First for instant loads
    if (url.pathname.startsWith('/data/') || url.pathname.startsWith('/assets/')) {
      event.respondWith(
        caches.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request)
            .then((response) => {
              if (response && response.status === 200) {
                const clone = response.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
              }
              return response;
            })
            .catch(() => new Response('', { status: 503, statusText: 'Offline' }));
        })
      );
      return;
    }

    // HTML, CSS, JS, Manifest: Network first, fallback to cache
    if (
      request.mode === 'navigate' ||
      url.pathname === '/' ||
      url.pathname.endsWith('.html') ||
      url.pathname.endsWith('.css') ||
      url.pathname.endsWith('.js') ||
      url.pathname.endsWith('.json')
    ) {
      event.respondWith(
        fetch(request)
          .then((response) => {
            if (response && response.status === 200) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return response;
          })
          .catch(() =>
            caches.match(request).then((c) => {
              if (c) return c;
              if (request.mode === 'navigate') return caches.match('/index.html');
              return new Response('', { status: 503, statusText: 'Offline' });
            })
          )
      );
      return;
    }

    // Other static media: Cache first, background refresh
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetchPromise = fetch(request)
          .then((response) => {
            if (response && response.status === 200) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return response;
          })
          .catch(() => cached);
        return cached || fetchPromise;
      })
    );
  }
});
