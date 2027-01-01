/* Polypus — service worker: deixa as ferramentas funcionando offline.
   Estratégia: rede primeiro (o site sempre mostra a versão mais nova quando
   há internet) e, se a rede falhar, usa a cópia guardada no cache.
   Ao mudar a lista de arquivos, aumente VERSAO para limpar o cache antigo. */
var VERSAO = 'polypus-v14';
var ESSENCIAIS = [
  './', 'index.html', 'servicos.html', 'painel.html', 'ferramentas.html',
  'verba.html', 'receitas.html', 'parcelas.html', 'cosmeticos.html', 'calendario.html', 'investimentos.html', 'fora.html', 'caminho.html',
  'manifest.webmanifest',
  'css/polypus.css', 'css/painel.css', 'css/verba.css', 'css/receitas.css', 'css/parcelas.css', 'css/cosmeticos.css', 'css/calendario.css', 'css/investimentos.css', 'css/fora.css', 'css/caminho.css', 'css/caminho-trilha.css',
  'js/polypus.js', 'js/dados.js', 'js/painel.js', 'js/verba.js', 'js/verba-icones.js', 'js/receitas.js', 'js/parcelas.js', 'js/cosmeticos.js', 'js/calendario.js', 'js/investimentos.js', 'js/fora.js', 'js/caminho.js', 'js/caminho-trilha.js', 'js/contas-fixas.js',
  'wasm/verba.js', 'wasm/verba_bg.wasm', 'wasm/receitas.js', 'wasm/receitas_bg.wasm',
  'wasm/parcelas.js', 'wasm/parcelas_bg.wasm', 'wasm/cosmeticos.js', 'wasm/cosmeticos_bg.wasm',
  'wasm/calendario.js', 'wasm/calendario_bg.wasm', 'wasm/investimentos.js', 'wasm/investimentos_bg.wasm',
  'wasm/fora.js', 'wasm/fora_bg.wasm', 'wasm/caminho.js', 'wasm/caminho_bg.wasm',
  'assets/polypus.svg', 'assets/logo-polypus.png', 'assets/app/icone-192.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSAO).then(function (c) {
    // Um arquivo que falhar não impede os outros de entrarem no cache.
    return Promise.all(ESSENCIAIS.map(function (u) { return c.add(u).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (nomes) {
    return Promise.all(nomes.filter(function (n) { return n !== VERSAO; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET') return;
  var url = new URL(r.url);
  var mesmoSite = url.origin === self.location.origin;
  var fonte = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!mesmoSite && !fonte) return;
  // Vídeos e modelos 3D são grandes: ficam fora do cache.
  if (mesmoSite && /\.(mp4|glb|gltf)$/.test(url.pathname)) return;

  e.respondWith(fetch(r).then(function (resp) {
    if (resp && (resp.ok || resp.type === 'opaque')) {
      var copia = resp.clone();
      caches.open(VERSAO).then(function (c) { c.put(r, copia); });
    }
    return resp;
  }).catch(function () {
    // ignoreSearch: verba.html?embutido=1 usa a cópia de verba.html.
    return caches.match(r).then(function (achou) {
      return achou || caches.match(r, { ignoreSearch: true });
    }).then(function (achou) {
      if (achou) return achou;
      if (r.mode === 'navigate') return caches.match('painel.html');
      return Response.error();
    });
  }));
});
