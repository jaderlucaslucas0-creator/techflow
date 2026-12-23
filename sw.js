// Guarda o app no aparelho para abrir sem internet.
// Abre pela cópia local e busca a versão nova em segundo plano (vale na próxima abertura).
const CACHE = 'techflow-1.17';
const FILES = ['./', 'style.css', 'dark.css', 'mobile.css', 'anydesk.js', 'prazos.js', 'filtros.js', 'clientes.js', 'ajustes.js', 'chefe.js', 'resumo.js', 'fotos.js', 'cobranca.js', 'mensagens.js', 'relatorio.js', 'recibo.js', 'ponto.js', 'app.js', 'cloud.js', 'theme.js', 'pin.js', 'pwa.js', 'atualizar.js', 'copias.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1'; // mesma versão de cloud.js
FILES.push(...['app', 'firestore'].map(n => `${SDK}/firebase-${n}.js`));
const FONTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('techflow-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.endsWith('/versao.json')) return; // a versão vem sempre da internet
  if (url.origin !== location.origin && !FONTS.includes(url.origin) && !url.href.startsWith(SDK)) return;
  const key = e.request.mode === 'navigate' ? new URL('./', self.registration.scope).href : e.request;
  const fresh = fetch(key).then(async r => {
    if (r.ok || r.type === 'opaque') await (await caches.open(CACHE)).put(key, r.clone());
    return r;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(caches.match(key).then(hit => hit || fresh));
});
