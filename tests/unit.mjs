#!/usr/bin/env node
/* Agenda+ — testes unitários das funções puras.
   Carregam só os módulos necessários num sandbox, sem browser e sem banco:
   rodam em milissegundos e cobrem a parte da lógica que mais quebra em silêncio.
   Uso: npm run test:unit                                                      */

import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "src");

/* Sandbox com o mínimo que os módulos puros esperam encontrar. */
function carregar(modulos, estado) {
  const ctx = createContext({
    console, Intl, Date, Math, JSON, RegExp, String, Number, Array, Object, isNaN, parseFloat, parseInt,
    S: estado || { data: {}, trash: {}, sim: { on: false, itens: [] } },
    localStorage: { getItem: () => null, setItem: () => { } },
    window: {}, document: { createElement: () => ({ style: {} }) },
    toast: () => { }, render: () => { }, $: () => null,
  });
  for (const m of modulos) {
    /* const/let no topo do módulo viram var: no vm, só var e function ficam
       visíveis como propriedades do contexto. Declarações indentadas (dentro de
       funções) não são tocadas. */
    const código = readFileSync(join(SRC, m), "utf8")
      .replace(/^\s*"use strict";\s*$/m, "")
      .replace(/^(const|let) /gm, "var ");
    runInContext(código, ctx, { filename: m });
  }
  return ctx;
}

const testes = [];
const teste = (nome, fn) => testes.push({ nome, fn });
let atual = null;
const ok = (c, m) => { atual.push({ ok: !!c, m }); };
const igual = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} — esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`);
const perto = (a, b, m, t = 0.01) => ok(Math.abs(a - b) <= t, `${m} — esperado ~${b}, veio ${a}`);

const U = carregar(["02-utils.js"]);

teste("datas: navegação e limites de mês", () => {
  igual(U.addMonths("2026-01-31", 1), "2026-02-28", "31 de janeiro + 1 mês cai no fim de fevereiro");
  igual(U.addMonths("2028-01-31", 1), "2028-02-29", "ano bissexto");
  igual(U.addDays("2026-12-31", 1), "2027-01-01", "vira o ano");
  igual(U.startOfWeek("2026-09-09"), "2026-09-06", "semana começa no domingo");
  igual(U.monthKey("2026-09-09"), "2026-09", "chave do mês");
  igual(U.fmtBR("2026-09-09"), "09/09/2026", "formato brasileiro");
});

teste("moeda: formatação e abreviação", () => {
  ok(U.money(1234.5).includes("1.234,50"), "milhar e centavos em pt-BR");
  igual(U.moneyShort(1500), "1,5k", "abrevia milhar");
  igual(U.moneyShort(2500000), "2,5M", "abrevia milhão");
  igual(U.moneyShort(-980), "-980", "mantém o sinal");
});

teste("regras de data: dia fixo, último dia, dia útil e dia da semana", () => {
  igual(U.dataPorRegra("2027-02", { tipo: "dia", dia: 31 }), "2027-02-28", "dia 31 num mês de 28");
  igual(U.dataPorRegra("2028-02", { tipo: "ultimo" }), "2028-02-29", "último dia em ano bissexto");
  igual(U.dataPorRegra("2026-09", { tipo: "semana", n: -1, wd: 5 }), "2026-09-25", "última sexta de setembro/2026");
  igual(U.dataPorRegra("2026-09", { tipo: "semana", n: 2, wd: 2 }), "2026-09-08", "2ª terça de setembro/2026");
  igual(U.dataPorRegra("2026-11", { tipo: "diautil", pos: "primeiro" }), "2026-11-03", "1º de novembro é domingo e dia 2 é Finados, vai para terça");
  igual(U.dataPorRegra("2026-05", { tipo: "diautil", pos: "ultimo" }), "2026-05-29", "31/05/2026 é domingo, volta para sexta");
  igual(U.regraTexto({ tipo: "semana", n: -1, wd: 5 }), "última sexta", "texto legível");
});

teste("escape e normalização", () => {
  igual(U.esc('<b>"x"</b>'), "&lt;b&gt;&quot;x&quot;&lt;/b&gt;", "escapa HTML");
  igual(U.norm("Alimentação"), "alimentacao", "tira acentos e caixa");
});

const P = carregar(["02-utils.js", "14-import-reconcile.js"], { data: { rules: [], accounts: [], cats: [], finance: [], imports: [] }, trash: {} });

teste("parsers de extrato", () => {
  igual(P.parseDataBR("08/09/2026"), "2026-09-08", "data brasileira");
  igual(P.parseDataBR("2026-09-08"), "2026-09-08", "ISO");
  igual(P.parseDataBR("20260908"), "2026-09-08", "compacta");
  igual(P.parseDataBR("xx"), "", "lixo vira vazio");
  perto(P.parseValorBR("1.234,56"), 1234.56, "milhar com vírgula decimal");
  perto(P.parseValorBR("-45,90"), -45.9, "negativo");
  perto(P.parseValorBR("R$ 3.500,00"), 3500, "com símbolo");
  perto(P.parseValorBR("1234.56"), 1234.56, "ponto decimal");
  const linha = P.splitCSV('a;"b;c";d', ";");
  igual(linha, ["a", "b;c", "d"], "respeita aspas no CSV");
  const ofx = P.parseOFX("<STMTTRN><DTPOSTED>20260912<TRNAMT>-246.90<FITID>F1<MEMO>NEOENERGIA</STMTTRN>");
  igual(ofx.length, 1, "uma transação");
  igual(ofx[0].date, "2026-09-12", "data do OFX");
  perto(ofx[0].amount, -246.9, "valor do OFX");
  igual(ofx[0].desc, "NEOENERGIA", "memo");
});

let falhas = 0;
for (const t of testes) {
  atual = [];
  try { t.fn(); } catch (e) { atual.push({ ok: false, m: "exceção: " + e.message }); }
  const ruins = atual.filter((c) => !c.ok);
  falhas += ruins.length;
  console.log((ruins.length ? "✗" : "✓") + " " + t.nome + "  (" + atual.length + " checagens)");
  ruins.forEach((c) => console.log("    ✗ " + c.m));
}
console.log("\n" + (falhas ? `${falhas} falha(s)` : `${testes.length} grupos, tudo verde`));
process.exit(falhas ? 1 : 0);
