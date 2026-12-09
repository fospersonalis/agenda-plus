/* Agenda+ — Ligação de eventos das telas
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
const vibrar = ms => { try { if (navigator.vibrate) navigator.vibrate(ms || 12); } catch (e) { } };
/* Setas navegam a grade do mês; Enter/Espaço abrem o dia. */
function bindTecladoGrade(m) {
  const cels = Array.from(m.querySelectorAll(".mcell[data-day]"));
  if (!cels.length) return;
  cels.forEach((cel, i) => {
    cel.onkeydown = (e) => {
      const passo = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
      if (passo) {
        e.preventDefault();
        const alvo = cels[i + passo];
        if (alvo) alvo.focus();
        else { S.anchor = addMonths(S.anchor, passo > 0 ? 1 : -1); render(); setTimeout(() => { const c = $("#main").querySelector(".mcell[data-day]"); if (c) c.focus(); }, 40); }
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault(); S.sel = cel.dataset.day; S.anchor = cel.dataset.day; setView("dia");
      } else if (e.key.toLowerCase() === "n") {
        e.preventDefault(); S.sel = cel.dataset.day; openForm("event", null, { date: cel.dataset.day });
      }
    };
  });
}
/* Deslizar para os lados troca de período no celular. */
function bindSwipe(m) {
  let x0 = null, y0 = null, t0 = 0;
  m.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now();
  }, { passive: true });
  m.addEventListener("touchend", (e) => {
    if (x0 == null) return;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    x0 = null;
    if (Date.now() - t0 > 600) return;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
    if (["mes", "semana", "dia"].indexOf(S.view) < 0) return;
    vibrar(10);
    shift(dx < 0 ? 1 : -1);
  }, { passive: true });
}
function bindMain() {
  const m = $("#main");
  bindTecladoGrade(m);
  bindInvest(m);
  bindRevisar(m);
  m.querySelectorAll("[data-open]").forEach(el => el.onclick = (e) => {
    e.stopPropagation();
    const [store, id] = el.dataset.open.split(":");
    openForm(STORE2TYPE[store], id);
  });
  m.querySelectorAll("[data-day]").forEach(el => el.onclick = () => { S.sel = el.dataset.day; S.anchor = el.dataset.day; setView("dia"); });
  m.querySelectorAll("[data-goday]").forEach(el => el.onclick = (e) => { e.stopPropagation(); S.sel = el.dataset.goday; S.anchor = el.dataset.goday; setView("dia"); });
  m.querySelectorAll("[data-newtype]").forEach(el => el.onclick = (e) => {
    e.stopPropagation();
    openForm(el.dataset.newtype, null, { date: S.sel, due: S.sel });
  });
  m.querySelectorAll("[data-newfintrip]").forEach(el => el.onclick = (e) => {
    e.stopPropagation();
    const t = tripById(el.dataset.newfintrip);
    openForm("fin", null, { due: t.start, tripId: t.id, cat: "Viagem", kind: "despesa" });
  });
  m.querySelectorAll("[data-tripchk2]").forEach(el => el.onclick = (e) => { e.stopPropagation(); gerarChecklist(el.dataset.tripchk2); });
  m.querySelectorAll("[data-tripfin]").forEach(el => el.onclick = (e) => {
    e.stopPropagation();
    S.fin = { tab: "lanc", period: "tudo", kind: "todos", status: "todos", cat: "", trip: el.dataset.tripfin, acc: "", text: "", proj: 90 };
    setView("financeiro");
  });
  m.querySelectorAll("[data-toggle]").forEach(el => el.onclick = async (e) => {
    e.stopPropagation();
    const t = S.data.tasks.find(x => x.id === el.dataset.toggle);
    await act(t.done ? "reabrir tarefa" : "concluir tarefa", async () => {
      await dbPut("tasks", Object.assign({}, t, { done: !t.done, doneAt: !t.done ? TODAY() : "" }));
      const lig = t.finId ? S.data.finance.find(f => f.id === t.finId) : null;
      if (lig && !t.done && !lig.paidAt && !isClosed(lig.due)) await dbPut("finance", Object.assign({}, lig, { paidAt: TODAY(), paidAmount: lig.amount }));
    });
    await loadAll(); render();
    if (t.finId && !t.done) toast("Tarefa concluída e lançamento baixado.");
  });
  m.querySelectorAll("[data-pay]").forEach(el => el.onclick = async (e) => {
    e.stopPropagation();
    const f = S.data.finance.find(x => x.id === el.dataset.pay);
    if (isClosed(f.due)) return toast("Mês fechado — reabra o período para alterar.");
    await act(f.paidAt ? "desfazer baixa" : "dar baixa", async () => {
      await dbPut("finance", Object.assign({}, f, f.paidAt ? { paidAt: "", paidAmount: "", interest: 0, discount: 0 } : { paidAt: TODAY(), paidAmount: f.amount }));
      if (!f.paidAt) for (const tk of S.data.tasks) if (tk.finId === f.id && !tk.done) await dbPut("tasks", Object.assign({}, tk, { done: true, doneAt: TODAY() }));
    });
    await loadAll(); render();
    toast(f.paidAt ? "Baixa desfeita." : (f.kind === "receita" ? "Marcado como recebido." : "Marcado como pago."));
  });
  m.querySelectorAll("[data-payinv]").forEach(el => el.onclick = (e) => { e.stopPropagation(); payInvoice(el.dataset.payinv); });
  m.querySelectorAll("[data-invoice]").forEach(el => el.onclick = (e) => { e.stopPropagation(); showInvoice(el.dataset.invoice); });
  m.querySelectorAll("[data-newcard]").forEach(el => el.onclick = (e) => { e.stopPropagation(); openForm("acc", null, { type: "cartao" }); });
  m.querySelectorAll("[data-budget]").forEach(el => el.onchange = async () => {
    const mes = monthKey(S.anchor), cat = el.dataset.budget, v = Math.round((+el.value || 0) * 100) / 100;
    await act("orçamento de " + cat, async () => {
      if (v > 0) await dbPut("budgets", { id: budKey(cat, mes), cat: cat, month: mes, amount: v });
      else if (budgetIsOverride(cat, mes)) await dbDel("budgets", budKey(cat, mes));
    });
    await loadAll(); render();
  });
  const bc = m.querySelector("#budcopy");
  if (bc) bc.onclick = async () => {
    const mes = monthKey(S.anchor), ant = addMonths(mes + "-01", -1).slice(0, 7);
    let n = 0;
    for (const c of catsOf("despesa")) { const v = budgetFor(c.name, ant); if (v > 0) { await dbPut("budgets", { id: budKey(c.name, mes), cat: c.name, month: mes, amount: v }); n++; } }
    await loadAll(); render(); toast(n + " categoria(s) copiada(s) de " + MES[+ant.slice(5, 7) - 1] + ".");
  };
  const bm = m.querySelector("#budmedia");
  if (bm) bm.onclick = async () => {
    const mes = monthKey(S.anchor);
    let n = 0;
    for (const c of catsOf("despesa")) {
      const md = Math.round(mediaCat(c.name, 3) * 100) / 100;
      if (md > 0) { await dbPut("budgets", { id: budKey(c.name, mes), cat: c.name, month: mes, amount: md }); n++; }
    }
    await loadAll(); render(); toast(n + " categoria(s) preenchida(s) pela média de 3 meses.");
  };
  const bl = m.querySelector("#budclear");
  if (bl) bl.onclick = async () => {
    const mes = monthKey(S.anchor);
    for (const b of S.data.budgets.filter(b => b.month === mes)) await dbDel("budgets", b.id);
    await loadAll(); render(); toast("Orçamento do mês limpo.");
  };
  const pb = m.querySelector("#pickbtn");
  if (pb) pb.onclick = () => { S.pickMode = !S.pickMode; if (!S.pickMode) S.pick = []; render(); };
  m.querySelectorAll("[data-pick]").forEach(el => el.onchange = () => {
    const id = el.dataset.pick;
    S.pick = el.checked ? S.pick.concat([id]) : S.pick.filter(x => x !== id);
    const bar = m.querySelector(".pickbar"); if (bar) bar.outerHTML = pickBar();
    bindMain();
  });
  const pa = m.querySelector("#pkall");
  if (pa) pa.onclick = () => { S.pick = finFiltered().map(f => f.id); render(); };
  const pd = m.querySelector("#pkdel");
  if (pd) pd.onclick = async () => {
    const ids = S.pick.filter(i => { const f = S.data.finance.find(x => x.id === i); return f && !isClosed(f.due); });
    if (!ids.length) return toast("Nada a excluir (ou mês fechado).");
    await act("excluir " + ids.length + " lançamento(s)", async () => { for (const i of ids) await dbDel("finance", i); });
    S.pick = []; await loadAll(); render(); toast(ids.length + " excluído(s). Ctrl+Z desfaz.");
  };
  const pp = m.querySelector("#pkpay");
  if (pp) pp.onclick = async () => {
    const its = S.data.finance.filter(f => S.pick.includes(f.id) && !f.paidAt && !isClosed(f.due) && !isCard(accById(f.accountId)));
    if (!its.length) return toast("Nada a baixar (cartão baixa pela fatura).");
    await act("baixar " + its.length + " lançamento(s)", async () => { for (const f of its) await dbPut("finance", Object.assign({}, f, { paidAt: TODAY(), paidAmount: f.amount })); });
    S.pick = []; await loadAll(); render(); toast(its.length + " baixado(s).");
  };
  const pc = m.querySelector("#pkcat");
  if (pc) pc.onclick = () => pickApply("cat");
  const pt = m.querySelector("#pktrip");
  if (pt) pt.onclick = () => pickApply("trip");
  const bn = m.querySelector("#bkpnow"); if (bn) bn.onclick = exportarBackup;
  const stg = m.querySelector("#simtoggle");
  if (stg) stg.onclick = () => { S.sim.on = !S.sim.on; render(); };
  const sad = m.querySelector("#simadd");
  if (sad) sad.onclick = () => {
    const v = +m.querySelector("#simval").value || 0;
    if (!v) return toast("Informe o valor.");
    S.sim.itens.push({
      id: uid(), desc: m.querySelector("#simdesc").value.trim() || "Cenário",
      amount: v, kind: m.querySelector("#simkind").value,
      due: m.querySelector("#simdue").value || addDays(TODAY(), 30),
      meses: Math.max(1, +m.querySelector("#simmeses").value || 1)
    });
    render();
  };
  m.querySelectorAll("[data-simdel]").forEach(el => el.onclick = () => { S.sim.itens = S.sim.itens.filter(x => x.id !== el.dataset.simdel); render(); });
  const fp = m.querySelector("#fechaPrint"); if (fp) fp.onclick = () => window.print();
  const fpv = m.querySelector("#fechaPrev"); if (fpv) fpv.onclick = () => { S.anchor = addMonths(S.anchor, -1); render(); };
  const fnx = m.querySelector("#fechaNext"); if (fnx) fnx.onclick = () => { S.anchor = addMonths(S.anchor, 1); render(); };
  const flk = m.querySelector("#fechaLock"); if (flk) flk.onclick = () => toggleClose(monthKey(S.anchor));
  const ml = m.querySelector("#maislanc");
  if (ml) ml.onclick = () => { S.limites.lanc = (S.limites.lanc || 150) + 150; render(); };
  const cm = m.querySelector("#catman"); if (cm) cm.onclick = catManager;
  const lk = m.querySelector("#lockmes"); if (lk) lk.onclick = () => toggleClose(monthKey(S.anchor));
  const i2 = m.querySelector("#imp2"); if (i2) i2.onclick = importStatement;
  m.querySelectorAll("[data-goalerts]").forEach(el => el.onclick = () => {
    S.view = "financeiro"; S.fin = Object.assign({}, S.fin, { tab: "lanc", period: "tudo", status: "atrasado", kind: "todos", cat: "", trip: "", acc: "", text: "" });
    render();
  });
  const rr = m.querySelector("#recrun");
  if (rr) rr.onclick = async () => { const n = await runRecurrences(); render(); toast(n ? n + " lançamento(s) gerado(s)." : "Nada novo para gerar."); };
  m.querySelectorAll("[data-rectoggle]").forEach(el => el.onclick = async (e) => {
    e.stopPropagation();
    const r = S.data.recur.find(x => x.id === el.dataset.rectoggle);
    await dbPut("recur", Object.assign({}, r, { active: r.active === false }));
    await loadAll(); if (r.active === false) await runRecurrences();
    render();
  });
  m.querySelectorAll("[data-addgoal]").forEach(el => el.onclick = (e) => { e.stopPropagation(); addGoalContribution(el.dataset.addgoal); });
  m.querySelectorAll("[data-goalrec]").forEach(el => el.onclick = (e) => {
    e.stopPropagation();
    const g = S.data.goals.find(x => x.id === el.dataset.goalrec); if (!g) return;
    const mm = goalMonths(g), val = mm ? Math.round(((+g.target - +g.saved) / mm) * 100) / 100 : 0;
    openForm("rec", null, { kind: "despesa", desc: "Reserva — " + g.name, amount: Math.max(0, val), cat: "Reserva de emergência", endMonth: g.dueDate ? monthKey(g.dueDate) : "" });
  });
  m.querySelectorAll("[data-ftab]").forEach(el => el.onclick = () => { S.fin.tab = el.dataset.ftab; render(); });
  m.querySelectorAll("[data-tf]").forEach(el => el.onclick = () => { S.tasksF.show = el.dataset.tf; render(); });
  const bind = (id, key, obj, num) => { const e = m.querySelector("#" + id); if (e) e.onchange = () => { obj[key] = num ? +e.value : e.value; render(); }; };
  bind("finperiod", "period", S.fin); bind("finkind", "kind", S.fin); bind("finstatus", "status", S.fin);
  bind("fincat", "cat", S.fin); bind("fintrip", "trip", S.fin); bind("finacc", "acc", S.fin);
  bind("finproj", "proj", S.fin, true); bind("repmonths", "months", S.rep, true);
  const ft = m.querySelector("#fintext");
  if (ft) { let tm; ft.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { S.fin.text = ft.value; const p = ft.selectionStart; render(); const n = $("#fintext"); if (n) { n.focus(); n.setSelectionRange(p, p); } }, 320); }; }
  const csv = m.querySelector("#csv"); if (csv) csv.onclick = exportCSV;

  /* ---- contas, cartões, olhinho e configurações ---- */
  m.querySelectorAll("[data-eye]").forEach(el => el.onclick = (e) => {
    e.stopPropagation(); hideToggle(el.dataset.eye); render();
  });
  m.querySelectorAll("[data-transf]").forEach(el => el.onclick = (e) => { e.stopPropagation(); openTransfer(el.dataset.transf); });
  m.querySelectorAll("[data-accdet]").forEach(el => el.onclick = (e) => { e.stopPropagation(); showAccount(el.dataset.accdet); });
  m.querySelectorAll("[data-carddet]").forEach(el => el.onclick = (e) => { e.stopPropagation(); showCard(el.dataset.carddet); });
  m.querySelectorAll("[data-accnew]").forEach(el => el.onclick = (e) => {
    e.stopPropagation();
    openForm("fin", null, { accountId: el.dataset.accnew, due: TODAY(), kind: "despesa" });
  });
  m.querySelectorAll("[data-cfg]").forEach(el => el.onclick = () => { S.cfg = el.dataset.cfg; render(); });
  m.querySelectorAll("[data-preset]").forEach(el => el.onclick = () => {
    const p = ACC_PRESETS[+el.dataset.preset];
    if (p) openForm("acc", null, { name: p[0], type: p[1], icon: p[2], color: p[3], currency: p[4] });
  });
  m.querySelectorAll("[data-cpreset]").forEach(el => el.onclick = () => {
    const p = CARD_PRESETS[+el.dataset.cpreset];
    if (p) openForm("acc", null, { name: p[0], type: "cartao", icon: p[1], color: p[2], currency: "BRL" });
  });
  m.querySelectorAll("[data-newcat]").forEach(el => el.onclick = (e) => {
    e.stopPropagation();
    const [kind, pai] = el.dataset.newcat.split("|");
    openForm("cat", null, { kind: kind, parent: pai || "" });
  });
  const ha = m.querySelector("#hideall");
  if (ha) ha.onclick = () => { S.hide = S.hide || {}; if (S.hide.all) delete S.hide.all; else S.hide.all = 1; hideSave(); render(); };
  const gc = m.querySelector("#gotoconfig"); if (gc) gc.onclick = () => setView("config");
  const tn = m.querySelector("#transfnew"); if (tn) tn.onclick = () => openTransfer();
  const fn2 = m.querySelector("#fxnow"); if (fn2) fn2.onclick = async () => { await fxFetch(false); render(); };
  const liga = (id, fn) => { const e = m.querySelector("#" + id); if (e) e.onclick = fn; };
  liga("cfgtheme", () => {
    const cur = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = cur;
    try { localStorage.setItem("ap-theme", cur); } catch (e) { }
  });
  liga("cfgpin", configPin); liga("cfgvenc", exportVencimentosICS); liga("cfgcofre", configCofre); liga("cfgsync", configSync);
  liga("cfgexp", exportarBackup); liga("cfgimp", importarBackup);
  liga("cfgtrash", trashManager); liga("cfgaudit", auditView);
  liga("cfgmenu", openMenu); liga("cfgnotif", askNotifications);
  liga("cfgupd", procurarAtualizacao);
}

/* ------------------------------ 15. Backup / dados ------------------------------ */
