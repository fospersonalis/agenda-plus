/* Agenda+ — Contas, cartões, faturas e movimentos de caixa
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
/* ================= 3b. Contas, cartões, faturas e caixa ================= */
const ACC_TYPES = [["corrente", "Conta corrente"], ["poupanca", "Poupança"], ["dinheiro", "Dinheiro em espécie"],
  ["reserva", "Reserva física (mochila, cofre)"], ["moeda", "Papel-moeda estrangeiro"],
  ["investimento", "Investimentos"], ["bloqueado", "Fundo bloqueado (FGTS)"], ["cartao", "Cartão de crédito"]];
const ACC_LABEL = t => (ACC_TYPES.find(x => x[0] === t) || ["", t])[1];
const accById = id => S.data.accounts.find(a => a.id === id);
const isCard = a => !!a && a.type === "cartao";
const cashAccounts = () => S.data.accounts.filter(a => !isCard(a)).sort((a, b) => a.name.localeCompare(b.name));
const cards = () => S.data.accounts.filter(isCard).sort((a, b) => a.name.localeCompare(b.name));
/* Saldo em CAIXA = dinheiro do dia a dia. Reservas físicas, papel-moeda,
   dinheiro em espécie, investimentos e contas em moeda estrangeira ficam fora
   e entram só no Patrimônio. Cada conta pode forçar sim/não (campo caixa). */
const FORA_CAIXA = ["reserva", "moeda", "dinheiro", "investimento"];
function naCaixa(a) {
  if (!a || isCard(a)) return false;
  if (a.caixa === "sim") return true;
  if (a.caixa === "nao") return false;
  return !FORA_CAIXA.includes(a.type) && (a.currency || "BRL") === "BRL";
}
const accName = id => (accById(id) || {}).name || "—";

/* ---- valor efetivo em caixa (previsto × pago, com juros e desconto) ---- */
function cashValue(f) {
  if (!f.paidAt) return +f.amount || 0;
  const base = (f.paidAmount !== "" && f.paidAmount != null) ? +f.paidAmount : +f.amount;
  return (base || 0) + (+f.interest || 0) - (+f.discount || 0);
}
const signed = f => (f.kind === "receita" ? 1 : -1) * cashValue(f);
const extraCost = f => f.paidAt ? ((+f.interest || 0) - (+f.discount || 0) + (((f.paidAmount !== "" && f.paidAmount != null) ? +f.paidAmount : +f.amount) - (+f.amount || 0))) : 0;

/* ---- faturas de cartão ---- */
function clampDay(y, m, day) { const last = new Date(y, m + 1, 0).getDate(); return iso(new Date(y, m, Math.min(Math.max(1, day || 1), last))); }
function invoiceFor(card, dateStr) {
  const d = pd(dateStr); const y = d.getFullYear(); let m = d.getMonth();
  let close = clampDay(y, m, card.closeDay || 28);
  if (dateStr > close) { m += 1; close = clampDay(y, m, card.closeDay || 28); }
  const dm = m + ((card.dueDay || 5) <= (card.closeDay || 28) ? 1 : 0);
  return { closeDate: close, dueDate: clampDay(y, dm, card.dueDay || 5) };
}
function cardInvoices(card) {
  const map = {};
  S.data.finance.forEach(f => {
    if (f.accountId !== card.id) return;
    const inv = invoiceFor(card, f.due);
    const o = map[inv.dueDate] = map[inv.dueDate] || { dueDate: inv.dueDate, closeDate: inv.closeDate, items: [], total: 0 };
    o.items.push(f); o.total += (f.kind === "receita" ? -1 : f.kind === "transf" ? 0 : 1) * (+f.amount || 0);
  });
  return Object.values(map).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).map(o => Object.assign(o, {
    card: card, key: card.id + ":" + o.dueDate, pay: S.data.invoices.find(x => x.id === card.id + ":" + o.dueDate) || null
  }));
}
const allInvoices = () => cards().reduce((a, c) => a.concat(cardInvoices(c)), []);
const invoicesOn = date => allInvoices().filter(i => (i.pay && i.pay.paidAt ? i.pay.paidAt : i.dueDate) === date && (i.total > 0 || (i.pay && i.pay.paidAt)));
const invoiceCash = inv => (inv.pay && inv.pay.paidAt) ? (+inv.pay.amount || inv.total) : inv.total;
function cardUsed(card) { return cardInvoices(card).filter(i => !(i.pay && i.pay.paidAt)).reduce((a, i) => a + i.total, 0); }

/* ---- movimentos de caixa (cartão só entra quando a fatura é paga) ---- */
function cashMoves(from, to) {
  const out = [];
  S.data.finance.forEach(f => {
    const d = f.paidAt || f.due;
    if (d < from || d > to) return;
    if (f.kind === "transf") {
      const v = cashValue(f);
      if (!isCard(accById(f.accountId))) out.push({ date: d, value: -v, accId: f.accountId, label: f.desc, real: !!f.paidAt, transf: true });
      if (!isCard(accById(f.toAccountId))) out.push({ date: d, value: (+f.toAmount || v), accId: f.toAccountId, label: f.desc, real: !!f.paidAt, transf: true });
      return;
    }
    if (isCard(accById(f.accountId))) return;
    out.push({ date: d, value: signed(f), accId: f.accountId, label: f.desc, real: !!f.paidAt });
  });
  /* compras, vendas e proventos de investimentos que movimentam uma conta */
  (S.data.invops || []).forEach(op => {
    if (!op.accountId || !(+op.cash) || op.date < from || op.date > to) return;
    const v = (op.kind === "compra" ? -1 : op.kind === "ajuste" ? 0 : 1) * (+op.cash);
    if (v) out.push({ date: op.date, value: v, accId: op.accountId, label: invOpRotulo(op), real: op.date <= TODAY(), inv: true });
  });
  allInvoices().forEach(inv => {
    const paid = inv.pay && inv.pay.paidAt;
    const d = paid ? inv.pay.paidAt : inv.dueDate;
    if (!paid && inv.total <= 0) return;
    if (d < from || d > to) return;
    out.push({ date: d, value: -invoiceCash(inv), accId: inv.pay ? (inv.pay.accountId || inv.card.payAccountId) : inv.card.payAccountId, label: "Fatura " + inv.card.name, real: !!paid, invoice: true });
  });
  return out;
}
function balanceByAccount(date) {
  const res = {};
  cashAccounts().forEach(a => { res[a.id] = (!a.openingDate || a.openingDate <= date) ? (+a.opening || 0) : 0; });
  const fallback = (cashAccounts()[0] || {}).id;
  cashMoves("0000-01-01", date).forEach(m => {
    const id = (res[m.accId] !== undefined) ? m.accId : fallback;
    if (id === undefined) return;
    const a = accById(id);
    if (a && a.openingDate && m.date < a.openingDate) return;
    res[id] = (res[id] || 0) + m.value;
  });
  return res;
}
/* Saldo total em REAIS: contas em moeda estrangeira entram pela cotação.
   Sem cotação a conta fica de fora do total (ver fxFaltando) em vez de entrar errada. */
function balanceAt(date, todas) {
  const b = balanceByAccount(date);
  let s = 0;
  Object.keys(b).forEach(id => { if (!todas && !naCaixa(accById(id))) return; const r = accRate(id); if (r) s += b[id] * r; });
  return s;
}
function projection(days, comSim) {
  const start = TODAY(), end = addDays(start, days);
  let bal = balanceAt(start);
  const byDate = {};
  cashMoves(addDays(start, 1), end).forEach(m => { const ac = accById(m.accId); if (ac && !naCaixa(ac)) return; const r = accRate(m.accId); if (r) byDate[m.date] = (byDate[m.date] || 0) + m.value * r; });
  if (comSim) simMoves(addDays(start, 1), end).forEach(m => { byDate[m.date] = (byDate[m.date] || 0) + m.value; });
  const out = [{ date: start, bal: bal }];
  for (let i = 1; i <= days; i++) { const d = addDays(start, i); bal += (byDate[d] || 0); out.push({ date: d, bal: bal }); }
  return out;
}

/* ---- migração automática dos dados da v1 ---- */
async function migrateAccounts() {
  if (!S.data.accounts.length) {
    const names = new Set(S.data.finance.map(f => f.account).filter(Boolean));
    names.add("Conta corrente");
    const now = new Date().toISOString(), hoje = TODAY();
    for (const n of names) {
      const card = /cart[aã]o/i.test(n);
      const type = card ? "cartao" : /poupan/i.test(n) ? "poupanca" : /dinheiro/i.test(n) ? "dinheiro" : /investi/i.test(n) ? "investimento" : "corrente";
      await dbPut("accounts", {
        id: uid(), name: n, type: type, opening: 0, openingDate: hoje,
        closeDay: card ? 28 : 0, dueDay: card ? 5 : 0, limit: 0, payAccountId: "", notes: "",
        currency: "BRL", icon: "", color: "", fxRate: 0, createdAt: now
      });
    }
    await loadAll();
    const corrente = S.data.accounts.find(a => a.type === "corrente");
    if (corrente) for (const c of cards()) if (!c.payAccountId) await dbPut("accounts", Object.assign({}, c, { payAccountId: corrente.id }));
    await loadAll();
  }
  let changed = false;
  const corrente = S.data.accounts.find(a => a.type === "corrente") || S.data.accounts[0];
  for (const f of S.data.finance) {
    if (f.accountId && accById(f.accountId)) continue;
    const a = S.data.accounts.find(x => x.name === f.account) || corrente;
    if (!a) continue;
    await dbPut("finance", Object.assign({}, f, { accountId: a.id, account: a.name }));
    changed = true;
  }
  if (changed) await loadAll();
}

/* ------------------------------ 4. Render — casca ------------------------------ */
