// Bookafé Mesa instalado no celular: abre sem internet.
// Com internet busca sempre a versão nova (rede primeiro) e guarda uma cópia; sem internet usa a cópia guardada.
// Mudou a tela? Subir o número do CACHE.
const CACHE = 'bookafe-mesa-v10';
const BASE = ['./', './index.html', './cardapio-dados.js', './pedido-na-mesa.js', './pix-dados.js', './pix-qrcode.js', './nuvem-dados.js', './manifest.webmanifest',
  './icones/mesa-192.png', './icones/mesa-512.png', './icones/mesa-512-maskable.png', './icones/mesa-apple-180.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(url.href, { cache: 'no-cache' })
      .then(r => { if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); } return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true })
        .then(m => m || (e.request.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
