/* Agenda+ — service worker
   Estratégia por tipo de arquivo:
   · a página e o manifest usam REDE PRIMEIRO (com o cache como rede de
     segurança). Assim, basta publicar um index.html novo para o app pegar a
     versão nova ao abrir — não é preciso mexer neste arquivo. A requisição é
     condicional (ETag), então quando nada mudou o servidor responde 304 e
     quase não gasta dados.
   · o resto usa CACHE PRIMEIRO, com atualização em segundo plano.
   Sem internet, tudo vem do cache: o app abre e funciona igual.
   Os dados do usuário NÃO passam por aqui: ficam no IndexedDB do navegador. */
const VERSION = "agenda-plus-v6.3.0";
const SHELL = ["./", "./index.html", "./manifest.webmanifest"];
const SEMPRE_FRESCO = ["/", "/index.html", "/manifest.webmanifest"];

const ehFresco = (url) => {
  const p = new URL(url).pathname.replace(/\/+$/, "/");
  return SEMPRE_FRESCO.some((s) => p === s || p.endsWith(s));
};

self.addEventListener("install", (e) => {
  /* cada arquivo é opcional: um que falte não derruba a instalação inteira */
  e.waitUntil(caches.open(VERSION).then((c) => Promise.all(
    SHELL.map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => null))
  )));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.tipo === "assumir") self.skipWaiting();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;

  const guardar = (res) => {
    if (res && res.status === 200) {
      const copia = res.clone();
      caches.open(VERSION).then((c) => c.put(req, copia));
    }
    return res;
  };

  /* página e manifest: tenta a rede, cai para o cache se estiver offline */
  if (req.mode === "navigate" || ehFresco(req.url)) {
    e.respondWith(fetch(req).then(guardar).catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html"))));
    return;
  }

  /* o resto: cache primeiro, atualizando por trás */
  e.respondWith(
    caches.match(req).then((hit) => {
      const rede = fetch(req).then(guardar).catch(() => hit);
      return hit || rede;
    })
  );
});
