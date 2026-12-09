/* Agenda+ — Menu de dados, export/import e dados de exemplo
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
function download(name, content, mime) {
  const b = new Blob([content], { type: mime || "application/json;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function exportCSV() {
  const rows = [["Vencimento", "Tipo", "Descricao", "Valor", "Categoria", "Conta", "Situacao", "Baixa", "Viagem", "Parcela", "Observacoes"]];
  finFiltered().forEach(f => rows.push([f.due, f.kind, f.desc, String(f.amount).replace(".", ","), f.cat || "", f.account || "",
    finStatus(f), f.paidAt || "", (tripById(f.tripId) || {}).name || "", f.total > 1 ? f.seq + "/" + f.total : "", (f.notes || "").replace(/[\r\n]+/g, " ")]));
  const csv = "﻿" + rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(";")).join("\r\n");
  download("financeiro-" + TODAY() + ".csv", csv, "text/csv;charset=utf-8");
  toast("CSV exportado (abre direto no Excel).");
}
function openMenu() {
  const n = S.data.events.length + S.data.tasks.length + S.data.finance.length + S.data.trips.length;
  showModal('<div class="mh"><h3>⚙️ Dados e backup</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    '<div class="hint">Tudo fica salvo apenas neste dispositivo, no IndexedDB do navegador. Exporte um backup com frequência.</div>' +
    '<div class="stats" style="margin:0">' + stat("Compromissos", S.data.events.length, "bra") + stat("Tarefas", S.data.tasks.length, "") +
    stat("Lançamentos", S.data.finance.length, "") + stat("Viagens", S.data.trips.length, "tri") +
    stat("Contas e cartões", S.data.accounts.length, "bra") + stat("Recorrentes", S.data.recur.length, "") +
    stat("Categorias", S.data.cats.length, "") + stat("Metas", S.data.goals.length, "") + "</div>" +
    '<button class="btn ghost" id="cfgir">⚙️ Abrir Configurações (contas, cartões, categorias, moedas)</button>' +
    '<button class="btn ghost" id="exp">⤓ Exportar backup (JSON, com senha opcional)</button>' +
    '<button class="btn ghost" id="imp">⤒ Importar backup (JSON)</button>' +
    '<button class="btn ghost" id="csv2">⤓ Exportar financeiro (CSV / Excel)</button>' +
    '<button class="btn ghost" id="pin">🔒 PIN de acesso</button>' +
    '<button class="btn ghost" id="cofre">🛡️ Cofre — banco cifrado' + (vaultLigado() ? " (ativo)" : "") + '</button>' +
    '<button class="btn ghost" id="sync">🔄 Sincronizar por pasta</button>' +
    '<button class="btn ghost" id="trash">🗑️ Lixeira (' + trashCount() + ')</button>' +
    '<button class="btn ghost" id="audit">📜 Histórico de alterações</button>' +
    '<button class="btn ghost" id="anexos">📎 Anexos (' + (anexosBytes() / 1048576).toFixed(1) + ' MB)</button>' +
    '<button class="btn ghost" id="impext">⤒ Importar extrato (OFX / CSV)</button>' +
    '<button class="btn ghost" id="notif">🔔 Ativar notificações de vencimento</button>' +
    '<button class="btn ghost" id="demo">✨ Carregar dados de exemplo</button>' +
    '<button class="btn danger" id="wipe">🗑️ Apagar todos os dados</button>' +
    '<div class="hint">Total de ' + n + ' registros. Atalhos: <b>N</b> novo · <b>T</b> hoje · <b>M/S/D</b> mês, semana, dia · <b>/</b> buscar.</div>' +
    '</div><div class="mf"><span></span><button class="btn" data-close>Fechar</button></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#cfgir").onclick = () => { closeModal(); setView("config"); };
  MD().querySelector("#exp").onclick = exportarBackup;
  MD().querySelector("#imp").onclick = importarBackup;
  MD().querySelector("#pin").onclick = configPin;
  MD().querySelector("#cofre").onclick = configCofre;
  MD().querySelector("#sync").onclick = configSync;
  MD().querySelector("#trash").onclick = trashManager;
  MD().querySelector("#audit").onclick = auditView;
  MD().querySelector("#anexos").onclick = anexosManager;
  MD().querySelector("#csv2").onclick = () => { closeModal(); S.view = "financeiro"; exportCSV(); };
  MD().querySelector("#impext").onclick = importStatement;
  MD().querySelector("#notif").onclick = askNotifications;
  MD().querySelector("#demo").onclick = seedDemo;
  MD().querySelector("#wipe").onclick = async () => {
    if (!confirm("Apagar TODOS os dados deste dispositivo? Esta ação não pode ser desfeita.")) return;
    for (const st of STORES) await dbClear(st);
    await loadAll(); closeModal(); render(); toast("Todos os dados foram apagados.");
  };
}

const STORE_LABEL = {
  events: "Compromisso", tasks: "Tarefa", finance: "Lançamento", trips: "Viagem",
  accounts: "Conta", cats: "Categoria", recur: "Recorrente", goals: "Meta",
  budgets: "Orçamento", rules: "Regra", files: "Anexo"
};
function trashManager() {
  const itens = [];
  SOFT.forEach(k => (S.trash[k] || []).forEach(r => itens.push({ store: k, r: r })));
  itens.sort((a, b) => String(b.r.deletedAt).localeCompare(a.r.deletedAt));
  showModal('<div class="mh"><h3>🗑️ Lixeira</h3><button class="ic" data-close aria-label="Fechar">✕</button></div><div class="mb">' +
    '<div class="hint">Itens excluídos ficam aqui por 30 dias e depois somem sozinhos. Restaurar traz o registro de volta exatamente como estava.</div>' +
    (itens.length ? itens.slice(0, 200).map(it => '<div class="row" style="border-left-color:var(--soft)"><div class="grow">' +
      '<div class="t1">' + esc(rotulo(it.r) || "(sem título)") + '</div><div class="t2"><span>' + (STORE_LABEL[it.store] || it.store) + "</span><span>· excluído em " + fmtBR(String(it.r.deletedAt).slice(0, 10)) + "</span></div></div>" +
      '<button class="btn sm ghost" data-restore="' + it.store + ":" + it.r.id + '">Restaurar</button>' +
      '<button class="mini-btn" data-purge="' + it.store + ":" + it.r.id + '" title="Excluir definitivamente" aria-label="Excluir definitivamente">✕</button></div>').join("")
      : empty("A lixeira está vazia.")) +
    '</div><div class="mf">' + (itens.length ? '<button class="btn danger" id="emptytrash">Esvaziar lixeira</button>' : "<span></span>") +
    '<button class="btn" data-close>Fechar</button></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelectorAll("[data-restore]").forEach(b => b.onclick = async () => {
    const [st, id] = b.dataset.restore.split(":");
    const r = (S.trash[st] || []).find(x => x.id === id);
    await act("restaurar " + (STORE_LABEL[st] || st).toLowerCase(), () => dbPut(st, Object.assign({}, r, { deletedAt: "" })));
    await loadAll(); render(); trashManager(); toast("Restaurado.");
  });
  MD().querySelectorAll("[data-purge]").forEach(b => b.onclick = async () => {
    const [st, id] = b.dataset.purge.split(":");
    await dbDelHard(st, id); await loadAll(); render(); trashManager();
  });
  const et = MD().querySelector("#emptytrash");
  if (et) et.onclick = async () => {
    if (!confirm("Excluir definitivamente " + itens.length + " item(ns)? Isso não pode ser desfeito.")) return;
    for (const it of itens) await dbDelHard(it.store, it.r.id);
    await loadAll(); render(); closeModal(); toast("Lixeira esvaziada.");
  };
}
function auditView() {
  const log = (S.data.audit || []).slice().sort((a, b) => String(b.at).localeCompare(a.at)).slice(0, 300);
  const cor = { criou: "var(--in)", alterou: "var(--brand)", excluiu: "var(--warn)", apagou: "var(--out)" };
  showModal('<div class="mh"><h3>📜 Histórico de alterações</h3><button class="ic" data-close aria-label="Fechar">✕</button></div><div class="mb">' +
    '<div class="hint">Registro local das últimas alterações — últimas 300 de até 2.000 guardadas. Serve para auditar o que mudou e quando.</div>' +
    (log.length ? '<div style="max-height:52vh;overflow:auto">' + log.map(a => '<div class="improw" style="grid-template-columns:120px 90px 1fr 1fr">' +
      '<div class="id">' + fmtBR(String(a.at).slice(0, 10)) + " " + String(a.at).slice(11, 16) + '</div>' +
      '<div style="color:' + (cor[a.kind] || "var(--muted)") + ';font-weight:700">' + esc(a.kind) + "</div>" +
      '<div class="ix">' + esc(STORE_LABEL[a.store] || a.store) + (a.desc ? " · " + esc(a.desc) : "") + "</div>" +
      '<div class="ix hint">' + esc(a.label || "") + "</div></div>").join("") + "</div>"
      : empty("Nada registrado ainda.")) +
    '</div><div class="mf"><button class="btn ghost" id="auditcsv">⤓ CSV</button><button class="btn" data-close>Fechar</button></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#auditcsv").onclick = () => {
    const rows = [["Quando", "Acao", "Tipo", "Item", "Contexto"]].concat((S.data.audit || []).map(a => [a.at, a.kind, STORE_LABEL[a.store] || a.store, a.desc || "", a.label || ""]));
    download("historico-" + TODAY() + ".csv", "\ufeff" + rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(";")).join("\r\n"), "text/csv;charset=utf-8");
  };
}
async function seedDemo() {
  const now = new Date().toISOString(), t = TODAY(), m = monthKey(t);
  const ensure = async (name, type, opening, extra) => {
    let a = S.data.accounts.find(x => x.name === name);
    const base = Object.assign({ id: a ? a.id : uid(), name: name, type: type, opening: opening, openingDate: m + "-01", closeDay: 28, dueDay: 5, limit: 0, payAccountId: "", notes: "", createdAt: now }, extra || {});
    await dbPut("accounts", Object.assign({}, a || {}, base));
    await loadAll();
    return S.data.accounts.find(x => x.name === name);
  };
  const cc = await ensure("Conta corrente", "corrente", 8500);
  const din = await ensure("Dinheiro", "dinheiro", 320);
  await ensure("Poupança", "poupanca", 12000);
  const card = await ensure("Cartão Visa", "cartao", 0, { limit: 15000, closeDay: 28, dueDay: 8, payAccountId: cc.id });

  const tripId = uid();
  await dbPut("trips", { id: tripId, name: "Congresso de Custos — São Paulo", dest: "São Paulo, SP", start: addDays(t, 12), end: addDays(t, 16), budget: 4200, notes: "Hotel próximo ao evento.", createdAt: now });

  const fin = [
    ["despesa", "Aluguel", 1800, m + "-05", "Aluguel / prestação", cc, "", 1],
    ["despesa", "Energia — Neoenergia", 246.9, m + "-12", "Energia", cc, "", 0],
    ["despesa", "Internet + streaming", 189.9, m + "-10", "Assinaturas", card, "", 0],
    ["despesa", "Supermercado", 980, m + "-08", "Supermercado", card, "", 0],
    ["despesa", "Feira e padaria", 210, m + "-09", "Feira e padaria", din, "", 0],
    ["receita", "Salário", 9800, m + "-05", "Salário", cc, "", 1],
    ["receita", "Consultoria BI (freela)", 2400, addDays(t, 9), "Freelance / PJ", cc, "", 0],
    ["despesa", "Passagem aérea GRU", 1180, addDays(t, 2), "Passagens", card, tripId, 0],
    ["despesa", "Hotel — 4 diárias", 1960, addDays(t, 16), "Hospedagem", card, tripId, 0],
    ["despesa", "Inscrição no congresso", 690, addDays(t, 5), "Cursos", cc, tripId, 0]
  ];
  for (const f of fin) await dbPut("finance", {
    id: uid(), kind: f[0], desc: f[1], amount: f[2], due: f[3], cat: f[4],
    accountId: f[5].id, account: f[5].name, tripId: f[6],
    paidAt: f[7] ? f[3] : "", paidAmount: f[7] ? f[2] : "", interest: 0, discount: 0,
    seq: 1, total: 1, groupId: "", notes: "", createdAt: now
  });
  const gid = uid();
  for (let i = 0; i < 10; i++) await dbPut("finance", {
    id: uid(), kind: "despesa", desc: "Notebook Dell", amount: 458.9, due: addMonths(m + "-15", i),
    cat: "Cartão de crédito", accountId: card.id, account: card.name, tripId: "",
    paidAt: "", paidAmount: "", interest: 0, discount: 0,
    seq: i + 1, total: 10, groupId: gid, notes: "Compra parcelada em 10x no cartão", createdAt: now
  });
  /* despesa dividida com reembolso a receber */
  const idDiv = uid();
  await dbPut("finance", {
    id: idDiv, kind: "despesa", desc: "Presente de aniversário — sobrinho", amount: 400, due: addDays(t, 6),
    cat: "Família", accountId: cc.id, account: cc.name, tripId: "", paidAt: "", paidAmount: "", interest: 0, discount: 0,
    myShare: 50, sharedWith: "irmã", seq: 1, total: 1, groupId: "", notes: "", createdAt: now
  });
  await dbPut("finance", {
    id: uid(), kind: "receita", desc: "Reembolso — Presente de aniversário — sobrinho (irmã)", amount: 200, due: addDays(t, 6),
    cat: "Reembolso", accountId: cc.id, account: cc.name, tripId: "", paidAt: "", paidAmount: "", interest: 0, discount: 0,
    myShare: 100, sharedWith: "irmã", seq: 1, total: 1, groupId: "", refId: idDiv, notes: "Gerado automaticamente pela divisão da despesa.", createdAt: now
  });

  /* orçamento do mês */
  const orc = [["Moradia", 2400], ["Alimentação", 1500], ["Transporte", 700], ["Saúde", 900], ["Educação", 1200], ["Lazer", 500], ["Assinaturas", 250], ["Viagem", 3500], ["Família", 300], ["Investimentos", 1500]];
  for (const [c, v] of orc) await dbPut("budgets", { id: budKey(c, m), cat: c, month: m, amount: v });

  /* modelos recorrentes */
  const recs = [
    ["despesa", "Aluguel", 1800, "fixa", 5, "Aluguel / prestação", cc],
    ["despesa", "Energia — Neoenergia", 246.9, "estimada", 12, "Energia", cc],
    ["despesa", "Plano de saúde", 780, "fixa", 10, "Plano de saúde", cc],
    ["despesa", "Assinaturas digitais", 189.9, "fixa", 10, "Assinaturas", card],
    ["receita", "Salário", 9800, "fixa", 5, "Salário", cc]
  ];
  for (const r of recs) await dbPut("recur", {
    id: uid(), kind: r[0], desc: r[1], amount: r[2], mode: r[3], day: r[4], cat: r[5],
    accountId: r[6].id, tripId: "", startMonth: addMonths(m + "-01", 1).slice(0, 7), endMonth: "",
    active: true, notes: "", createdAt: now
  });

  /* metas */
  await dbPut("goals", { id: uid(), name: "IPVA e seguro 2027", target: 3200, saved: 800, dueDate: (+m.slice(0, 4) + 1) + "-01-31", tripId: "", notes: "Provisionar 1/12 por mês.", createdAt: now });
  await dbPut("goals", { id: uid(), name: "Reserva da viagem", target: 4200, saved: 1500, dueDate: addDays(t, 12), tripId: tripId, notes: "", createdAt: now });

  const evs = [
    ["Reunião de fechamento de custos", t, "09:00", "10:30", "Trabalho", "Sala 3 / Teams", ""],
    ["Revisão do orçamento 2027", addDays(t, 1), "14:00", "16:00", "Trabalho", "", ""],
    ["Consulta médica", addDays(t, 3), "08:30", "09:15", "Saúde", "Casa Amarela", ""],
    ["Voo Recife → São Paulo", addDays(t, 12), "06:20", "09:40", "Viagem", "REC → GRU", tripId],
    ["Abertura do congresso", addDays(t, 13), "09:00", "12:00", "Estudo", "Expo Center", tripId]
  ];
  for (const e of evs) await dbPut("events", { id: uid(), title: e[0], date: e[1], start: e[2], end: e[3], allDay: false, cat: e[4], local: e[5], tripId: e[6], notes: "", createdAt: now });
  const tks = [
    ["Conciliar centro de custo 4020", t, 3, "Trabalho", ""],
    ["Enviar relatório de desvios", t, 2, "Trabalho", ""],
    ["Renovar seguro do carro", addDays(t, 4), 2, "Pessoal", ""],
    ["Fazer check-in do voo", addDays(t, 11), 3, "Viagem", tripId],
    ["Separar documentos da viagem", addDays(t, 10), 1, "Viagem", tripId]
  ];
  for (const k of tks) await dbPut("tasks", { id: uid(), title: k[0], date: k[1], prio: k[2], cat: k[3], tripId: k[4], done: false, notes: "", createdAt: now });
  /* carteira de exemplo (preços fixos para funcionar sem internet) */
  const contaInv = (S.data.accounts.find(x => x.type === "corrente") || {}).id || "";
  const ativos = [["PETR4", "Petrobras PN", "acao", "BRL", 38.4, 1.2, [[100, 31.5], [50, 35.2]]], ["HGLG11", "CSHG Logística", "fii", "BRL", 158.9, -0.3, [[20, 162.0]]],
    ["IVVB11", "iShares S&P 500", "etf", "BRL", 372.1, 0.8, [[10, 330.0]]], ["AAPL", "Apple", "exterior", "USD", 241.5, 0.6, [[5, 198.0]]],
    ["BTC", "Bitcoin", "cripto", "BRL", 560000, 2.1, [[0.01, 410000]]], ["TESOURO-IPCA-2035", "Tesouro IPCA+ 2035", "rf", "BRL", 0, 0, [[1, 5000]]]];
  for (const x of ativos) {
    if (S.data.assets.some(a => a.ticker === x[0])) continue;
    const id = uid();
    await dbPut("assets", { id: id, ticker: x[0], name: x[1], cls: x[2], currency: x[3], price: x[4], chg: x[5], priceAt: x[4] ? new Date().toISOString() : "", src: x[4] ? "" : "manual",
      manualPrice: x[4] ? 0 : 5420, cgId: x[2] === "cripto" ? "bitcoin" : "", createdAt: now });
    let d = addDays(t, -200);
    for (const c of x[6]) { await dbPut("invops", { id: uid(), assetId: id, kind: "compra", date: d, qty: c[0], price: c[1], fees: 0, amount: 0, accountId: "", cash: 0, notes: "", createdAt: now }); d = addDays(d, 60); }
    if (x[2] === "fii") await dbPut("invops", { id: uid(), assetId: id, kind: "provento", date: addDays(t, -20), qty: 0, price: 0, fees: 0, amount: 22, accountId: contaInv, cash: 22, notes: "", createdAt: now });
  }
  await loadAll(); await migrateCats(); await runRecurrences();
  closeModal(); render(); toast("Dados de exemplo carregados.");
}

/* ------------------------------ 16. Inicialização ------------------------------ */
