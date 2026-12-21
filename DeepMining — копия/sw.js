const cacheName = 'deep-mining-offline-v2.2.2';
const files = [
  './', './index.html', './style.css', './assets/icons.svg',
  './js/main.mjs', './js/ui.mjs', './js/game.mjs', './js/economy.mjs',
  './js/graphics.mjs', './js/audio.mjs', './js/storage.mjs', './js/input.mjs',
  './js/field.mjs', './js/art.mjs', './js/depth-art.mjs', './js/balance-config.mjs',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('deep-mining-offline-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('./index.html')));
    return;
  }
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});
