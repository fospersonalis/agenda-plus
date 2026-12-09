/* Agenda+ — Inicialização, tema, PWA e atalhos
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
function bindGlobal() {
  $("#prev").onclick = () => shift(-1);
  $("#next").onclick = () => shift(1);
  $("#today").onclick = () => { S.anchor = TODAY(); S.sel = TODAY(); render(); };
  document.querySelectorAll("#nav button, #bnav button, #viewseg button").forEach(b => b.onclick = () => setView(b.dataset.v));
  $("#new").onclick = () => openForm("event", null, { date: S.sel, due: S.sel });
  const fab = $("#fab"); if (fab) fab.onclick = () => { vibrar(); openPalette(); };
  bindSwipe($("#main"));   /* uma vez só: #main não é recriado */
  $("#menu").onclick = openMenu;
  $("#theme").onclick = () => {
    const cur = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = cur; try { localStorage.setItem("ap-theme", cur); } catch (e) { }
  };
  OV().onclick = (e) => { if (e.target === OV()) closeModal(); };
  let qt;
  $("#q").oninput = () => {
    clearTimeout(qt);
    qt = setTimeout(() => { S.q = $("#q").value.trim(); if (S.q) { S.view = "busca"; document.querySelectorAll("#nav button,#bnav button").forEach(b => b.classList.remove("on")); render(); } else setView("mes"); }, 280);
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return closeModal();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); return openPalette(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); return undoLast(); }
    const tag = (e.target.tagName || "").toLowerCase();
    if (["input", "select", "textarea"].includes(tag)) return;
    /* quando o foco está numa célula do mês, a própria grade cuida dessas teclas */
    const naGrade = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains("mcell");
    if (naGrade && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter", " ", "n", "N"].includes(e.key)) return;
    if (e.key === "/") { e.preventDefault(); $("#q").focus(); }
    if (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); openPalette(); }
    if (e.key.toLowerCase() === "n") { e.preventDefault(); openForm("event", null, { date: S.sel, due: S.sel }); }
    if (e.key.toLowerCase() === "t") { S.anchor = TODAY(); S.sel = TODAY(); render(); }
    if (e.key.toLowerCase() === "m") setView("mes");
    if (e.key.toLowerCase() === "s") setView("semana");
    if (e.key.toLowerCase() === "d") setView("dia");
    if (e.key.toLowerCase() === "f") setView("financeiro");
    if (e.key.toLowerCase() === "c") setView("config");
    if (e.key === "ArrowLeft") shift(-1);
    if (e.key === "ArrowRight") shift(1);
  });
}
function initTheme() {
  let t = null; try { t = localStorage.getItem("ap-theme"); } catch (e) { }
  document.documentElement.dataset.theme = t || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}
/* Procura uma versão nova do app publicado (GitHub Pages). */
async function procurarAtualizacao() {
  if (!("serviceWorker" in navigator)) return toast("Este navegador não atualiza o app sozinho.");
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    if (!regs.length) return toast("Aberto direto do arquivo: a atualização automática vale para o app instalado pela página publicada.");
    for (const r of regs) await r.update();
    toast("Procurando atualização… se houver, o app avisa em instantes.");
  } catch (e) { toast("Não foi possível procurar atualização agora."); }
}
/* Avisa quando o service worker já baixou a versão nova e espera para assumir. */
function avisarAtualizacao(reg) {
  const pronta = () => {
    const b = document.createElement("button");
    b.className = "updbar";
    b.innerHTML = "↻ Nova versão do Agenda+ pronta — toque para atualizar";
    b.onclick = () => {
      if (reg.waiting) reg.waiting.postMessage({ tipo: "assumir" });
      setTimeout(() => location.reload(), 300);
    };
    document.body.appendChild(b);
  };
  if (reg.waiting) pronta();
  reg.addEventListener("updatefound", () => {
    const sw = reg.installing;
    if (!sw) return;
    sw.addEventListener("statechange", () => { if (sw.state === "installed" && navigator.serviceWorker.controller) pronta(); });
  });
}
function initPWA() {
  if (location.protocol.indexOf("http") === 0) {
    const l = document.createElement("link"); l.rel = "manifest"; l.href = "manifest.webmanifest";
    document.head.appendChild(l);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").then(avisarAtualizacao).catch(() => { });
      /* a cada hora e sempre que o app volta ao primeiro plano, confere se saiu versão nova */
      setInterval(() => { navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.update())).catch(() => { }); }, 3600000);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.update())).catch(() => { });
      });
    }
    return;
  }
  const manifest = {
    name: "Agenda+ — Calendário, Tarefas e Finanças", short_name: "Agenda+", start_url: ".", display: "standalone",
    background_color: "#1b1512", theme_color: "#2f4842", lang: "pt-BR", orientation: "any",
    icons: [{ src: "data:image/svg+xml," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512'><rect width='512' height='512' rx='110' fill='#2f4842'/><text x='256' y='352' font-size='300' text-anchor='middle' fill='white' font-family='sans-serif' font-weight='bold'>A</text></svg>"), sizes: "512x512", type: "image/svg+xml", purpose: "any" }]
  };
  const l = document.createElement("link");
  l.rel = "manifest";
  l.href = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: "application/manifest+json" }));
  document.head.appendChild(l);
}
(async function main() {
  initTheme(); initPWA();
  try { await openDB(); }
  catch (e) { BACKEND = "ls"; lsLoad(); }
  /* cofre: sem a senha não dá para decifrar, então ele vem antes de carregar */
  if (vaultLigado() && temCrypto()) await telaCofre();
  await loadAll();
  hideLoad(); fxLoad();
  try { await migrateAccounts(); await migrateCats(); await runRecurrences(); } catch (e) { }
  try { await loadUndo(); await purgeTrash(30); } catch (e) { }
  bindGlobal();
  if (!vaultLigado() && pinDefinido() && temCrypto()) telaBloqueio();
  pedePersistencia();
  setView("mes");
  rotaURL();
  setTimeout(notifyDue, 1500);
  /* cotação do dia em segundo plano: se estiver velha ou faltando, tenta baixar */
  setTimeout(() => { const h = fxIdade(); if (fxFaltando().length || h === null || h > 6) fxFetch(true).then(n => { if (n) render(); }); }, 1800);
  /* se há pasta de sincronização, tenta mesclar em segundo plano */
  setTimeout(async () => { try { if (await syncCarregarHandle()) await syncAgora(true); } catch (e) { } }, 2500);
  if (BACKEND === "ls") {
    const w = document.createElement("div");
    w.className = "hint"; w.style.cssText = "padding:6px 8px;background:var(--warn-soft);color:var(--warn);border-radius:9px;margin:0 6px";
    w.innerHTML = "Modo compatibilidade: este navegador bloqueou o banco local ao abrir o arquivo direto do disco. Os dados estão sendo salvos mesmo assim (localStorage). Para o modo completo, sirva a pasta por um servidor local ou instale como app.";
    const a = document.querySelector("aside"); if (a) a.appendChild(w);
  }
  if (!S.data.finance.length && !S.data.events.length && !S.data.tasks.length) {
    setTimeout(() => toast("Bem-vindo! Use ⋯ para carregar dados de exemplo."), 700);
  }
})();
