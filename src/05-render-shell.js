/* Agenda+ — Casca de renderização, navegação e mini calendário
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
function setView(v) {
  S.view = v;
  document.querySelectorAll("#nav button, #bnav button").forEach(b => b.classList.toggle("on", b.dataset.v === v || (v === "semana" && b.dataset.v === "mes")));
  document.querySelectorAll("#viewseg button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  render();
}
function render() {
  const m = $("#main");
  m.scrollTop = 0;
  const map = {
    mes: viewMonth, semana: viewWeekGrid, dia: viewDay, tarefas: viewTasks,
    financeiro: viewFinance, viagens: viewTrips, relatorios: viewReports, fechamento: viewFechamento,
    busca: viewSearch, config: viewConfig
  };
  m.innerHTML = (map[S.view] || viewMonth)();
  $("#period").textContent = periodLabel();
  renderMini();
  bindMain();
  bindCalendarDnD();
  scheduleReminders();
}
function periodLabel() {
  const d = pd(S.anchor);
  if (S.view === "semana") { const a = startOfWeek(S.anchor), b = addDays(a, 6); return fmtBR(a).slice(0, 5) + " – " + fmtBR(b).slice(0, 5) + " · " + pd(b).getFullYear(); }
  if (S.view === "dia") return fmtLong(S.sel);
  if (S.view === "busca") return "Resultados da busca";
  if (S.view === "config") return "Configurações";
  if (S.view === "fechamento") return "Fechamento — " + MES[pd(S.anchor).getMonth()] + " " + pd(S.anchor).getFullYear();
  if (["tarefas", "viagens", "relatorios"].includes(S.view)) return { tarefas: "Todas as tarefas", viagens: "Minhas viagens", relatorios: "Relatórios" }[S.view];
  if (S.view === "financeiro") return { lanc: "Financeiro", orcamento: "Orçamento — " + MES[pd(S.anchor).getMonth()] + " " + pd(S.anchor).getFullYear(), recorrentes: "Contas recorrentes", metas: "Metas e reservas", contas: "Contas e cartões" }[S.fin.tab] || "Financeiro";
  return MES[d.getMonth()] + " de " + d.getFullYear();
}
function shift(n) {
  if (S.view === "dia") { S.sel = addDays(S.sel, n); S.anchor = S.sel; }
  else if (S.view === "semana") { S.anchor = addDays(S.anchor, 7 * n); }
  else if (S.view === "financeiro" || S.view === "relatorios") { S.anchor = addMonths(S.anchor, n); }
  else S.anchor = addMonths(S.anchor, n);
  render();
}

/* ---- mini calendário lateral ---- */
function renderMini() {
  const box = $("#mini"); if (!box) return;
  const a = pd(S.anchor), y = a.getFullYear(), mo = a.getMonth();
  const first = new Date(y, mo, 1), start = new Date(y, mo, 1 - first.getDay());
  let h = '<div class="mini-head"><span>' + MES[mo] + " " + y + '</span></div><div class="mini-grid">';
  WD.forEach(w => h += '<div class="wd">' + w[0] + "</div>");
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), s = iso(d);
    const cls = ["", d.getMonth() !== mo ? "out" : "", s === TODAY() ? "today" : "", s === S.sel ? "sel" : "",
      (evOn(s).length || tkOn(s).length || fnOn(s).length) ? "has" : ""].join(" ");
    h += '<button class="' + cls + '" data-goday="' + s + '">' + d.getDate() + "</button>";
  }
  box.innerHTML = h + "</div>";
  box.querySelectorAll("[data-goday]").forEach(b => b.onclick = () => { S.sel = b.dataset.goday; S.anchor = S.sel; setView("dia"); });
}

/* ------------------------------ 5. Visão Mês ------------------------------ */
