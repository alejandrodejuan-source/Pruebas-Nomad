/* Service worker: la app y el mapa descargado funcionan sin cobertura */
const SHELL = 'nrc-shell-v5';
const TILES = 'nrc-tiles';
const ARCHIVOS = [
  './', './index.html', './core.js', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png',
  './maplibre-gl.js', './maplibre-gl.css', './pmtiles.js', './mapa-etapa.js', './estilo-mapa.js',
  './glifos-regular-0-255.pbf', './glifos-regular-256-511.pbf', './glifos-medium-0-255.pbf', './glifos-medium-256-511.pbf',
  './demo-etapa-demo.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => Promise.all(ARCHIVOS.map((u) => c.add(u).catch(() => null)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL && !k.startsWith('nrc-tiles') && k !== 'nrc-mapas').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = e.request.url;
  if (e.request.method !== 'GET') return;
  // El mapa base se lee por partes (rangos): no se guarda aquí; el mapa de cada etapa lo guarda la app aparte
  if (url.includes('.pmtiles') || e.request.headers.has('range')) return;
  if (url.includes('tile.openstreetmap.org') || url.includes('tile.opentopomap.org')) {
    // Mapa: primero lo guardado; si no está, se descarga y se guarda
    // Se busca en todos los mapas guardados (el general y los de cada etapa)
    e.respondWith(caches.match(url).then(async (hit) => {
      if (hit) return hit;
      try {
        const r = await fetch(e.request);
        if (r.ok || r.type === 'opaque') { const c = await caches.open(TILES); c.put(url, r.clone()); }
        return r;
      } catch (err) { return new Response('', { status: 504 }); }
    }));
    return;
  }
  // Archivos de la app: red primero (para recibir actualizaciones) y guardado si no hay red
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && (url.startsWith(self.location.origin) || url.includes('cdnjs.cloudflare.com'))) {
      const copia = r.clone(); caches.open(SHELL).then((c) => c.put(e.request, copia));
    }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((m) => m || caches.match('./index.html'))));
});
