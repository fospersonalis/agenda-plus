/* Agenda+ — Estado da aplicação e acessores
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
const S = {
  view: "mes",
  anchor: TODAY(),
  sel: TODAY(),
  q: "",
  trash: {},
  sim: { on: false, itens: [] },
  limites: {},          /* quantos itens cada lista longa está mostrando */
  data: { events: [], tasks: [], finance: [], trips: [], accounts: [], invoices: [], cats: [], budgets: [], recur: [], goals: [], rules: [], closes: [], files: [], imports: [] },
  pick: [], pickMode: false,
  hide: {},             /* contas com os valores ocultos (olhinho) */
  cfg: "contas",        /* aba aberta em Configurações */
  fin: { tab: "lanc", period: "mes", kind: "todos", status: "todos", cat: "", trip: "", acc: "", text: "", proj: 90 },
  tasksF: { show: "abertas" },
  rep: { months: 6 }
};

/* S.data guarda só o que está vivo; o que foi excluído fica em S.trash.
   Assim nenhuma tela precisa saber que a lixeira existe. */
async function loadAll() {
  const r = await Promise.all(STORES.map(dbAll));
  S.data = {}; S.trash = {};
  STORES.forEach((k, i) => {
    if (SOFT.includes(k)) {
      S.data[k] = r[i].filter(x => !x.deletedAt);
      S.trash[k] = r[i].filter(x => x.deletedAt);
    } else { S.data[k] = r[i]; S.trash[k] = []; }
  });
}
const trashCount = () => SOFT.reduce((a, k) => a + (S.trash[k] || []).length, 0);
async function purgeTrash(dias) {
  const limite = new Date(Date.now() - dias * 86400000).toISOString();
  let n = 0;
  for (const k of SOFT) for (const r of (S.trash[k] || [])) if (r.deletedAt < limite) { await dbDelHard(k, r.id); n++; }
  if (n) await loadAll();
  return n;
}

/* ---- acessores ---- */
const tripById = id => S.data.trips.find(t => t.id === id);
const tripsOn = date => S.data.trips.filter(t => t.start <= date && date <= t.end);
const evOn = date => S.data.events.filter(e => e.date === date).sort((a, b) => (a.allDay ? "" : a.start || "").localeCompare(b.allDay ? "" : b.start || ""));
const tkOn = date => S.data.tasks.filter(t => t.date === date).sort((a, b) => (a.done - b.done) || (b.prio - a.prio));
const fnOn = date => S.data.finance.filter(f => f.due === date).sort((a, b) => a.kind.localeCompare(b.kind));
const isLate = f => !f.paidAt && f.due < TODAY();
function finStatus(f) {
  const a = accById(f.accountId);
  if (isCard(a)) {
    const inv = invoiceFor(a, f.due);
    const pay = S.data.invoices.find(x => x.id === a.id + ":" + inv.dueDate);
    return (pay && pay.paidAt) ? "realizado" : (inv.dueDate < TODAY() ? "atrasado" : "pendente");
  }
  return f.paidAt ? "realizado" : (isLate(f) ? "atrasado" : "pendente");
}

/* Movimento REAL de caixa do dia: compras no cartão não entram aqui —
   elas entram no dia em que a fatura vence/é paga. */
function dayBalance(date) {
  let inn = 0, out = 0;
  cashMoves(date, date).forEach(m => {
    const r = accRate(m.accId); if (!r) return;
    const v = m.value * r;
    if (v >= 0) inn += v; else out += -v;
  });
  return { inn: inn, out: out, net: inn - out };
}
function rangeStats(from, to, filterFn) {
  let inn = 0, out = 0, innP = 0, outP = 0, late = 0, lateN = 0;
  const t = TODAY();
  for (const f of S.data.finance) {
    if (f.due < from || f.due > to) continue;
    if (f.kind === "transf") continue;
    if (filterFn && !filterFn(f)) continue;
    const v = +f.amount;
    if (f.kind === "receita") { inn += v; if (!f.paidAt) innP += v; } else { out += v; if (!f.paidAt) outP += v; }
    if (!f.paidAt && f.due < t) { lateN++; if (f.kind === "despesa") late += v; }
  }
  return { inn, out, innP, outP, net: inn - out, realizado: (inn - innP) - (out - outP), late, lateN };
}
