const CACHE_NAME = 'maqraa-artaqi-v17';
const OFFLINE_AUDIO_CACHE_NAME = 'maqraa-audio-offline-v1';

const CORE_ASSETS = [
  '/Irtq/',
  '/Irtq/index.html',
  '/Irtq/surah.html',
  '/Irtq/prayers.html',
  '/Irtq/tasmee3.html',
  '/Irtq/adhkar.html',
  '/Irtq/adhkar-details.html',
  '/Irtq/achievements.html',
  '/Irtq/settings.html',
  '/Irtq/favorites.html',
  '/Irtq/notes.html',
  '/Irtq/css/style.css',
  '/Irtq/js/app.js',
  '/Irtq/js/data.js',
  '/Irtq/js/prayers.js',
  '/Irtq/js/storage.js',
  '/Irtq/data/quran-meta.json',
  '/Irtq/data/surahs/1.json',
  '/Irtq/data/surahs/2.json',
  '/Irtq/data/adhkar.json',
  '/Irtq/manifest.json',
  '/Irtq/assets/icons/icon.svg',
  '/Irtq/assets/icons/pwa-192x192.png',
  '/Irtq/assets/icons/pwa-512x512.png',
  '/Irtq/assets/icons/apple-touch-icon.png'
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
          .filter((key) => key.startsWith('maqraa-artaqi-') && key !== CACHE_NAME && key !== OFFLINE_AUDIO_CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Skip backend API routes
  if (url.pathname.startsWith('/Irtq/api/')) {
    return;
  }

  // External or local MP3 audio: check explicit offline audio pack first (with Range support), otherwise stream over network
  if (
    url.pathname.endsWith('.mp3') ||
    url.hostname.includes('mp3quran.net') ||
    url.hostname.includes('everyayah.com') ||
    url.hostname.includes('islamic.network') ||
    url.hostname.includes('quranicaudio.com') ||
    url.hostname.includes('verses.quran.com')
  ) {
    event.respondWith(
      (async () => {
        try {
          const audioCache = await caches.open(OFFLINE_AUDIO_CACHE_NAME);
          const cached = await audioCache.match(request.url);
          if (cached) {
            const rangeHeader = request.headers.get('Range');
            if (rangeHeader) {
              const blob = await cached.blob();
              const total = blob.size;
              const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
              if (match && total > 0) {
                const start = Number(match[1]);
                const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
                if (start >= total || start > end) {
                  return new Response(null, {
                    status: 416,
                    headers: { 'Content-Range': `bytes */${total}` }
                  });
                }
                const sliced = blob.slice(start, end + 1, cached.headers.get('Content-Type') || 'audio/mpeg');
                return new Response(sliced, {
                  status: 206,
                  statusText: 'Partial Content',
                  headers: {
                    'Content-Type': cached.headers.get('Content-Type') || 'audio/mpeg',
                    'Content-Range': `bytes ${start}-${end}/${total}`,
                    'Content-Length': String(sliced.size),
                    'Accept-Ranges': 'bytes'
                  }
                });
              }
            }
            return cached;
          }
        } catch {
          // Fall through to network
        }
        try {
          return await fetch(request);
        } catch {
          return fetch(request.url, { mode: 'no-cors' });
        }
      })()
    );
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
    if (url.pathname.startsWith('/Irtq/data/') || url.pathname.startsWith('/Irtq/assets/')) {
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
      url.pathname === '/Irtq/' ||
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
              if (request.mode === 'navigate') return caches.match('/Irtq/index.html');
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

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || '/Irtq/index.html';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if ('focus' in client) {
          client.navigate?.(targetUrl).catch(() => null);
          return client.focus();
        }
      }
      return self.clients.openWindow?.(targetUrl);
    })
  );
});
