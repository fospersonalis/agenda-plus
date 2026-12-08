/* Agenda+ — Faturas de cartão: pagamento, detalhe e parcelamento
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
async function payInvoice(key) {
  const inv = allInvoices().find(i => i.key === key);
  if (!inv) return;
  if (inv.pay && inv.pay.paidAt) {
    await dbDel("invoices", key); await loadAll(); render(); return toast("Pagamento da fatura desfeito.");
  }
  showModal('<div class="mh"><h3>💳 Pagar fatura — ' + esc(inv.card.name) + '</h3><button class="ic" data-close>✕</button></div>' +
    '<form id="frmi"><div class="mb">' +
    '<div class="hint">Fecha em ' + fmtBR(inv.closeDate) + " · vence em " + fmtBR(inv.dueDate) + " · " + inv.items.length + " lançamento(s)</div>" +
    '<div class="g2">' + fld("Valor pago (R$)", '<input type="number" name="amount" step="0.01" required value="' + inv.total.toFixed(2) + '">') +
    fld("Data do pagamento", '<input type="date" name="paidAt" required value="' + (inv.dueDate < TODAY() ? TODAY() : inv.dueDate) + '">') + "</div>" +
    fld("Debitar em", accountOptions(inv.card.payAccountId, "accountId")) +
    '<div class="hint">Pagamento parcial: informe o valor pago. O restante continua compondo o uso do limite.</div>' +
    '</div><div class="mf"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="submit" class="btn">Confirmar pagamento</button></div></form>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#frmi").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await dbPut("invoices", {
      id: key, cardId: inv.card.id, dueDate: inv.dueDate, closeDate: inv.closeDate,
      amount: Math.round((+fd.get("amount") || 0) * 100) / 100, paidAt: String(fd.get("paidAt")),
      accountId: String(fd.get("accountId")), createdAt: new Date().toISOString()
    });
    await loadAll(); closeModal(); render(); toast("Fatura paga.");
  };
}
function showInvoice(key) {
  const inv = allInvoices().find(i => i.key === key);
  if (!inv) return;
  const cat = {};
  inv.items.forEach(f => { const v = (f.kind === "receita" ? -1 : 1) * (+f.amount || 0); cat[f.cat || "Sem categoria"] = (cat[f.cat || "Sem categoria"] || 0) + v; });
  showModal('<div class="mh"><h3>💳 Fatura ' + esc(inv.card.name) + " — vence " + fmtBR(inv.dueDate) + '</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    '<div class="stats" style="margin:0">' + stat("Total da fatura", money(inv.total), "neg", "Σ") + stat("Lançamentos", inv.items.length, "", "#") +
    stat("Fecha em", fmtBR(inv.closeDate), "", "→") + "</div>" +
    '<div class="glabel"><span>Por categoria</span></div>' +
    Object.entries(cat).sort((a, b) => b[1] - a[1]).map(c => '<div style="display:flex;justify-content:space-between;font-size:12.5px;padding:2px 0"><span>' + esc(c[0]) + "</span><b>" + money(c[1]) + "</b></div>").join("") +
    '<div class="glabel"><span>Lançamentos</span></div>' + inv.items.sort((a, b) => a.due.localeCompare(b.due)).map(rowFn).join("") +
    '</div><div class="mf">' + (inv.pay && inv.pay.paidAt ? '<span class="hint">Paga em ' + fmtBR(inv.pay.paidAt) + " · " + money(inv.pay.amount) + "</span>" : "<span></span>") +
    '<div style="display:flex;gap:8px"><button class="btn ghost" data-close>Fechar</button>' +
    (inv.pay && inv.pay.paidAt ? "" : '<button class="btn ghost" data-parc="' + key + '">Parcelar</button>') +
    '<button class="btn" data-pi="' + key + '">' + (inv.pay && inv.pay.paidAt ? "Desfazer pagamento" : "Pagar fatura") + "</button></div></div>");
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelectorAll("[data-open]").forEach(el => el.onclick = () => { const [st, i] = el.dataset.open.split(":"); openForm(STORE2TYPE[st], i); });
  MD().querySelector("[data-pi]").onclick = () => payInvoice(key);
  const pc = MD().querySelector("[data-parc]");
  if (pc) pc.onclick = () => parcelarFatura(key);
}

/* Parcelamento de fatura: paga uma entrada agora e joga o restante (com juros)
   nas faturas seguintes do mesmo cartão. */
function parcelarFatura(key) {
  const inv = allInvoices().find(i => i.key === key);
  if (!inv) return;
  showModal('<div class="mh"><h3>💳 Parcelar fatura — ' + esc(inv.card.name) + '</h3><button class="ic" data-close aria-label="Fechar">✕</button></div>' +
    '<form id="frmpf"><div class="mb">' +
    '<div class="hint">Total da fatura: <b>' + money(inv.total) + "</b> · vence " + fmtBR(inv.dueDate) + "</div>" +
    '<div class="g3">' + fld("Entrada (R$)", '<input type="number" name="entrada" step="0.01" min="0" value="0">') +
    fld("Parcelas", '<input type="number" name="n" min="2" max="24" value="6" required>') +
    fld("Juros % ao mês", '<input type="number" name="juros" step="0.01" min="0" value="0">') + "</div>" +
    '<div class="hint" id="pfprev"></div>' +
    '</div><div class="mf"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="submit" class="btn">Parcelar</button></div></form>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  const calc = () => {
    const fd = new FormData(MD().querySelector("#frmpf"));
    const entrada = +fd.get("entrada") || 0, n = Math.max(2, +fd.get("n") || 2), i = (+fd.get("juros") || 0) / 100;
    const saldo = Math.max(0, inv.total - entrada);
    const parcela = i > 0 ? (saldo * i) / (1 - Math.pow(1 + i, -n)) : saldo / n;
    const total = entrada + parcela * n;
    MD().querySelector("#pfprev").innerHTML = n + " × <b>" + money(parcela) + "</b> · total pago " + money(total) +
      (total > inv.total ? " · custo do parcelamento <b class='neg'>" + money(total - inv.total) + "</b>" : "");
    return { entrada: entrada, n: n, parcela: Math.round(parcela * 100) / 100, saldo: saldo };
  };
  MD().querySelectorAll("#frmpf input").forEach(el => el.oninput = calc);
  calc();
  MD().querySelector("#frmpf").onsubmit = async (e) => {
    e.preventDefault();
    const { entrada, n, parcela } = calc();
    const gid = uid(), now = new Date().toISOString();
    await act("parcelar fatura", async () => {
      await dbPut("invoices", {
        id: key, cardId: inv.card.id, dueDate: inv.dueDate, closeDate: inv.closeDate,
        amount: entrada, paidAt: inv.dueDate, accountId: inv.card.payAccountId,
        parcelado: { n: n, parcela: parcela, groupId: gid }, createdAt: now
      });
      for (let k = 1; k <= n; k++) await dbPut("finance", {
        id: uid(), kind: "despesa", desc: "Parcelamento fatura " + fmtBR(inv.dueDate).slice(3),
        amount: parcela, due: addMonths(inv.closeDate, k), cat: "Cartão de crédito",
        accountId: inv.card.id, account: inv.card.name, tripId: "", paidAt: "", paidAmount: "",
        interest: 0, discount: 0, myShare: 100, sharedWith: "", seq: k, total: n, groupId: gid,
        notes: "Parcelamento da fatura de " + fmtBR(inv.dueDate), createdAt: now
      });
    });
    await loadAll(); closeModal(); render();
    toast("Fatura parcelada em " + n + "× de " + money(parcela) + ".");
  };
}
