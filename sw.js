// Guarda o aplicativo inteiro no aparelho. Mude VERSAO a cada publicação.
const VERSAO = 'v8';
const CACHE = 'guia-viagem-' + VERSAO;
const ARQUIVOS = ['./', 'index.html', 'style.css', 'app.js', 'cenas.js', 'icones.js', 'pdf.js', 'pdf.worker.js',
  'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'fonts/gabarito.woff2', 'fonts/figtree.woff2',
  'fonts/LiberationSans-Regular.ttf', 'fonts/LiberationSans-Bold.ttf',
  'fonts/LiberationSans-Italic.ttf', 'fonts/LiberationSans-BoldItalic.ttf',
  'fonts/FoxitSymbol.pfb', 'fonts/FoxitDingbats.pfb'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('guia-viagem-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const salvo = await c.match(e.request, { ignoreSearch: true });
    if (salvo) return salvo;
    try { return await fetch(e.request); }
    catch (err) {
      if (e.request.mode === 'navigate') return c.match('index.html');
      throw err;
    }
  }));
});
