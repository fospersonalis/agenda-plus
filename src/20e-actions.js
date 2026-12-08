/* Agenda+ — Ações em lote, checklist, categorias, metas e exclusão
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
function pickApply(campo) {
  const its = S.data.finance.filter(f => S.pick.includes(f.id));
  if (!its.length) return toast("Selecione ao menos um lançamento.");
  const isCat = campo === "cat";
  showModal('<div class="mh"><h3>' + (isCat ? "🏷️ Categorizar" : "✈️ Vincular viagem") + " — " + its.length + ' item(ns)</h3><button class="ic" data-close>✕</button></div>' +
    '<form id="frmp"><div class="mb">' +
    (isCat ? fld("Nova categoria", '<select name="v">' + catOptions("", "despesa") + "</select>") : fld("Viagem", tripOptions("").replace('name="tripId"', 'name="v"'))) +
    '<div class="hint">Vale para os ' + its.length + " lançamento(s) marcados. Ctrl+Z desfaz tudo de uma vez.</div></div>" +
    '<div class="mf"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="submit" class="btn">Aplicar</button></div></form>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#frmp").onsubmit = async (e) => {
    e.preventDefault();
    const v = String(new FormData(e.target).get("v") || "");
    let n = 0;
    await act((isCat ? "categorizar " : "vincular ") + its.length + " lançamento(s)", async () => {
      for (const f of its) {
        if (isClosed(f.due)) continue;
        await dbPut("finance", Object.assign({}, f, isCat ? { cat: v } : { tripId: v }));
        n++;
      }
    });
    S.pick = []; await loadAll(); closeModal(); render(); toast(n + " atualizado(s).");
  };
}
const CHECKLIST_VIAGEM = [
  ["Conferir documentos e validade", -14, 3],
  ["Contratar seguro viagem", -10, 2],
  ["Fazer câmbio / cartão internacional", -7, 2],
  ["Confirmar reserva do hotel", -5, 2],
  ["Fazer check-in do voo", -1, 3],
  ["Arrumar as malas", -1, 2],
  ["Conferir gastos e lançar despesas da viagem", 1, 2]
];
async function gerarChecklist(tripId) {
  const t = tripById(tripId); if (!t) return;
  let n = 0;
  await act("checklist da viagem", async () => {
    for (const [titulo, offset, prio] of CHECKLIST_VIAGEM) {
      const data = offset < 0 ? addDays(t.start, offset) : addDays(t.end, offset);
      if (S.data.tasks.some(k => k.tripId === tripId && k.title === titulo)) continue;
      await dbPut("tasks", { id: uid(), title: titulo, date: data, prio: prio, cat: "Viagem", tripId: tripId, done: false, notes: "", finId: "", createdAt: new Date().toISOString() });
      n++;
    }
  });
  await loadAll(); closeModal(); render();
  toast(n ? n + " tarefa(s) criada(s) para " + t.name + "." : "O checklist desta viagem já existe.");
}
function catManager() {
  const bloco = (kind, titulo) => {
    const roots = catRoots(kind);
    return '<div class="glabel"><span>' + titulo + "</span><button class='btn sm ghost' data-newcat='" + kind + "'>+ Categoria</button></div>" +
      (roots.length ? roots.map(r => {
        const ch = catChildren(r), c = catByName(r);
        return '<div class="row" style="border-left-color:' + NAT_COLOR[catNature(r)] + '"><div class="grow" data-open="cats:' + c.id + '">' +
          '<div class="t1">' + esc(r) + ' <span class="natchip" style="color:' + NAT_COLOR[catNature(r)] + '">' + NAT_LABEL(catNature(r)) + "</span></div>" +
          (ch.length ? '<div class="t2">' + ch.map(x => "<span>↳ " + esc(x) + "</span>").join("") + "</div>" : "") + "</div></div>";
      }).join("") : empty("Nenhuma categoria."));
  };
  showModal('<div class="mh"><h3>🏷️ Categorias</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    '<div class="hint">Clique numa categoria para editar nome, pai e natureza. Renomear atualiza todos os lançamentos, recorrências e orçamentos.</div>' +
    bloco("despesa", "Saídas") + bloco("receita", "Entradas") +
    '</div><div class="mf"><span></span><button class="btn" data-close>Fechar</button></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelectorAll("[data-open]").forEach(el => el.onclick = () => { const [st, i] = el.dataset.open.split(":"); openForm(STORE2TYPE[st], i); });
  MD().querySelectorAll("[data-newcat]").forEach(el => el.onclick = () => openForm("cat", null, { kind: el.dataset.newcat }));
}
async function addGoalContribution(gid) {
  const g = S.data.goals.find(x => x.id === gid); if (!g) return;
  showModal('<div class="mh"><h3>🐷 Aporte — ' + esc(g.name) + '</h3><button class="ic" data-close>✕</button></div>' +
    '<form id="frmg"><div class="mb">' + fld("Valor do aporte (R$)", '<input type="number" name="v" step="0.01" min="0" required autofocus>') +
    '<div class="hint">Reservado hoje: ' + money(g.saved) + " de " + money(g.target) + "</div>" +
    '<label class="switch"><input type="checkbox" name="mov" checked> Registrar também a transferência real entre contas</label>' +
    '<div class="g2" id="movbox">' + fld("De", accountOptions("", "de")) + fld("Para", accountOptions("", "para")) + "</div></div>" +
    '<div class="mf"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="submit" class="btn">Registrar</button></div></form>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  const mv = MD().querySelector('[name="mov"]');
  mv.onchange = () => { MD().querySelector("#movbox").style.display = mv.checked ? "" : "none"; };
  const pp = MD().querySelector('[name="para"]'), destino = cashAccounts().find(a => a.type === "poupanca" || a.type === "investimento");
  if (pp && destino) pp.value = destino.id;
  MD().querySelector("#frmg").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), v = +fd.get("v") || 0;
    if (v <= 0) return toast("Informe o valor.");
    await dbPut("goals", Object.assign({}, g, { saved: Math.round(((+g.saved || 0) + v) * 100) / 100 }));
    if (fd.get("mov") && fd.get("de") !== fd.get("para")) {
      await dbPut("finance", {
        id: uid(), kind: "transf", desc: "Aporte — " + g.name, amount: v, due: TODAY(), cat: "",
        accountId: String(fd.get("de")), account: accName(String(fd.get("de"))), toAccountId: String(fd.get("para")),
        tripId: "", paidAt: TODAY(), paidAmount: v, interest: 0, discount: 0, myShare: 100, sharedWith: "",
        seq: 1, total: 1, groupId: "", goalId: g.id, notes: "", createdAt: new Date().toISOString()
      });
    }
    await loadAll(); closeModal(); render(); toast("Aporte registrado.");
  };
}
function confirmDelete(type, id) {
  const store = TYPES[type][2];
  const rec = S.data[store].find(x => x.id === id);
  if (!rec) return;
  const gid = rec.groupId || rec.seriesId;
  const siblings = gid ? S.data[store].filter(x => (x.groupId || x.seriesId) === gid) : [];
  let extra = "";
  if (siblings.length > 1) extra = '<button type="button" class="btn danger" data-delall>Excluir toda a série (' + siblings.length + ")</button>";
  let linked = "";
  if (type === "trip") {
    const n = S.data.finance.filter(f => f.tripId === id).length + S.data.events.filter(e => e.tripId === id).length + S.data.tasks.filter(t => t.tripId === id).length;
    if (n) linked = '<div class="hint">' + n + " item(ns) vinculado(s) a esta viagem serão desvinculados (não serão apagados).</div>";
  }
  if (type === "rec") {
    const fut = S.data.finance.filter(f => f.recurId === id && !f.paidAt && f.due >= TODAY()).length;
    if (fut) linked = '<div class="hint">' + fut + " lançamento(s) futuro(s) ainda não pagos também serão apagados. O histórico já pago é mantido.</div>";
  }
  if (type === "cat") {
    const n = S.data.finance.filter(f => f.cat === rec.name).length, fl = catChildren(rec.name).length;
    if (fl) return toast("Mova ou exclua as " + fl + " subcategoria(s) antes.");
    if (n) linked = '<div class="hint">' + n + ' lançamento(s) ficarão com a categoria "Outros".</div>';
  }
  if (type === "acc") {
    const n = S.data.finance.filter(f => f.accountId === id).length;
    const outra = cashAccounts().filter(a => a.id !== id)[0];
    if (n && !outra) return toast("Crie outra conta antes de excluir esta — há " + n + " lançamento(s) vinculado(s).");
    if (n) linked = '<div class="hint">' + n + " lançamento(s) serão transferidos para <b>" + esc(outra.name) + "</b>.</div>";
  }
  showModal('<div class="mh"><h3>Excluir?</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    "<div>Tem certeza que deseja excluir <b>" + esc(rec.title || rec.desc || rec.name) + "</b>?</div>" + linked +
    '</div><div class="mf"><button class="btn ghost" data-close>Cancelar</button><div style="display:flex;gap:8px">' + extra +
    '<button class="btn danger" data-delone>Excluir</button></div></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("[data-delone]").onclick = () => act("excluir " + TYPES[type][1].toLowerCase(), () => doDelete(store, [id], type));
  const da = MD().querySelector("[data-delall]");
  if (da) da.onclick = () => act("excluir série", () => doDelete(store, siblings.map(x => x.id), type));
}
async function doDelete(store, ids, type) {
  if (store === "finance" && ids.some(i => { const f = S.data.finance.find(x => x.id === i); return f && isClosed(f.due); })) { closeModal(); return toast("Mês fechado — reabra o período para excluir."); }
  if (type === "rec") {
    /* apaga só as parcelas futuras ainda em aberto; o histórico pago é mantido */
    for (const f of S.data.finance) if (ids.includes(f.recurId) && !f.paidAt && f.due >= TODAY()) await dbDel("finance", f.id);
    for (const f of S.data.finance) if (ids.includes(f.recurId) && f.paidAt) await dbPut("finance", Object.assign({}, f, { recurId: "", occKey: "" }));
  }
  if (type === "cat") {
    const nomes = ids.map(i => (S.data.cats.find(c => c.id === i) || {}).name).filter(Boolean);
    for (const f of S.data.finance) if (nomes.includes(f.cat)) await dbPut("finance", Object.assign({}, f, { cat: "Outros" }));
    for (const r of S.data.recur) if (nomes.includes(r.cat)) await dbPut("recur", Object.assign({}, r, { cat: "Outros" }));
    for (const b of S.data.budgets) if (nomes.includes(b.id.split("|")[0])) await dbDel("budgets", b.id);
  }
  if (type === "goal") {
    for (const f of S.data.finance) if (ids.includes(f.goalId)) await dbPut("finance", Object.assign({}, f, { goalId: "" }));
  }
  if (type === "acc") {
    const outra = cashAccounts().filter(a => !ids.includes(a.id))[0];
    for (const f of S.data.finance) if (ids.includes(f.accountId) && outra) await dbPut("finance", Object.assign({}, f, { accountId: outra.id, account: outra.name }));
    for (const c of S.data.accounts) if (ids.includes(c.payAccountId)) await dbPut("accounts", Object.assign({}, c, { payAccountId: outra ? outra.id : "" }));
    for (const inv of S.data.invoices) if (ids.includes(inv.cardId)) await dbDel("invoices", inv.id);
  }
  for (const i of ids) await dbDel(store, i);
  if (type === "trip") {
    for (const st of ["events", "tasks", "finance"]) {
      for (const r of S.data[st]) if (ids.includes(r.tripId)) await dbPut(st, Object.assign({}, r, { tripId: "" }));
    }
  }
  await loadAll(); closeModal(); render(); toast(ids.length > 1 ? ids.length + " itens excluídos." : "Excluído.");
}

/* ------------------------------ 14. Interações ------------------------------ */
