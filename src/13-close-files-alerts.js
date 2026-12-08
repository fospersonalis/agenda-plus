/* Agenda+ — Fechamento de mês, anexos, alertas e multimoeda
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
/* ================= 10d. Fechamento, anexos, alertas e multimoeda ================= */
const isClosed = date => !!date && S.data.closes.some(c => c.id === monthKey(date));
async function toggleClose(month) {
  if (isClosed(month + "-01")) { await dbDel("closes", month); await loadAll(); render(); return toast("Período reaberto."); }
  const pend = S.data.finance.filter(f => monthKey(f.due) === month && f.kind !== "transf" && finStatus(f) !== "realizado").length;
  showModal('<div class="mh"><h3>🔒 Fechar ' + MES[+month.slice(5, 7) - 1] + " " + month.slice(0, 4) + '</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    "<div>Depois de fechado, os lançamentos deste mês não podem ser criados, alterados nem excluídos até você reabrir o período.</div>" +
    (pend ? '<div class="hint" style="color:var(--warn)">⚠️ Ainda há ' + pend + " lançamento(s) sem baixa neste mês.</div>" : '<div class="hint pos">✓ Todos os lançamentos do mês estão baixados.</div>') +
    '</div><div class="mf"><button class="btn ghost" data-close>Cancelar</button><button class="btn" id="okclose">Fechar período</button></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#okclose").onclick = async () => {
    await dbPut("closes", { id: month, closedAt: new Date().toISOString() });
    await loadAll(); closeModal(); render(); toast("Período fechado.");
  };
}

/* ---- anexos (comprovantes) — servem a lançamento, compromisso e tarefa ---- */
const ANEXO_MAX = 3 * 1024 * 1024, ANEXO_TOTAL = 40 * 1024 * 1024;
const filesOf = ownerId => S.data.files.filter(f => f.ownerId === ownerId || f.finId === ownerId);
const anexosBytes = () => S.data.files.reduce((a, f) => a + (+f.size || 0), 0);
function attachTo(ownerId, ownerType) {
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = "image/*,application/pdf";
  inp.onchange = async () => {
    const file = inp.files[0]; if (!file) return;
    if (file.size > ANEXO_MAX) return toast("Arquivo muito grande (máximo 3 MB).");
    if (anexosBytes() + file.size > ANEXO_TOTAL) return toast("Limite de 40 MB em anexos atingido — apague alguns em ⋯ → Anexos.");
    const rd = new FileReader();
    rd.onload = async () => {
      await act("anexar comprovante", () => dbPut("files", {
        id: uid(), ownerId: ownerId, ownerType: ownerType || "fin", finId: ownerType === "fin" || !ownerType ? ownerId : "",
        name: file.name, type: file.type, size: file.size, data: rd.result, createdAt: new Date().toISOString()
      }));
      await loadAll();
      const box = MD() && MD().querySelector("#attbox");
      if (box) { box.innerHTML = attachList(ownerId); bindAttach(ownerId, ownerType); }
      toast("Comprovante anexado.");
    };
    rd.readAsDataURL(file);
  };
  inp.click();
}
function attachList(ownerId) {
  const fs = filesOf(ownerId);
  if (!fs.length) return '<div class="hint">Nenhum comprovante anexado.</div>';
  return '<div class="attgrid">' + fs.map(f => {
    const img = String(f.type).indexOf("image") === 0;
    return '<div class="attcard">' +
      (img ? '<img src="' + f.data + '" alt="' + esc(f.name) + '" data-vwfile="' + f.id + '">'
        : '<div class="attpdf" data-vwfile="' + f.id + '">📄</div>') +
      '<div class="attinfo"><span class="attnome" title="' + esc(f.name) + '">' + esc(f.name) + "</span>" +
      '<span class="hint">' + Math.round(f.size / 1024) + " KB</span></div>" +
      '<div class="attacoes"><button type="button" class="mini-btn" data-vwfile="' + f.id + '" title="Ver" aria-label="Ver anexo">👁</button>' +
      '<button type="button" class="mini-btn" data-dlfile="' + f.id + '" title="Baixar" aria-label="Baixar anexo">⤓</button>' +
      '<button type="button" class="mini-btn" data-rmfile="' + f.id + '" title="Remover" aria-label="Remover anexo">✕</button></div></div>';
  }).join("") + "</div>";
}
function verAnexo(id) {
  const f = S.data.files.find(x => x.id === id); if (!f) return;
  const img = String(f.type).indexOf("image") === 0;
  const ov = document.createElement("div");
  ov.className = "lightbox";
  ov.innerHTML = '<div class="lbtop"><span>' + esc(f.name) + " · " + Math.round(f.size / 1024) + ' KB</span><button class="ic" aria-label="Fechar">✕</button></div>' +
    (img ? '<img src="' + f.data + '" alt="' + esc(f.name) + '">' : '<iframe src="' + f.data + '" title="' + esc(f.name) + '"></iframe>');
  document.body.appendChild(ov);
  const fecha = () => ov.remove();
  ov.querySelector("button").onclick = fecha;
  ov.onclick = (e) => { if (e.target === ov) fecha(); };
}
function bindAttach(ownerId, ownerType) {
  const m = MD(); if (!m) return;
  const add = m.querySelector("#attadd"); if (add) add.onclick = () => attachTo(ownerId, ownerType);
  m.querySelectorAll("[data-vwfile]").forEach(b => b.onclick = (e) => { e.preventDefault(); verAnexo(b.dataset.vwfile); });
  m.querySelectorAll("[data-dlfile]").forEach(b => b.onclick = () => {
    const f = S.data.files.find(x => x.id === b.dataset.dlfile);
    const a2 = document.createElement("a"); a2.href = f.data; a2.download = f.name; document.body.appendChild(a2); a2.click(); a2.remove();
  });
  m.querySelectorAll("[data-rmfile]").forEach(b => b.onclick = async () => {
    await act("remover comprovante", () => dbDel("files", b.dataset.rmfile));
    await loadAll();
    const box = m.querySelector("#attbox"); if (box) { box.innerHTML = attachList(ownerId); bindAttach(ownerId, ownerType); }
    toast("Comprovante removido (recuperável na lixeira).");
  });
}
function campoAnexos(id, tipo) {
  return '<div class="f"><label>Comprovantes</label><div id="attbox">' + attachList(id) + "</div>" +
    '<button type="button" class="btn sm ghost" id="attadd" style="align-self:flex-start;margin-top:6px">📎 Anexar arquivo</button></div>';
}
/* tela de gestão de anexos: mostra o quanto ocupam e permite limpar */
function anexosManager() {
  const fs = S.data.files.slice().sort((a, b) => (b.size || 0) - (a.size || 0));
  const dono = f => {
    const t = f.ownerType || "fin";
    const r = t === "fin" ? S.data.finance.find(x => x.id === (f.ownerId || f.finId))
      : t === "event" ? S.data.events.find(x => x.id === f.ownerId)
        : S.data.tasks.find(x => x.id === f.ownerId);
    return r ? rotulo(r) : "(item excluído)";
  };
  const pct = Math.min(100, (anexosBytes() / ANEXO_TOTAL) * 100);
  showModal('<div class="mh"><h3>📎 Anexos</h3><button class="ic" data-close aria-label="Fechar">✕</button></div><div class="mb">' +
    '<div class="stats" style="margin:0">' + stat("Arquivos", fs.length, "bra", "#") +
    stat("Espaço usado", (anexosBytes() / 1048576).toFixed(1) + " MB", pct > 80 ? "neg" : "", "◱") +
    stat("Limite", (ANEXO_TOTAL / 1048576) + " MB", "", "≡") + "</div>" +
    '<div class="bar"><i style="width:' + pct + "%;background:" + (pct > 80 ? "var(--out)" : "var(--brand)") + '"></i></div>' +
    '<div class="hint">Anexos ficam no mesmo banco local do resto. Órfãos (do item já excluído) podem ser removidos sem dó.</div>' +
    (fs.length ? fs.slice(0, 200).map(f => '<div class="row" style="border-left-color:var(--soft)"><div class="grow">' +
      '<div class="t1" style="font-size:13px">' + esc(f.name) + '</div><div class="t2"><span>' + Math.round(f.size / 1024) + " KB</span><span>· " + esc(dono(f)) + "</span></div></div>" +
      '<button class="mini-btn" data-vwfile="' + f.id + '" aria-label="Ver">👁</button><button class="mini-btn" data-rmfile2="' + f.id + '" aria-label="Excluir">✕</button></div>').join("")
      : empty("Nenhum anexo.")) +
    '</div><div class="mf"><button class="btn ghost" id="limporfaos">Limpar órfãos</button><button class="btn" data-close>Fechar</button></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelectorAll("[data-vwfile]").forEach(b => b.onclick = () => verAnexo(b.dataset.vwfile));
  MD().querySelectorAll("[data-rmfile2]").forEach(b => b.onclick = async () => {
    await act("remover anexo", () => dbDel("files", b.dataset.rmfile2));
    await loadAll(); anexosManager();
  });
  MD().querySelector("#limporfaos").onclick = async () => {
    const orf = fs.filter(f => dono(f) === "(item excluído)");
    if (!orf.length) return toast("Nenhum anexo órfão.");
    await act("limpar " + orf.length + " anexo(s) órfão(s)", async () => { for (const f of orf) await dbDel("files", f.id); });
    await loadAll(); anexosManager(); toast(orf.length + " anexo(s) removido(s).");
  };
}

/* ---- alertas de vencimento ---- */
function dueAlerts() {
  const t = TODAY(), am = addDays(t, 1);
  const atras = S.data.finance.filter(f => f.kind !== "transf" && finStatus(f) === "atrasado");
  const hoje = S.data.finance.filter(f => f.kind !== "transf" && f.due === t && finStatus(f) !== "realizado");
  const amanha = S.data.finance.filter(f => f.kind !== "transf" && f.due === am && finStatus(f) !== "realizado");
  const fat = allInvoices().filter(i => !(i.pay && i.pay.paidAt) && i.total > 0 && i.dueDate <= addDays(t, 3));
  return { atras: atras, hoje: hoje, amanha: amanha, fat: fat };
}
async function askNotifications() {
  if (!("Notification" in window)) return toast("Este navegador não suporta notificações.");
  const p = await Notification.requestPermission();
  try { localStorage.setItem("ap-notif", p); } catch (e) { }
  toast(p === "granted" ? "Notificações ativadas." : "Permissão negada pelo navegador.");
  if (p === "granted") notifyDue(true);
}
function notifyDue(force) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  let last = null; try { last = localStorage.getItem("ap-notif-day"); } catch (e) { }
  if (!force && last === TODAY()) return;
  const a = dueAlerts();
  const linhas = [];
  if (a.atras.length) linhas.push(a.atras.length + " em atraso (" + money(a.atras.reduce((x, f) => x + (+f.amount || 0), 0)) + ")");
  if (a.hoje.length) linhas.push(a.hoje.length + " vencendo hoje");
  if (a.amanha.length) linhas.push(a.amanha.length + " vencendo amanhã");
  if (a.fat.length) linhas.push(a.fat.length + " fatura(s) de cartão a vencer");
  try { localStorage.setItem("ap-notif-day", TODAY()); } catch (e) { }
  if (!linhas.length) { if (force) new Notification("Agenda+", { body: "Nada vencendo por aqui. Tudo em dia." }); return; }
  new Notification("Agenda+ — contas a acompanhar", { body: linhas.join(" · "), tag: "agenda-due" });
}
function alertBar() {
  const a = dueAlerts();
  const n = a.atras.length + a.hoje.length + a.fat.length;
  if (!n) return "";
  const partes = [];
  if (a.atras.length) partes.push('<b class="neg">' + a.atras.length + " em atraso</b> (" + money(a.atras.reduce((x, f) => x + (+f.amount || 0), 0)) + ")");
  if (a.hoje.length) partes.push("<b>" + a.hoje.length + "</b> vencendo hoje");
  if (a.fat.length) partes.push("<b>" + a.fat.length + "</b> fatura(s) de cartão em até 3 dias");
  return '<div class="alertbar">⚠️ ' + partes.join(" · ") + '<button class="btn sm ghost" data-goalerts="1">Ver</button></div>';
}

/* ---- multimoeda em viagens ---- */
const MOEDAS = [["BRL", "Real (R$)"], ["USD", "Dólar (US$)"], ["EUR", "Euro (€)"], ["GBP", "Libra (£)"],
  ["CHF", "Franco suíço"], ["ARS", "Peso argentino"], ["CLP", "Peso chileno"], ["UYU", "Peso uruguaio"],
  ["PYG", "Guarani"], ["BOB", "Boliviano"], ["MXN", "Peso mexicano"], ["CAD", "Dólar canadense"],
  ["AUD", "Dólar australiano"], ["JPY", "Iene"]];
const tripFx = id => { const t = tripById(id); return t && t.currency && t.currency !== "BRL" ? { cur: t.currency, rate: +t.rate || 1 } : null; };
