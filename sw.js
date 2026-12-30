// Naikkan angka versi ini bila ingin memaksa pembersihan cache lama secara instan
const CACHE_NAME = 'shine-pwa-v4';
const NETWORK_TIMEOUT_MS = 3500;

const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './logoshine.png',
  './logo-s.png',
  './icon.jpeg',
];

// Install: simpan aset dasar & langsung aktif tanpa menunggu tab ditutup
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(APP_SHELL.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

// Activate: hapus semua cache versi lama & langsung ambil alih halaman terbuka
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

// Fetch: tangani origin sendiri (dengan timeout saat sinyal lemah) & fallback CDN saat offline
self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Abaikan request non-GET dan request API Supabase agar data selalu real-time
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.includes('supabase.co')) return;

  // Untuk file lokal / origin yang sama
  if (url.origin === self.location.origin) {
    const isStaticAsset = /\.(png|jpe?g|webp|svg|ico|webmanifest|css|js)$/i.test(url.pathname);

    event.respondWith(
      caches.match(req).then((cached) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);

        const networkFetch = fetch(req, { cache: 'no-cache', signal: controller.signal })
          .then((res) => {
            clearTimeout(timer);
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
            }
            return res;
          })
          .catch(() => {
            clearTimeout(timer);
            return cached || caches.match('./index.html');
          });

        // Aset gambar/manifest/ikon: pakai cache dulu bila ada, tetap refresh di latar
        if (isStaticAsset && cached) {
          networkFetch.catch(() => {});
          return cached;
        }

        // Halaman / dokumen: Network-First dengan timeout, fallback ke cache saat offline/lemah
        return networkFetch;
      })
    );
    return;
  }

  // Aset CDN pihak ketiga (font / html2canvas): cache-first ringan saat offline
  if (req.destination === 'style' || req.destination === 'script' || req.destination === 'font') {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
            }
            return res;
          })
          .catch(() => new Response('', { status: 503, statusText: 'Offline' }));
      })
    );
  }
});