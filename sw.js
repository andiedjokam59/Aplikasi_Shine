// Naikkan angka versi ini bila ingin memaksa pembersihan cache lama secara instan
const CACHE_NAME = 'shine-pwa-v3';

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
      // Pakai allSettled supaya 1 file yang belum ada tidak menggagalkan seluruh SW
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

// Fetch: selalu utamakan jaringan (Network-First) agar deploy baru langsung tampil di HP
self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Abaikan request non-GET dan request API Supabase agar data selalu real-time
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.includes('supabase.co')) return;

  // Untuk file lokal / origin yang sama: Network-First, fallback ke cache saat offline
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match('./index.html'))
        )
    );
  }
});