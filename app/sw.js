// Network first, so a new deployment is picked up immediately; the cache is only used offline.
const CACHE = 'ncr-studio-v1';
const FILES = ['./', 'index.html', 'css/styles.css', 'js/theme.js', 'js/template.js', 'js/excel.js', 'js/store.js', 'js/annotate.js', 'js/pdf.js', 'js/app.js',
  'vendor/exceljs.min.js', 'assets/icon.svg', 'assets/icon-180.png', 'assets/icon-512.png', 'assets/logo.png', 'manifest.webmanifest'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
    }
    return res;
  }).catch(() => caches.match(e.request)));
});
