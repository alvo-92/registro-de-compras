/**
 * Service Worker do PWA Cartão → Sheets.
 * Garante carregamento instantâneo e funcionamento offline no Android.
 */

const CACHE_NAME = 'cartao-sheets-pwa-v1';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles/main.css',
  './src/main.js',
  './src/state/store.js',
  './src/services/sheetsApi.js',
  './src/utils/currency.js',
  './src/utils/date.js',
  './src/utils/sheetsUrl.js',
  './src/utils/icons.js',
  './src/utils/appsScriptCode.js',
  './src/components/toast.js',
  './src/components/header.js',
  './src/components/bottomNav.js',
  './src/components/splitEditor.js',
  './src/components/purchaseForm.js',
  './src/components/historyView.js',
  './src/components/settingsView.js',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Nunca intercepta requisições POST (ex: envio para Google Apps Script)
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Apenas cacheia arquivos da mesma origem do app
  if (url.origin !== self.location.origin) return;

  // Estratégia Stale-While-Revalidate / Network-First com fallback offline
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match('./index.html')))
  );
});
