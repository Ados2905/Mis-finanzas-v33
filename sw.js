// Mis Finanzas · service worker v3.3: la app completa funciona sin conexión.
// Al publicar una nueva versión, cambia el número de VERSION para que el celular o el iPad la descarguen.
// El service worker solo guarda los ARCHIVOS de la app; tus datos viven aparte y nunca se tocan aquí.
const VERSION = 'mis-finanzas-v7';
// Motor de lectura de imágenes (OCR, ~6 MB): caché aparte que se conserva entre versiones
// y se descarga en segundo plano, sin retrasar la instalación.
const OCR = 'mf-ocr-v1';
const APP = [
  './', './index.html', './manifest.webmanifest',
  './lib/xlsx-writer.js', './lib/pdf-writer.js', './lib/modulos-core.js', './lib/modulos.js', './lib/v33.js', './lib/importador.js',
  './lib/vendor/pdfjs/pdf.min.mjs', './lib/vendor/pdfjs/pdf.worker.min.mjs',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-192.png', './icons/icon-maskable-512.png',
  './icons/favicon.svg', './icons/favicon-32.png', './icons/icon.svg'
];
const OCR_FILES = ['./lib/vendor/ocr/tesseract.min.js', './lib/vendor/ocr/worker.min.js', './lib/vendor/ocr/spa.traineddata.gz', './lib/vendor/ocr/tesseract-core-simd-lstm.wasm.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(APP)).then(() => self.skipWaiting()));
});
async function warmOcr() {
  try { const c = await caches.open(OCR); for (const f of OCR_FILES) if (!(await c.match(f))) { const r = await fetch(f); if (r.ok) await c.put(f, r); } } catch (e) { /* sin conexión: se completa la próxima vez */ }
}
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION && k !== OCR) await caches.delete(k);
    await self.clients.claim();
  })());
  warmOcr();
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // Página: primero la red (para recibir actualizaciones); sin conexión, la copia guardada.
    e.respondWith(fetch(req, { cache: 'no-store' }).then(r => { const c = r.clone(); caches.open(VERSION).then(x => x.put('./index.html', c)); return r; })
      .catch(() => caches.match('./index.html', { ignoreSearch: true })));
    return;
  }
  // Librerías, iconos y manifiesto: primero la copia guardada.
  const store = new URL(req.url).pathname.includes('/lib/vendor/ocr/') ? OCR : VERSION;
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(store).then(x => x.put(req, c)); }
    return r;
  })));
});
