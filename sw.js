/* Agenda+ — service worker
   Estratégia: cache-first para a casca do app (funciona 100% offline), com
   atualização em segundo plano. Quando uma versão nova termina de baixar, ela
   fica esperando e o app mostra a barra "nova versão pronta" — ao tocar, o app
   manda {tipo:"assumir"} e recarrega. Se o usuário não tocar, a versão nova
   assume sozinha na próxima vez que o app for aberto de novo.
   Os dados do usuário NÃO passam por aqui: ficam no IndexedDB do navegador. */
const VERSION = "agenda-plus-v6.0.0";
/* A casca são só três arquivos: os ícones viajam dentro do manifest como
   data: URI, então dá para publicar o app subindo três arquivos soltos. */
const SHELL = ["./", "./index.html", "./manifest.webmanifest"];

self.addEventListener("install", (e) => {
  /* addAll falha inteiro se um arquivo faltar, então cada um é opcional */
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
  e.respondWith(
    caches.match(req).then((hit) => {
      const rede = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copia = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copia));
          }
          return res;
        })
        .catch(() => hit);
      return hit || rede;
    })
  );
});
