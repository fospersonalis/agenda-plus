#!/usr/bin/env node
/* Agenda+ — suíte de testes de ponta a ponta.
   Sobe um servidor estático próprio, abre o app no Chromium e exercita as
   regras de negócio que não podem quebrar. Uso: npm test               */

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".ics": "text/calendar" };

function servidor() {
  return new Promise((res) => {
    const s = createServer(async (req, rep) => {
      const rel = normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
      const arq = join(RAIZ, rel === "/" ? "index.html" : rel);
      if (!existsSync(arq)) { rep.writeHead(404); return rep.end("404"); }
      try {
        rep.writeHead(200, { "Content-Type": MIME[extname(arq)] || "application/octet-stream" });
        rep.end(await readFile(arq));
      } catch { rep.writeHead(500); rep.end("500"); }
    });
    s.listen(0, "127.0.0.1", () => res({ srv: s, url: "http://127.0.0.1:" + s.address().port }));
  });
}

/* ---- microframework ---- */
/* última sexta-feira do mês corrente, no formato ISO */
function ultimaSextaDoMes() {
  const h = new Date();
  const d = new Date(h.getFullYear(), h.getMonth() + 1, 0);
  while (d.getDay() !== 5) d.setDate(d.getDate() - 1);
  const z = (x) => String(x).padStart(2, "0");
  return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate());
}
const testes = [];
const teste = (nome, fn) => testes.push({ nome, fn });
let atual = null;
function ok(cond, msg) { atual.checks.push({ ok: !!cond, msg }); if (!cond) atual.falhas++; }
function igual(a, b, msg) { ok(JSON.stringify(a) === JSON.stringify(b), `${msg} (esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)})`); }
const perto = (a, b, msg, tol = 0.01) => ok(Math.abs(a - b) <= tol, `${msg} (esperado ~${b}, veio ${a})`);

/* ============================ TESTES ============================ */

teste("boot: app sobe, IndexedDB abre e migrações rodam", async (p) => {
  const r = await p.evaluate(() => ({ backend: BACKEND, ver: DB_VER, cats: S.data.cats.length, contas: S.data.accounts.length }));
  igual(r.backend, "idb", "usa IndexedDB quando servido por http");
  igual(r.ver, 6, "versão do banco");
  ok(r.cats > 40, "categorias padrão criadas: " + r.cats);
  ok(r.contas >= 1, "ao menos uma conta criada na migração");
});

teste("dados de exemplo: carga completa", async (p) => {
  await p.evaluate(() => seedDemo());
  await p.waitForFunction(() => S.data.finance.length > 15, null, { timeout: 15000 });
  const r = await p.evaluate(() => ({ fin: S.data.finance.length, ev: S.data.events.length, tk: S.data.tasks.length, tr: S.data.trips.length, orc: S.data.budgets.length, rec: S.data.recur.length, met: S.data.goals.length }));
  ok(r.fin > 15 && r.ev >= 5 && r.tk >= 5, "lançamentos, compromissos e tarefas");
  igual(r.tr, 1, "uma viagem"); igual(r.met, 2, "duas metas");
  ok(r.orc >= 10 && r.rec >= 5, "orçamento e recorrentes");
  igual(await p.evaluate(() => S.data.finance.filter((f) => !f.accountId).length), 0, "nenhum lançamento sem conta");
});

teste("cartão: compras entram na fatura da competência certa", async (p) => {
  const r = await p.evaluate(() => {
    const c = S.data.accounts.find((a) => a.type === "cartao");
    const invs = cardInvoices(c);
    return { fecha: c.closeDay, vence: c.dueDay, primeira: invs[0], qtd: invs.length };
  });
  igual(r.fecha, 28, "dia de fechamento"); igual(r.vence, 8, "dia de vencimento");
  ok(r.primeira.closeDate.endsWith("-28"), "fatura fecha no dia 28");
  ok(r.primeira.dueDate.endsWith("-08"), "fatura vence no dia 8 do mês seguinte");
  igual(r.primeira.items.length, 5, "lançamentos na primeira fatura");
  perto(r.primeira.total, 4768.8, "total da primeira fatura");
  ok(r.qtd >= 10, "parcelas geram faturas futuras");
});

teste("caixa: saldo de hoje e neutralidade da transferência", async (p) => {
  const r = await p.evaluate(async () => {
    const antes = balanceAt(TODAY());
    const de = cashAccounts().find((a) => a.type === "corrente"), para = cashAccounts().find((a) => a.type === "poupanca");
    const b0 = balanceByAccount(TODAY());
    await dbPut("finance", { id: "t-transf", kind: "transf", desc: "Teste", amount: 1000, due: TODAY(), cat: "", accountId: de.id, account: de.name, toAccountId: para.id, tripId: "", paidAt: TODAY(), paidAmount: 1000, interest: 0, discount: 0, myShare: 100, seq: 1, total: 1, groupId: "", notes: "", createdAt: "" });
    await loadAll();
    const b1 = balanceByAccount(TODAY());
    const st = rangeStats("0000-01-01", "9999-12-31");
    await dbDel("finance", "t-transf"); await loadAll();
    return { antes, dDe: b1[de.id] - b0[de.id], dPara: b1[para.id] - b0[para.id], dTotal: balanceAt(TODAY()) - antes, receita: st.inn, despesaOutros: realizadoCat("Outros", monthKey(TODAY()), true) };
  });
  perto(r.antes, 28500, "saldo em caixa hoje (dinheiro em espécie fica fora do caixa)");
  perto(r.dDe, -1000, "debita a origem"); perto(r.dPara, 1000, "credita o destino");
  perto(r.dTotal, 0, "não muda o total"); perto(r.despesaOutros, 0, "não vira despesa");
});

teste("projeção: cai no vencimento da fatura", async (p) => {
  const r = await p.evaluate(() => {
    const pr = projection(90);
    const c = S.data.accounts.find((a) => a.type === "cartao");
    const inv = cardInvoices(c)[0];
    const i = pr.findIndex((x) => x.date === inv.dueDate);
    return { queda: pr[i - 1].bal - pr[i].bal, total: inv.total, dias: pr.length };
  });
  igual(r.dias, 91, "91 pontos em 90 dias");
  perto(r.queda, r.total, "a queda do dia é o valor da fatura");
});

teste("orçamento: categoria pai soma os filhos", async (p) => {
  const r = await p.evaluate(() => ({
    moradia: realizadoCat("Moradia", monthKey(TODAY()), true),
    soMoradia: realizadoCat("Moradia", monthKey(TODAY()), false),
    orcado: budgetFor("Moradia", monthKey(TODAY())),
  }));
  perto(r.moradia, 2046.9, "Moradia com filhos (aluguel + energia)");
  perto(r.soMoradia, 0, "Moradia sem filhos não tem lançamento próprio");
  perto(r.orcado, 2400, "teto do mês");
});

teste("recorrência: gera os próximos meses e respeita o modo estimado", async (p) => {
  const r = await p.evaluate(async () => {
    const antes = S.data.finance.filter((f) => f.recurId).length;
    const n = await runRecurrences();
    const meses = [...new Set(S.data.finance.filter((f) => f.recurId).map((f) => monthKey(f.due)))].sort();
    const est = S.data.recur.find((x) => x.mode === "estimada");
    return { antes, novos: n, meses, estimado: estimateRecur(est) };
  });
  ok(r.antes >= 10, "modelos já geraram lançamentos");
  igual(r.novos, 0, "rodar de novo não duplica");
  ok(r.meses.length >= 2, "cobre os meses seguintes: " + r.meses.join(", "));
  perto(r.estimado, 246.9, "sem baixas anteriores, usa o valor informado");
});

teste("previsto × pago: juros e desconto entram no caixa", async (p) => {
  const r = await p.evaluate(() => {
    const f = { id: "x", kind: "despesa", amount: 100, paidAt: TODAY(), paidAmount: 105, interest: 7.5, discount: 2.5 };
    const g = { id: "y", kind: "despesa", amount: 100, paidAt: "" };
    return { comJuros: cashValue(f), extra: extraCost(f), previsto: cashValue(g) };
  });
  perto(r.comJuros, 110, "105 pagos + 7,50 de juros − 2,50 de desconto");
  perto(r.extra, 10, "custo extra do atraso");
  perto(r.previsto, 100, "pendente usa o previsto");
});

teste("import OFX: parse, conciliação e deduplicação", async (p) => {
  /* o extrato é montado a partir de um lançamento de energia que os dados de
     exemplo realmente criaram — assim o teste não envelhece junto com o mês */
  const alvoE = await p.evaluate(() => {
    const acc = cashAccounts().find((a) => a.type === "corrente").id;
    const f = S.data.finance.find((x) => !x.paidAt && x.accountId === acc && x.kind === "despesa" && /Energia/.test(x.desc));
    return f ? { due: f.due, amount: f.amount } : null;
  });
  if (!alvoE) throw new Error("dados de exemplo sem lançamento de Energia pendente");
  const dt = alvoE.due.replace(/-/g, "");
  const ofx = `<OFX><STMTTRN><DTPOSTED>${dt}<TRNAMT>-${alvoE.amount.toFixed(2)}<FITID>F1<MEMO>NEOENERGIA PERNAMBUCO</STMTTRN>` +
    `<STMTTRN><DTPOSTED>${dt}<TRNAMT>1500.00<FITID>F2<MEMO>PIX RECEBIDO</STMTTRN></OFX>`;
  const r = await p.evaluate((txt) => {
    const t = parseOFX(txt);
    const acc = cashAccounts().find((a) => a.type === "corrente").id;
    const c0 = candidatoConciliacao(acc, t[0]), c1 = candidatoConciliacao(acc, t[1]);
    return { qtd: t.length, valores: t.map((x) => x.amount), match: !!c0, matchDesc: c0 && c0.f.desc, tipo0: c0 && c0.tipo, tipo1: c1 && c1.tipo };
  }, ofx);
  igual(r.qtd, 2, "duas transações lidas");
  igual(r.valores, [-alvoE.amount, 1500], "valores com sinal");
  ok(r.match && /Energia/.test(r.matchDesc || ""), "concilia com o lançamento previsto: " + r.matchDesc);
  igual(r.tipo0, "exato", "casou pelo valor exato");
  ok(r.tipo1 !== "exato", "PIX de 1500 não casa exato (viraria baixa parcial, que não é aplicada por padrão)");
  const dup = await p.evaluate(async () => {
    const acc = cashAccounts().find((a) => a.type === "corrente").id;
    const t = { date: TODAY(), amount: -10, desc: "TESTE DEDUPE", fitid: "F9" };
    const antes = jaImportado(acc, t);
    await dbPut("imports", { id: acc + "|F9", accId: acc, date: t.date, at: "" }); await loadAll();
    const depois = jaImportado(acc, t);
    return { antes, depois };
  });
  ok(!dup.antes && dup.depois, "FITID já importado é reconhecido");
});

teste("conciliação: ajuste por diferença pequena e baixa parcial", async (p) => {
  const r = await p.evaluate(() => {
    const acc = cashAccounts().find((a) => a.type === "corrente").id;
    const alvo = S.data.finance.find((f) => !f.paidAt && f.accountId === acc && f.kind === "despesa");
    const quase = candidatoConciliacao(acc, { date: alvo.due, amount: -(alvo.amount + 3), desc: "X" });
    const menor = candidatoConciliacao(acc, { date: alvo.due, amount: -(alvo.amount / 2), desc: "X" });
    return { previsto: alvo.amount, quase: quase && { t: quase.tipo, d: quase.dif }, menor: menor && { t: menor.tipo, d: menor.dif } };
  });
  igual(r.quase.t, "aproximado", "diferença de R$ 3 é ajuste, não item novo");
  perto(r.quase.d, 3, "diferença calculada (vira juros)");
  igual(r.menor.t, "parcial", "extrato menor que o previsto sugere baixa parcial");
});

teste("regras: casam por valor, conta e tipo, e a mais específica vence", async (p) => {
  const r = await p.evaluate(async () => {
    const acc = cashAccounts()[0].id;
    await dbPut("rules", { id: "r-gen", term: "UBER", cat: "Transporte", createdAt: "" });
    await dbPut("rules", { id: "r-esp", term: "UBER", cat: "Aplicativos e táxi", min: 100, accountId: acc, createdAt: "" });
    await dbPut("rules", { id: "r-rx", term: "^IFOOD.*", cat: "Delivery", regex: true, createdAt: "" });
    await loadAll();
    const out = {
      barata: regraPara("UBER TRIP 12", 18, acc, "despesa").cat,
      cara: regraPara("UBER TRIP 12", 150, acc, "despesa").cat,
      outraConta: regraPara("UBER TRIP 12", 150, "conta-x", "despesa").cat,
      regex: regraPara("IFOOD*PEDIDO", 40, acc, "despesa").cat,
      naoCasa: regraPara("MERCADO", 40, acc, "despesa"),
    };
    for (const i of ["r-gen", "r-esp", "r-rx"]) await dbDelHard("rules", i);
    await loadAll();
    return out;
  });
  igual(r.barata, "Transporte", "abaixo do mínimo cai na regra genérica");
  igual(r.cara, "Aplicativos e táxi", "acima do mínimo e na conta certa vence a específica");
  igual(r.outraConta, "Transporte", "conta diferente descarta a específica");
  igual(r.regex, "Delivery", "regex funciona");
  ok(!r.naoCasa, "descrição sem regra não casa nada");
});

teste("CSV: detecta colunas e converte valores em pt-BR", async (p) => {
  const csv = "Data;Historico;Valor\n08/09/2026;PADARIA;-45,90\n10/09/2026;SALARIO;3.500,00\n";
  const r = await p.evaluate((txt) => {
    const { rows } = parseCSVRows(txt); const { cols, header } = guessCols(rows);
    return { header, cols, linhas: rows.slice(1).map((x) => ({ d: parseDataBR(x[cols.date]), v: parseValorBR(x[cols.amount]) })) };
  }, csv);
  ok(r.header, "cabeçalho detectado");
  igual(r.linhas[0], { d: "2026-09-08", v: -45.9 }, "linha 1");
  igual(r.linhas[1], { d: "2026-09-10", v: 3500 }, "linha 2 com milhar");
});

teste("fechamento de mês trava alterações", async (p) => {
  const r = await p.evaluate(async () => {
    const m = monthKey(TODAY());
    await dbPut("closes", { id: m, closedAt: "" }); await loadAll();
    const travado = isClosed(TODAY());
    await dbDel("closes", m); await loadAll();
    return { travado, destravado: !isClosed(TODAY()) };
  });
  ok(r.travado, "mês fechado é reconhecido");
  ok(r.destravado, "reabrir libera");
});

teste("desfazer: exclusão em lote e baixa voltam ao estado anterior", async (p) => {
  const r = await p.evaluate(async () => {
    const antes = S.data.finance.length;
    const ids = S.data.finance.slice(0, 3).map((f) => f.id);
    await act("lote", async () => { for (const i of ids) await dbDel("finance", i); });
    await loadAll();
    const meio = S.data.finance.length;
    await undoLast();
    return { antes, meio, depois: S.data.finance.length };
  });
  igual(r.meio, r.antes - 3, "excluiu 3");
  igual(r.depois, r.antes, "desfazer restaurou");
});

teste("lixeira: excluir é reversível e o desfazer sobrevive ao reload", async (p) => {
  const r = await p.evaluate(async () => {
    const f = S.data.finance[0];
    const antes = S.data.finance.length, lixoAntes = trashCount();
    await act("excluir teste", () => dbDel("finance", f.id));
    await loadAll();
    const vivo = S.data.finance.length, naLixeira = (S.trash.finance || []).some((x) => x.id === f.id);
    const persistido = (await dbAll("undo")).length;
    const auditado = (await dbAll("audit")).some((a) => a.recId === f.id && a.kind === "excluiu");
    await act("restaurar teste", () => dbPut("finance", Object.assign({}, S.trash.finance.find((x) => x.id === f.id), { deletedAt: "" })));
    await loadAll();
    return { antes, vivo, naLixeira, lixoAntes, persistido, auditado, voltou: S.data.finance.length };
  });
  igual(r.vivo, r.antes - 1, "some da lista viva");
  ok(r.naLixeira, "vai para a lixeira");
  ok(r.persistido > 0, "transação de desfazer gravada no banco");
  ok(r.auditado, "alteração registrada na auditoria");
  igual(r.voltou, r.antes, "restaurar traz de volta");
  const dep = await p.evaluate(async () => { await loadUndo(); return UNDO.length; });
  ok(dep > 0, "pilha de desfazer recarregada do banco: " + dep);
});


teste("formulários de recorrente, meta e categoria salvam e excluem", async (p) => {
  /* regressão: blocos duplicados faziam saveForm/doDelete quebrarem nesses tipos */
  const r = await p.evaluate(async () => {
    const out = {};
    const salvar = async (tipo, preencher) => {
      openForm(tipo, null, {});
      await new Promise((r2) => setTimeout(r2, 120));
      preencher();
      const frm = document.querySelector("#frm");
      await saveForm(new FormData(frm), tipo, "");
      closeModal();
      await loadAll();
    };
    await salvar("rec", () => {
      MD().querySelector('[name="desc"]').value = "Internet fibra";
      MD().querySelector('[name="amount"]').value = "129.9";
    });
    out.rec = !!S.data.recur.find((x) => x.desc === "Internet fibra");
    await salvar("goal", () => {
      MD().querySelector('[name="name"]').value = "Reserva do notebook";
      MD().querySelector('[name="target"]').value = "6000";
    });
    out.goal = !!S.data.goals.find((x) => x.name === "Reserva do notebook");
    await salvar("cat", () => { MD().querySelector('[name="name"]').value = "Pets"; });
    out.cat = !!S.data.cats.find((x) => x.name === "Pets");
    /* e agora excluir cada um pelo caminho real */
    for (const [tipo, achar] of [["rec", () => S.data.recur.find((x) => x.desc === "Internet fibra")],
      ["goal", () => S.data.goals.find((x) => x.name === "Reserva do notebook")],
      ["cat", () => S.data.cats.find((x) => x.name === "Pets")]]) {
      const alvo = achar();
      await act("excluir", () => doDelete(TYPES[tipo][2], [alvo.id], tipo));
      await loadAll();
      out["del_" + tipo] = !achar();
    }
    return out;
  });
  ok(r.rec, "recorrente criada pelo formulário");
  ok(r.goal, "meta criada pelo formulário");
  ok(r.cat, "categoria criada pelo formulário");
  ok(r.del_rec && r.del_goal && r.del_cat, "os três excluem sem erro");
});

teste("recorrência avançada: quinzenal, última sexta e a cada 2 meses", async (p) => {
  const r = await p.evaluate(async () => {
    const acc = cashAccounts()[0].id, m = monthKey(TODAY());
    const base = { kind: "despesa", amount: 100, mode: "fixa", cat: "Outros", accountId: acc, startMonth: m, endMonth: "", active: true };
    await dbPut("recur", Object.assign({ id: "t-q", desc: "Q", freq: "quinzenal", regra: { tipo: "dia", dia: 2 } }, base));
    await dbPut("recur", Object.assign({ id: "t-s", desc: "S", freq: "mensal", regra: { tipo: "semana", n: -1, wd: 5 } }, base));
    await dbPut("recur", Object.assign({ id: "t-b", desc: "B", freq: "mensal", every: 2, regra: { tipo: "ultimo" } }, base));
    await loadAll();
    const ate = addMonths(monthKey(TODAY()) + "-01", 2).slice(0, 7) + "-28";
    const o = {
      q: ocorrenciasRecur(S.data.recur.find((x) => x.id === "t-q"), ate).slice(0, 3),
      s: ocorrenciasRecur(S.data.recur.find((x) => x.id === "t-s"), ate),
      b: ocorrenciasRecur(S.data.recur.find((x) => x.id === "t-b"), ate),
    };
    const antes = S.data.finance.length;
    await runRecurrences();
    const depois = S.data.finance.length;
    const denovo = await runRecurrences();
    for (const i of ["t-q", "t-s", "t-b"]) await dbDelHard("recur", i);
    await loadAll();
    return Object.assign(o, { gerou: depois - antes, denovo: denovo });
  });
  igual(r.q.map((d) => d.slice(8)), ["02", "16", "30"], "quinzenal a cada 14 dias");
  igual(r.s[0], ultimaSextaDoMes(), "última sexta do mês corrente");
  igual(r.b.length, 2, "a cada 2 meses gera metade das ocorrências no horizonte");
  ok(r.gerou > 0, "gerou lançamentos: " + r.gerou);
  igual(r.denovo, 0, "não duplica na segunda passada (occKey)");
});

teste("cartão: parcelamento da fatura e compra internacional com IOF", async (p) => {
  const r = await p.evaluate(async () => {
    const inv = allInvoices()[0], total = inv.total;
    const gid = uid(), n = 4, entrada = 768.8, i = 0.02;
    const saldo = total - entrada, parcela = Math.round(((saldo * i) / (1 - Math.pow(1 + i, -n))) * 100) / 100;
    await dbPut("invoices", { id: inv.key, cardId: inv.card.id, dueDate: inv.dueDate, closeDate: inv.closeDate, amount: entrada, paidAt: inv.dueDate, accountId: inv.card.payAccountId, parcelado: { n: n, parcela: parcela, groupId: gid } });
    for (let k = 1; k <= n; k++) await dbPut("finance", { id: uid(), kind: "despesa", desc: "Parcelamento fatura", amount: parcela, due: addMonths(inv.closeDate, k), cat: "Cartão de crédito", accountId: inv.card.id, account: inv.card.name, paidAt: "", interest: 0, discount: 0, seq: k, total: n, groupId: gid });
    await loadAll();
    const pago = S.data.invoices.find((x) => x.id === inv.key);
    const parcelas = S.data.finance.filter((f) => f.groupId === gid);
    const proxFatura = cardInvoices(inv.card).find((x) => x.dueDate === addMonths(inv.dueDate, 1));
    return {
      total: total, entrada: pago.amount, n: parcelas.length, parcela: parcelas[0].amount,
      custo: Math.round((entrada + parcela * n - total) * 100) / 100,
      caiuNaProxima: !!proxFatura && proxFatura.items.some((x) => x.groupId === gid),
      iof: Math.round(100 * 5.4 * (1 + 3.5 / 100) * 100) / 100,
    };
  });
  perto(r.entrada, 768.8, "entrada vira o pagamento da fatura");
  igual(r.n, 4, "quatro parcelas criadas");
  ok(r.custo > 0, "juros do parcelamento aparecem como custo: " + r.custo);
  ok(r.caiuNaProxima, "a primeira parcela cai na fatura seguinte");
  perto(r.iof, 558.9, "100 USD × 5,40 + IOF 3,5% = R$ 558,90");
});

teste("cofre: grava cifrado, exige a senha e volta ao normal ao desligar", async (p) => {
  const r = await p.evaluate(async () => {
    const antes = S.data.finance.length, exemplo = S.data.finance[0].desc;
    LS_SET("ap-lastbackup", TODAY());
    await vaultAplicar(true, "senha-do-cofre-1");
    const cru = await new Promise((res) => { const q = _db.transaction("finance").objectStore("finance").getAll(); q.onsuccess = () => res(q.result); });
    const cifrados = cru.filter((x) => x.__enc).length;
    const vazou = JSON.stringify(cru).includes(exemplo);
    const senhaErrada = !(await vaultAbrir("errada"));
    const senhaCerta = await vaultAbrir("senha-do-cofre-1");
    await vaultAplicar(false);
    const cru2 = await new Promise((res) => { const q = _db.transaction("finance").objectStore("finance").getAll(); q.onsuccess = () => res(q.result); });
    return { antes: antes, depois: S.data.finance.length, cifrados: cifrados, total: cru.length, vazou: vazou, senhaErrada: senhaErrada, senhaCerta: senhaCerta, aindaCifrado: cru2.filter((x) => x.__enc).length };
  });
  igual(r.cifrados, r.total, "todos os registros ficam cifrados");
  ok(!r.vazou, "nenhum texto legível sobra no banco");
  ok(r.senhaErrada, "senha errada é recusada");
  ok(r.senhaCerta, "senha certa abre");
  igual(r.depois, r.antes, "nada se perde no caminho");
  igual(r.aindaCifrado, 0, "desligar devolve os dados em claro");
});

teste("sincronização: mescla por registro e propaga exclusões", async (p) => {
  const r = await p.evaluate(() => {
    const local = { finance: [{ id: "a", desc: "local novo", updatedAt: "2026-09-08T10:00:00Z" }, { id: "b", desc: "só local", updatedAt: "2026-09-01T00:00:00Z" }] };
    const remoto = { finance: [{ id: "a", desc: "remoto velho", updatedAt: "2026-09-07T10:00:00Z" }, { id: "c", desc: "só remoto", updatedAt: "2026-09-02T00:00:00Z" }, { id: "d", desc: "apagado lá", updatedAt: "2026-09-09T00:00:00Z", deletedAt: "2026-09-09T00:00:00Z" }] };
    const m = syncMesclar(local, remoto);
    const f = m.dados.finance;
    return { n: f.length, a: f.find((x) => x.id === "a").desc, b: !!f.find((x) => x.id === "b"), c: !!f.find((x) => x.id === "c"), d: !!(f.find((x) => x.id === "d") || {}).deletedAt, resumo: m.resumo };
  });
  igual(r.n, 4, "união dos dois lados");
  igual(r.a, "local novo", "vence o updatedAt mais recente");
  ok(r.b && r.c, "registros exclusivos de cada lado sobrevivem");
  ok(r.d, "exclusão feita no outro aparelho chega como item na lixeira");
  igual(r.resumo, { entrando: 2, saindo: 1, iguais: 0 }, "resumo da mesclagem");
});

teste("anexos: valem para lançamento, compromisso e tarefa", async (p) => {
  const r = await p.evaluate(async () => {
    const f = S.data.finance[0], e = S.data.events[0], t = S.data.tasks[0];
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
    for (const [dono, tipo] of [[f.id, "fin"], [e.id, "event"], [t.id, "task"]])
      await dbPut("files", { id: "att-" + tipo, ownerId: dono, ownerType: tipo, name: tipo + ".png", type: "image/png", size: 1024, data: png });
    await loadAll();
    const out = { fin: filesOf(f.id).length, ev: filesOf(e.id).length, tk: filesOf(t.id).length, bytes: anexosBytes() };
    for (const tipo of ["fin", "event", "task"]) await dbDelHard("files", "att-" + tipo);
    await loadAll();
    return out;
  });
  igual([r.fin, r.ev, r.tk], [1, 1, 1], "um anexo em cada tipo de item");
  ok(r.bytes >= 3072, "o total ocupado é contabilizado");
});

teste("simulador: projeta cenário sem gravar nada", async (p) => {
  const r = await p.evaluate(() => {
    const antes = S.data.finance.length;
    S.sim.itens = [{ id: "s1", desc: "Financiamento", amount: 1200, kind: "despesa", due: addDays(TODAY(), 15), meses: 12 }];
    const base = projection(180), com = projection(180, true);
    const dif = Math.round((com[com.length - 1].bal - base[base.length - 1].bal) * 100) / 100;
    S.sim.itens = [];
    return { dif: dif, gravou: S.data.finance.length - antes };
  });
  perto(r.dif, -7200, "seis parcelas de 1.200 dentro de 180 dias");
  igual(r.gravou, 0, "nada foi gravado no banco");
});

teste("listas longas são cortadas para não travar a tela", async (p) => {
  const r = await p.evaluate(async () => {
    const acc = cashAccounts()[0].id;
    for (let i = 0; i < 400; i++) await dbPut("finance", { id: "big" + i, kind: "despesa", desc: "Carga " + i, amount: 10, due: addDays(TODAY(), i % 60), cat: "Outros", accountId: acc, paidAt: "", interest: 0, discount: 0 });
    await loadAll();
    S.view = "financeiro"; S.fin = Object.assign({}, S.fin, { tab: "lanc", period: "tudo", text: "Carga" });
    S.limites = {};
    const t0 = performance.now();
    render();
    const ms = performance.now() - t0;
    const linhas = document.querySelectorAll("#main .row").length;
    const temBotao = !!document.querySelector("#maislanc");
    document.querySelector("#maislanc").click();
    await new Promise((r2) => setTimeout(r2, 200));
    const depois = document.querySelectorAll("#main .row").length;
    for (let i = 0; i < 400; i++) await dbDelHard("finance", "big" + i);
    S.fin.text = ""; S.limites = {};
    await loadAll();
    return { ms: Math.round(ms), linhas: linhas, temBotao: temBotao, depois: depois };
  });
  ok(r.linhas <= 160, "renderiza no máximo ~150 linhas de uma vez (veio " + r.linhas + ")");
  ok(r.temBotao, "oferece carregar mais");
  ok(r.depois > r.linhas, "carregar mais aumenta a lista: " + r.depois);
  ok(r.ms < 1500, "render da lista grande em " + r.ms + " ms");
});

teste("impressão: esconde a interface e mostra o cabeçalho do relatório", async (p) => {
  await p.evaluate(() => setView("fechamento"));
  await p.waitForTimeout(400);
  await p.emulateMedia({ media: "print" });
  const r = await p.evaluate(() => {
    const vis = (sel) => { const el = document.querySelector(sel); return !!el && getComputedStyle(el).display !== "none"; };
    return { cabecalho: vis(".printhead"), header: vis("header"), aside: vis("aside"), botao: vis(".btn"), cards: document.querySelectorAll(".card").length };
  });
  await p.emulateMedia({ media: "screen" });
  ok(r.cabecalho, "cabeçalho de impressão aparece");
  ok(!r.header && !r.aside && !r.botao, "barra, menu lateral e botões somem");
  ok(r.cards >= 2, "o conteúdo do relatório continua lá");
});

teste("acessibilidade: rótulos, foco e navegação por teclado", async (p) => {
  await p.evaluate(() => setView("mes"));
  await p.waitForTimeout(300);
  const r = await p.evaluate(() => ({
    semRotulo: [...document.querySelectorAll("button")].filter((b) => !b.getAttribute("aria-label") && !b.textContent.trim()).length,
    celulas: document.querySelectorAll('.mcell[tabindex="0"]').length,
    skip: !!document.querySelector(".skip"),
    dialog: document.querySelector("#modal").getAttribute("role"),
    aoVivo: !!document.querySelector('[aria-live="polite"]'),
  }));
  igual(r.semRotulo, 0, "nenhum botão sem rótulo acessível");
  ok(r.celulas > 30, "células do mês focáveis");
  ok(r.skip, "link para pular ao conteúdo");
  igual(r.dialog, "dialog", "modal anunciado como diálogo");
  ok(r.aoVivo, "há região aria-live para os avisos");
  await p.evaluate(() => document.querySelector(".mcell[data-day]").focus());
  await p.keyboard.press("ArrowRight");
  await p.keyboard.press("ArrowDown");
  const dia = await p.evaluate(() => document.activeElement.dataset.day);
  ok(!!dia, "setas movem o foco pela grade");
  await p.keyboard.press("Enter");
  await p.waitForTimeout(300);
  igual(await p.evaluate(() => S.view), "dia", "Enter abre o dia");
  igual(await p.evaluate(() => S.sel), dia, "abre exatamente o dia focado");
  await p.evaluate(() => { setView("mes"); openForm("event", null, { date: TODAY() }); });
  await p.waitForTimeout(300);
  for (let i = 0; i < 40; i++) await p.keyboard.press("Tab");
  ok(await p.evaluate(() => document.querySelector("#modal").contains(document.activeElement)), "o Tab não escapa do modal");
  await p.keyboard.press("Escape");
});

teste("semana: simultâneos lado a lado e arrastar move o compromisso", async (p) => {
  const r = await p.evaluate(async () => {
    const d = TODAY();
    await dbPut("events", { id: "w1", title: "A", date: d, start: "11:00", end: "12:00", allDay: false, cat: "", local: "", tripId: "", notes: "", remind: 0 });
    await dbPut("events", { id: "w2", title: "B", date: d, start: "11:15", end: "12:15", allDay: false, cat: "", local: "", tripId: "", notes: "", remind: 0 });
    await dbPut("events", { id: "w3", title: "C", date: d, start: "16:00", end: "17:00", allDay: false, cat: "", local: "", tripId: "", notes: "", remind: 0 });
    await loadAll();
    S.anchor = d; setView("semana");
    await new Promise((r2) => setTimeout(r2, 300));
    const cx = (id) => document.querySelector('.wkev[data-drag="events:' + id + '"]').getBoundingClientRect();
    return { a: cx("w1"), b: cx("w2"), c: cx("w3") };
  });
  ok(Math.abs(r.a.left - r.b.left) > 10, "os dois simultâneos ficam em colunas diferentes");
  ok(r.a.width < r.c.width * 0.8, "quem divide o horário ocupa menos largura");
  const mov = await p.evaluate(async () => {
    const antes = S.data.events.find((x) => x.id === "w3");
    const orig = { d: antes.date, s: antes.start };
    await act("mover", () => dbPut("events", Object.assign({}, antes, { date: addDays(antes.date, 1), start: "09:00", end: "10:00" })));
    await loadAll();
    const dep = S.data.events.find((x) => x.id === "w3");
    for (const i of ["w1", "w2", "w3"]) await dbDelHard("events", i);
    await loadAll();
    return { orig: orig, dep: { d: dep.date, s: dep.start } };
  });
  ok(mov.dep.d !== mov.orig.d && mov.dep.s === "09:00", "mover altera dia e horário");
});

teste("subtarefas ficam guardadas na tarefa", async (p) => {
  const r = await p.evaluate(async () => {
    const t = S.data.tasks[0];
    openForm("task", t.id);
    await new Promise((r2) => setTimeout(r2, 150));
    MD().querySelector("#subnovo").value = "Levar documentos"; MD().querySelector("#subadd").click();
    MD().querySelector("#subnovo").value = "Conferir valores"; MD().querySelector("#subadd").click();
    MD().querySelector('[data-sub="0"]').click();
    await new Promise((r2) => setTimeout(r2, 120));
    await saveForm(new FormData(document.querySelector("#frm")), "task", t.id);
    closeModal(); await loadAll();
    const nt = S.data.tasks.find((x) => x.id === t.id);
    return { n: (nt.subs || []).length, feitos: (nt.subs || []).filter((x) => x.done).length };
  });
  igual(r.n, 2, "duas subtarefas");
  igual(r.feitos, 1, "uma marcada como feita");
});

teste("entrada rápida: interpreta valor, data, conta e categoria", async (p) => {
  const r = await p.evaluate(() => ({
    luz: parseQuick("luz 246,90 dia 12 no cartão"),
    freela: parseQuick("recebi 1500 freela amanhã"),
    reuniao: parseQuick("reunião com diretoria amanhã 14h"),
    tarefa: parseQuick("tarefa: revisar orçamento"),
    aluguel: parseQuick("aluguel 1800 dia 5"),
  }));
  igual(r.luz.type, "fin", "luz vira lançamento");
  perto(r.luz.amount, 246.9, "valor com vírgula");
  ok(r.luz.due.endsWith("-12"), "dia 12");
  ok(isNaN(0) || r.luz.accountId, "conta identificada pelo texto 'cartão'");
  igual(r.freela.kind, "receita", "'recebi' vira entrada");
  igual(r.freela.cat, "Freelance / PJ", "categoria inferida");
  igual(r.reuniao.type, "event", "com hora vira compromisso");
  igual(r.reuniao.start, "14:00", "hora 14h");
  igual(r.tarefa.type, "task", "prefixo tarefa:");
  igual(r.aluguel.cat, "Aluguel / prestação", "categoria por palavra parcial");
});

teste("agenda: conflito de horário e ICS ida e volta", async (p) => {
  const r = await p.evaluate(async () => {
    const d = TODAY();
    await dbPut("events", { id: "e1", title: "A", date: d, start: "09:00", end: "10:00", allDay: false, cat: "", local: "", tripId: "", notes: "", remind: 0, createdAt: "" });
    await dbPut("events", { id: "e2", title: "B", date: d, start: "09:30", end: "10:30", allDay: false, cat: "", local: "", tripId: "", notes: "", remind: 0, createdAt: "" });
    await dbPut("events", { id: "e3", title: "C", date: d, start: "18:00", end: "19:00", allDay: false, cat: "", local: "", tripId: "", notes: "", remind: 0, createdAt: "" });
    await loadAll();
    const c = conflitos(d);
    const ics = ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:z@t", "DTSTART:20260910T143000", "SUMMARY:" + icsEsc("Almoço; com, vírgula"), "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const volta = parseICS(ics)[0];
    for (const i of ["e1", "e2", "e3"]) await dbDel("events", i);
    await loadAll();
    return { conf: c.has("e1") && c.has("e2"), semConf: !c.has("e3"), volta };
  });
  ok(r.conf, "09:00–10:00 e 09:30–10:30 conflitam");
  ok(r.semConf, "18:00 não conflita");
  igual(r.volta.date, "2026-09-10", "data do ICS");
  igual(r.volta.start, "14:30", "hora do ICS");
  igual(r.volta.title, "Almoço; com, vírgula", "escape de ; e , sobrevive");
});

teste("integração: concluir tarefa dá baixa no lançamento", async (p) => {
  const r = await p.evaluate(async () => {
    const f = S.data.finance.find((x) => !x.paidAt && x.kind === "despesa" && !isCard(accById(x.accountId)));
    await dbPut("tasks", { id: "tk-int", title: "Pagar", date: f.due, prio: 3, cat: "", tripId: "", done: false, notes: "", finId: f.id, createdAt: "" });
    await loadAll();
    S.tasksF.show = "todas"; setView("tarefas");
    document.querySelector('[data-toggle="tk-int"]').click();
    await new Promise((r2) => setTimeout(r2, 600));
    return { tarefa: S.data.tasks.find((t) => t.id === "tk-int").done, lanc: !!S.data.finance.find((x) => x.id === f.id).paidAt };
  });
  ok(r.tarefa, "tarefa concluída");
  ok(r.lanc, "lançamento vinculado foi baixado");
});

teste("viagem: checklist não duplica", async (p) => {
  const r = await p.evaluate(async () => {
    const t = S.data.trips[0];
    await gerarChecklist(t.id); await gerarChecklist(t.id);
    return S.data.tasks.filter((k) => k.tripId === t.id && CHECKLIST_VIAGEM.some((c) => c[0] === k.title)).length;
  });
  igual(r, 7, "sete tarefas, sem repetir na segunda chamada");
});

teste("backup: cifra, decifra e valida o arquivo", async (p) => {
  const r = await p.evaluate(async () => {
    const obj = await cifra(JSON.stringify({ app: "agendaplus", data: { finance: [{ id: "a", desc: "segredo" }] } }), "senha-forte-1");
    const txt = await decifra(obj, "senha-forte-1");
    let rejeitou = false; try { await decifra(obj, "errada"); } catch { rejeitou = true; }
    return {
      cifrado: obj.enc, volta: JSON.parse(txt).data.finance[0].desc, rejeitou,
      bom: validaBackup({ data: { finance: [{ id: "a" }, { semId: 1 }], lixo: [1] } }),
      ruim: validaBackup({ nada: 1 }),
    };
  });
  igual(r.cifrado, "AES-GCM-PBKDF2", "algoritmo");
  igual(r.volta, "segredo", "decifra corretamente");
  ok(r.rejeitou, "senha errada é rejeitada");
  ok(r.bom.ok && r.bom.total === 1 && r.bom.problemas.length === 2, "valida e reporta problemas");
  ok(!r.ruim.ok, "arquivo sem registros é recusado");
});

teste("PIN: hash confere e tela de bloqueio aparece no reload", async (p) => {
  await p.evaluate(async () => LS_SET("ap-pin", await sha256("1234|agendaplus")));
  await p.reload({ waitUntil: "load" });
  await p.waitForTimeout(1200);
  ok(await p.isVisible("#lockscreen"), "tela de bloqueio exibida");
  await p.fill("#frmpin input", "9999"); await p.click("#frmpin button"); await p.waitForTimeout(300);
  ok(await p.isVisible("#lockscreen"), "PIN errado não libera");
  await p.fill("#frmpin input", "1234"); await p.click("#frmpin button"); await p.waitForTimeout(400);
  ok(!(await p.isVisible("#lockscreen")), "PIN certo libera");
  await p.evaluate(() => { try { localStorage.removeItem("ap-pin"); } catch { } });
});

teste("PWA: service worker registra e o app abre offline", async (p, ctx) => {
  await p.waitForTimeout(800);
  ok(await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!r; }), "service worker registrado");
  await ctx.setOffline(true);
  await p.reload({ waitUntil: "load" });
  await p.waitForTimeout(1200);
  ok(await p.evaluate(() => document.querySelector("#main").innerHTML.length > 100), "app renderiza offline");
  ok(await p.evaluate(() => S.data.finance.length > 10), "dados continuam disponíveis offline");
  await ctx.setOffline(false);
});

teste("fallback: sem IndexedDB o app usa localStorage e persiste", async (p, ctx, url, browser) => {
  const c2 = await browser.newContext();
  await c2.addInitScript(() => { Object.defineProperty(window, "indexedDB", { get() { return { open() { throw new Error("bloqueado"); } }; } }); });
  const p2 = await c2.newPage();
  await p2.goto(url + "/index.html"); await p2.waitForTimeout(800);
  igual(await p2.evaluate(() => BACKEND), "ls", "cai para localStorage");
  await p2.evaluate(() => seedDemo());
  await p2.waitForFunction(() => S.data.finance.length > 10, null, { timeout: 15000 });
  const antes = await p2.evaluate(() => S.data.finance.length);
  await p2.reload(); await p2.waitForTimeout(1000);
  igual(await p2.evaluate(() => S.data.finance.length), antes, "dados sobrevivem ao reload");
  await c2.close();
});

teste("conta em moeda estrangeira: cotação entra no saldo em reais", async (p) => {
  const r = await p.evaluate(async () => {
    const antes = balanceAt(TODAY(), true);
    await dbPut("accounts", {
      id: "t-usd", name: "Currency", type: "moeda", currency: "USD", icon: "💱", color: "#13a06a",
      opening: 200, openingDate: TODAY(), fxRate: 0, closeDay: 0, dueDay: 0, limit: 0, payAccountId: "", notes: ""
    });
    await loadAll();
    const semCotacao = { total: balanceAt(TODAY(), true), falta: fxFaltando() };
    /* cotação baixada tem prioridade sobre a manual */
    FX = { rates: { USD: 5 }, at: new Date().toISOString(), src: "teste" };
    const comCotacao = balanceAt(TODAY(), true);
    const texto = moneyC(200, "USD");
    FX = { rates: {}, at: "", src: "" };
    await dbPut("accounts", Object.assign({}, accById("t-usd"), { fxRate: 4 }));
    await loadAll();
    const comManual = balanceAt(TODAY(), true);
    await dbDelHard("accounts", "t-usd"); await loadAll();
    return { antes, semCotacao, comCotacao, comManual, texto, fim: balanceAt(TODAY(), true) };
  });
  igual(r.semCotacao.falta, ["USD"], "sem cotação a moeda é apontada como faltante");
  perto(r.semCotacao.total, r.antes, "sem cotação a conta fica fora do total, não entra errada");
  perto(r.comCotacao, r.antes + 1000, "US$ 200 a R$ 5,00 entram como R$ 1.000");
  perto(r.comManual, r.antes + 800, "sem cotação baixada vale a taxa manual da conta");
  ok(/200/.test(r.texto) && !/R\$/.test(r.texto), "valor é formatado na moeda da conta: " + r.texto);
  perto(r.fim, r.antes, "estado volta ao normal");
});

teste("transferência entre moedas diferentes credita o valor recebido", async (p) => {
  const r = await p.evaluate(async () => {
    const de = cashAccounts().find((a) => a.type === "corrente");
    await dbPut("accounts", {
      id: "t-usd2", name: "Wise", type: "corrente", currency: "USD", icon: "🌐", color: "#2d7a4f",
      opening: 0, openingDate: TODAY(), fxRate: 5, closeDay: 0, dueDay: 0, limit: 0, payAccountId: "", notes: ""
    });
    await loadAll();
    const b0 = balanceByAccount(TODAY());
    await dbPut("finance", {
      id: "t-tr2", kind: "transf", desc: "Compra de dólar", amount: 1000, toAmount: 180, due: TODAY(),
      cat: "", accountId: de.id, account: de.name, toAccountId: "t-usd2", tripId: "",
      paidAt: TODAY(), paidAmount: 1000, interest: 0, discount: 0, myShare: 100, notes: "", createdAt: ""
    });
    await loadAll();
    const b1 = balanceByAccount(TODAY());
    const st = rangeStats("0000-01-01", "9999-12-31");
    await dbDelHard("finance", "t-tr2"); await dbDelHard("accounts", "t-usd2"); await loadAll();
    return { saiu: b1[de.id] - b0[de.id], entrou: b1["t-usd2"] - (b0["t-usd2"] || 0), receita: st.inn };
  });
  perto(r.saiu, -1000, "saem R$ 1.000 da conta de origem");
  perto(r.entrou, 180, "entram US$ 180 na conta destino, não R$ 1.000");
});

teste("olhinho esconde os valores de uma conta só", async (p) => {
  const r = await p.evaluate(() => {
    S.hide = {}; hideSave();
    S.view = "financeiro"; S.fin.tab = "contas"; render();
    const a = cashAccounts()[0];
    const antes = document.querySelector("#main").innerHTML;
    hideToggle(a.id); render();
    const depois = document.querySelector("#main").innerHTML;
    S.hide = { all: 1 }; render();
    const tudo = (document.querySelector("#main").innerHTML.match(/class="blur"/g) || []).length;
    S.hide = {}; hideSave(); render();
    return {
      temOlho: /data-eye="/.test(antes),
      blurAntes: (antes.match(/class="blur"/g) || []).length,
      blurDepois: (depois.match(/class="blur"/g) || []).length,
      tudo: tudo,
      voltou: (document.querySelector("#main").innerHTML.match(/class="blur"/g) || []).length
    };
  });
  ok(r.temOlho, "cada conta e cartão tem o botão de ocultar");
  igual(r.blurAntes, 0, "começa mostrando os valores");
  ok(r.blurDepois > 0, "ocultar uma conta esconde os valores dela");
  ok(r.tudo > r.blurDepois, "ocultar tudo esconde também os totais");
  igual(r.voltou, 0, "mostrar de volta funciona");
});

teste("detalhe do cartão: fatura anterior, atual, próxima e limite", async (p) => {
  const r = await p.evaluate(async () => {
    const c = cards()[0];
    await dbPut("accounts", Object.assign({}, c, { limit: 10000 }));
    await loadAll();
    const res = cartaoResumo(accById(c.id));
    showCard(c.id);
    const txt = document.querySelector("#modal").textContent;
    const fat = document.querySelectorAll("#modal .fatbox").length;
    closeModal();
    return {
      temAtual: !!res.atual, temProxima: !!res.proxima, futuras: res.futuras.length,
      futurasTot: res.futurasTot, lim: res.lim, used: res.used, livre: res.livre, fat: fat,
      mostra: ["Fatura anterior", "Fatura atual", "Próxima fatura", "Limite usado", "Limite disponível"].every((s) => txt.includes(s))
    };
  });
  igual(r.fat, 3, "três blocos de fatura: anterior, atual e próxima");
  ok(r.mostra, "o detalhe mostra todos os rótulos pedidos");
  ok(r.temAtual && r.temProxima, "identifica a fatura atual e a próxima");
  ok(r.futuras > 0 && r.futurasTot > 0, "soma os lançamentos futuros: " + r.futurasTot);
  perto(r.livre, r.lim - r.used, "limite disponível = limite − usado");
});

teste("card da conta mostra saldo, a sair e a entrar no mês", async (p) => {
  const r = await p.evaluate(() => {
    const a = cashAccounts().find((x) => x.type === "corrente");
    const f = monthFlow(a.id, monthKey(TODAY()));
    S.view = "financeiro"; S.fin.tab = "contas"; render();
    const html = document.querySelector("#main").innerHTML;
    return {
      f: f, temIcone: /class="accic"/.test(html),
      temSair: /A sair ainda neste mês/.test(html), temEntrar: /A entrar ainda neste mês/.test(html),
      temTransf: /data-transf="/.test(html), temDet: /data-carddet="/.test(html)
    };
  });
  ok(r.temIcone, "a conta aparece com ícone");
  ok(r.temSair && r.temEntrar, "mostra o que sai e o que entra no mês");
  ok(r.f.pendOut > 0, "há valor previsto para sair: " + r.f.pendOut);
  ok(r.temTransf, "botão de transferir em cada conta");
  ok(r.temDet, "cartão abre o detalhe ao clicar");
});

teste("configurações: contas, cartões, categorias e moedas", async (p) => {
  const r = await p.evaluate(() => {
    const out = {};
    setView("config");
    S.cfg = "contas"; render();
    out.contas = /data-preset="/.test(document.querySelector("#main").innerHTML);
    S.cfg = "cartoes"; render();
    out.cartoes = /data-cpreset="/.test(document.querySelector("#main").innerHTML);
    S.cfg = "cats"; render();
    out.cats = /data-newcat="/.test(document.querySelector("#main").innerHTML);
    S.cfg = "moedas"; render();
    out.moedas = document.querySelector("#main").textContent.includes("Atualizar cotações");
    S.cfg = "app"; render();
    out.app = document.querySelector("#main").textContent.includes("Exportar backup");
    out.titulo = document.querySelector("#period").textContent;
    out.presets = ACC_PRESETS.map((x) => x[0]);
    S.cfg = "contas"; setView("financeiro");
    return out;
  });
  ok(r.contas && r.cartoes && r.cats && r.moedas && r.app, "as cinco abas de Configurações renderizam");
  igual(r.titulo, "Configurações", "título da tela");
  igual(r.presets, ["Banco Inter", "Itaú", "Nubank", "Wise", "Carteira", "BOB", "FGTS", "Currency"], "modelos rápidos de conta pedidos pelo Felipe");
});

teste("transferência pela tela: formulário grava e não vira despesa", async (p) => {
  const r = await p.evaluate(async () => {
    const de = cashAccounts().find((a) => a.type === "corrente");
    const para = cashAccounts().find((a) => a.type === "poupanca");
    const b0 = balanceByAccount(TODAY());
    openTransfer(de.id, para.id);
    const frm = document.querySelector("#frmtr");
    frm.de.value = de.id; frm.para.value = para.id;
    frm.valor.value = "250"; frm.data.value = TODAY(); frm.desc.value = "Teste transferência";
    frm.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    await new Promise((r2) => setTimeout(r2, 600));
    const nova = S.data.finance.find((f) => f.desc === "Teste transferência");
    const b1 = balanceByAccount(TODAY());
    const st = rangeStats("0000-01-01", "9999-12-31");
    const res = { criou: !!nova, kind: nova && nova.kind, saiu: b1[de.id] - b0[de.id], entrou: b1[para.id] - b0[para.id], out: st.out };
    if (nova) await dbDelHard("finance", nova.id);
    await loadAll();
    return res;
  });
  ok(r.criou, "a transferência foi gravada");
  igual(r.kind, "transf", "gravada como transferência");
  perto(r.saiu, -250, "debita a origem"); perto(r.entrou, 250, "credita o destino");
});


teste("investimentos: preço médio, venda, proventos, caixa e patrimônio", async (p) => {
  const r = await p.evaluate(async () => {
    const cc = cashAccounts().find((a) => a.type === "corrente");
    const caixa0 = balanceAt(TODAY());
    const pat0 = patrimonio().total;
    await dbPut("assets", { id: "t-a", ticker: "TSTE3", name: "Teste", cls: "acao", currency: "BRL", src: "manual", manualPrice: 12, price: 0 });
    const op = (id, kind, date, qty, price, extra) => dbPut("invops", Object.assign({ id, createdAt: "2000-01-01T00:00:0" + id.slice(2) + "Z", assetId: "t-a", kind, date: TODAY(), qty, price, fees: 0, amount: 0, accountId: "", cash: 0, notes: "" }, extra || {}));
    await op("t-1", "compra", addDays(TODAY(), -3), 100, 10, { fees: 10, accountId: cc.id, cash: 1010 });
    await op("t-2", "compra", addDays(TODAY(), -2), 100, 12);
    await op("t-3", "venda", addDays(TODAY(), -1), 50, 15, { accountId: cc.id, cash: 750 });
    await op("t-4", "provento", TODAY(), 0, 0, { amount: 30, accountId: cc.id, cash: 30 });
    await loadAll();
    const ps = posicao(assetById("t-a"));
    const res = { qtd: ps.qtd, pm: ps.pm, realizado: ps.realizado, valor: ps.valor, prov: ps.proventos,
      dCaixa: balanceAt(TODAY()) - caixa0, dPat: patrimonio().total - pat0,
      quick: parseInvQuick("$tste3 venda 10 a 13,50"), provQ: parseInvQuick("$hglg11 provento 85,20"), cls: [adivinhaClasse("HGLG11"), adivinhaClasse("AAPL34"), adivinhaClasse("BTC"), adivinhaClasse("AAPL"), adivinhaClasse("PETR4")] };
    for (const id of ["t-1", "t-2", "t-3", "t-4"]) await dbDelHard("invops", id);
    await dbDelHard("assets", "t-a"); await loadAll();
    return res;
  });
  perto(r.qtd, 150, "quantidade depois da venda");
  perto(r.pm, 11.05, "preço médio com taxa (2210/200), mantido na venda");
  perto(r.realizado, 50 * 15 - 50 * 11.05, "resultado realizado da venda");
  perto(r.valor, 150 * 12, "valor pelo preço manual");
  perto(r.prov, 30, "proventos somados");
  perto(r.dCaixa, -1010 + 750 + 30, "operações com conta movimentam o caixa");
  perto(r.dPat, -1010 + 750 + 30 + 150 * 12, "patrimônio soma a posição");
  igual(r.quick.kind + " " + r.quick.ticker + " " + r.quick.qty + " " + r.quick.price, "venda TSTE3 10 13.5", "$ticker na entrada rápida");
  perto(r.provQ.amount, 85.2, "provento pela entrada rápida");
  igual(r.cls.join(","), "fii,bdr,cripto,exterior,acao", "classe pelo ticker");
});


teste("captura do banco: notificações, link e fila de revisão", async (p) => {
  const r = await p.evaluate(async () => {
    const q = (t) => { const x = parseBanco(t); return x ? [x.kind, x.amount, x.desc, x.metodo].join("|") : null; };
    const out = {
      compra: q("Compra aprovada no seu cartão final 1234 de R$ 45,90 em 12/12 às 10:30, em PADARIA PAO QUENTE."),
      pixIn: q("Você recebeu um Pix de R$ 250,00 de MARIA DA SILVA."),
      pixOut: q("Inter: Pix enviado de R$ 80,00 para João Souza"),
      salario: q("Seu salário de R$ 5.300,00 foi creditado na conta"),
      nada: q("Seu código de acesso é 123456"),
    };
    await dbPut("finance", { id: "t-rev", kind: "despesa", desc: "Teste revisão", amount: 10, due: TODAY(), cat: "Outros", accountId: cashAccounts()[0].id, revisar: true });
    await loadAll();
    out.fila = paraRevisar().some((f) => f.id === "t-rev");
    await dbDelHard("finance", "t-rev"); await loadAll();
    return out;
  });
  igual(r.compra, "despesa|45.9|Padaria Pao Quente|credito", "compra no cartão");
  igual(r.pixIn, "receita|250|Maria da Silva|pix", "Pix recebido");
  igual(r.pixOut, "despesa|80|João Souza|pix", "Pix enviado");
  igual(r.salario, "receita|5300|Salário|", "salário creditado");
  igual(r.nada, null, "texto sem valor em reais é ignorado");
  ok(r.fila, "lançamento com revisar:true entra na fila");
});


teste("painel: livre para gastar hoje", async (p) => {
  const r = await p.evaluate(() => { const L = livreParaGastar(); return { modo: L.modo, ok: isFinite(L.porDia) && L.restam >= 1, coerente: Math.abs(L.livreHoje - (L.porDia - L.gastoHoje)) < 0.01 || L.modo === "caixa" }; });
  ok(r.ok, "calcula valor por dia e dias restantes (modo " + r.modo + ")");
  ok(r.coerente, "livre hoje = valor por dia − gasto de hoje");
});


teste("recorrência: feriados nacionais, n-ésimo dia útil e ajuste de fim de semana", async (p) => {
  const r = await p.evaluate(() => ({
    pascoaSexta: feriado("2027-03-26"), carnaval: feriado("2027-02-09"), corpus: feriado("2027-05-27"),
    quintoUtil: dataPorRegra("2027-02", { tipo: "diautil", pos: 5 }),
    primeiroUtilNov: dataPorRegra("2026-11", { tipo: "diautil", pos: "primeiro" }),
    adia: dataPorRegra("2026-11", { tipo: "dia", dia: 15, ajuste: "depois" }),
    antecipa: dataPorRegra("2026-11", { tipo: "dia", dia: 15, ajuste: "antes" }),
    mantem: dataPorRegra("2026-11", { tipo: "dia", dia: 15 }),
  }));
  igual(r.pascoaSexta, "Sexta-feira Santa", "Sexta-feira Santa 2027");
  igual(r.carnaval, "Carnaval", "Carnaval 2027");
  igual(r.corpus, "Corpus Christi", "Corpus Christi 2027");
  igual(r.quintoUtil, "2027-02-05", "5º dia útil de fev/2027");
  igual(r.primeiroUtilNov, "2026-11-03", "1º dia útil de nov/2026 pula Finados");
  igual(r.adia, "2026-11-16", "dia 15 num domingo é adiado");
  igual(r.antecipa, "2026-11-13", "dia 15 num domingo é antecipado");
  igual(r.mantem, "2026-11-15", "sem ajuste mantém a data");
});

/* ============================ RUNNER ============================ */
const { srv, url } = await servidor();
/* Em máquinas onde o Chromium do Playwright já está instalado, basta launch().
   PLAYWRIGHT_CHROMIUM permite apontar para um binário específico. */
const exe = process.env.PLAYWRIGHT_CHROMIUM || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : null);
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
/* Sem internet nos testes: APIs externas (cotações) respondem vazio, sem erro no console. */
await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
const page = await ctx.newPage();
const erros = [];
page.on("pageerror", (e) => erros.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error") erros.push("console: " + m.text()); });
await page.goto(url + "/index.html");
await page.waitForTimeout(900);

let falhas = 0;
for (const t of testes) {
  atual = { checks: [], falhas: 0 };
  try { await t.fn(page, ctx, url, browser); }
  catch (e) { atual.checks.push({ ok: false, msg: "exceção: " + e.message }); atual.falhas++; }
  falhas += atual.falhas;
  console.log((atual.falhas ? "✗" : "✓") + " " + t.nome);
  for (const c of atual.checks) if (!c.ok) console.log("    ✗ " + c.msg);
}
if (erros.length) { falhas += erros.length; console.log("\n✗ erros de runtime:"); erros.forEach((e) => console.log("    " + e)); }

console.log("\n" + (falhas ? `${falhas} falha(s) em ${testes.length} testes` : `${testes.length} testes, tudo verde`));
await browser.close();
srv.close();
process.exit(falhas ? 1 : 0);
