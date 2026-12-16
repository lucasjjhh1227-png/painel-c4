// Guarda o painel no iPad para abrir mesmo sem internet
// Estratégia: tenta a rede primeiro (com limite curto) para nunca misturar versão velha com nova;
// sem internet, entrega tudo que está salvo no iPad.
var VERSAO = 'painel-carro-v9';
var ARQUIVOS = [
  './',
  'index.html',
  'style.css?v=9',
  'app.js?v=9',
  'manifest.webmanifest?v=9',
  'icon-180.png?v=9',
  'icon-512.png',
  'img/ajustes.png',
  'img/maps.svg?v=9',
  'img/waze.svg?v=9',
  'img/radar.png',
  'img/musica.svg?v=9',
  'img/video.svg?v=9',
  'img/casa.png',
  'img/carro.png?v=9'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSAO).then(function (c) { return c.addAll(ARQUIVOS); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (nomes) {
    return Promise.all(nomes.filter(function (n) { return n !== VERSAO; })
      .map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  if (e.request.url.indexOf(self.location.origin) !== 0) return;

  e.respondWith(
    caches.open(VERSAO).then(function (cache) {
      var daRede = fetch(e.request, { cache: 'no-store' }).then(function (resp) {
        if (resp && resp.ok) {
          cache.put(e.request, resp.clone());
        }
        return resp;
      });
      daRede.catch(function () {});

      var limite = new Promise(function (_, reject) {
        setTimeout(function () { reject(new Error('timeout')); }, 2500);
      });

      return Promise.race([daRede, limite]).catch(function () {
        return cache.match(e.request, { ignoreSearch: true }).then(function (guardado) {
          if (guardado) return guardado;
          if (e.request.mode === 'navigate') {
            return cache.match('index.html', { ignoreSearch: true });
          }
          return daRede;
        });
      });
    })
  );
});
