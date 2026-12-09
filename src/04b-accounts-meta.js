/* Agenda+ — Identidade das contas: ícones, cores, moeda e cotação
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
/* ============ 3c. Ícones, moedas e cotação das contas ============ */

const ACC_ICON_DEF = {
  corrente: "🏦", poupanca: "🐷", dinheiro: "💵", reserva: "🎒",
  moeda: "💱", investimento: "📈", bloqueado: "🏛️", cartao: "💳"
};
const accIcon = a => (a && a.icon) || ACC_ICON_DEF[(a || {}).type] || "🏦";
/* Ícone para HTML: a imagem própria da conta, se houver; senão o ícone padrão. */
const accIconH = a => (a && a.img) ? '<img src="' + esc(a.img) + '" alt="">' : accIcon(a);
const accColor = a => (a && a.color) || (isCard(a) ? "var(--out)" : "var(--brand)");

/* Modelos prontos: nome, tipo, ícone, cor e moeda. Clicar preenche o formulário. */
const ACC_PRESETS = [
  ["Banco Inter", "corrente", "🟠", "#ff7a00", "BRL"],
  ["Itaú", "corrente", "🔷", "#ec7000", "BRL"],
  ["Nubank", "corrente", "🟣", "#820ad1", "BRL"],
  ["Wise", "corrente", "🌐", "#2d7a4f", "USD"],
  ["Carteira", "dinheiro", "👛", "#b5651d", "BRL"],
  ["BOB", "reserva", "🎒", "#6b8e23", "BRL"],
  ["FGTS", "bloqueado", "🏛️", "#1a5fb4", "BRL"],
  ["Currency", "moeda", "💱", "#13a06a", "USD"]
];
const CARD_PRESETS = [
  ["Nubank", "💜", "#820ad1"], ["Inter", "🟠", "#ff7a00"], ["Itaú", "🔷", "#ec7000"],
  ["C6 Bank", "⬛", "#3a3a3a"], ["Will Bank", "💛", "#e0b000"], ["Outro cartão", "💳", "#e5484d"]
];
/* um de cada desenho (🟠 = disco na cor da conta) */
const ICON_CHOICES = ["🏦", "💳", "💵", "👛", "🎒", "💱", "📈", "🏛️", "🐷", "🌐", "🪙", "🧾", "🛒", "🟠"];

/* ---- moeda da conta ---- */
const CUR_SYM = {
  BRL: "R$", USD: "US$", EUR: "€", GBP: "£", ARS: "$", CLP: "$", CAD: "C$",
  JPY: "¥", PYG: "₲", UYU: "$U", CHF: "CHF", AUD: "A$", MXN: "$", BOB: "Bs"
};
const accCur = a => ((a && a.currency) || "BRL");
function moneyC(v, cur) {
  const c = cur || "BRL";
  if (c === "BRL") return money(v);
  try { return new Intl.NumberFormat("pt-BR", { style: "currency", currency: c }).format(Number(v) || 0); }
  catch (e) {
    return (CUR_SYM[c] || c) + " " + (Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}

/* ---- cotação: fica no store "meta" (id "fx") e sobrevive offline ---- */
let FX = { rates: {}, at: "", src: "" };
function fxLoad() {
  const m = (S.data.meta || []).find(x => x.id === "fx");
  if (m && m.rates) FX = { rates: m.rates, at: m.at || "", src: m.src || "" };
}
/* Quantos reais vale 1 unidade da moeda. 0 = desconhecida. */
function fxRate(cur, acc) {
  if (!cur || cur === "BRL") return 1;
  const r = +FX.rates[cur];
  if (r > 0) return r;
  if (acc && +acc.fxRate > 0) return +acc.fxRate;   /* cotação manual da conta: só quando não há cotação baixada */
  return 0;
}
const fxManual = a => accCur(a) !== "BRL" && !(+FX.rates[accCur(a)] > 0) && +(a || {}).fxRate > 0;
/* Taxa da conta (aceita o id ou o próprio registro). */
function accRate(ref) {
  const a = (typeof ref === "string" || ref == null) ? accById(ref) : ref;
  return fxRate(accCur(a), a);
}
const toBRL = (v, ref) => { const r = accRate(ref); return r ? (Number(v) || 0) * r : null; };
const fxFaltando = () => [...new Set(S.data.accounts.filter(a => !accRate(a)).map(accCur))];
const fxIdade = () => FX.at ? Math.floor((Date.now() - new Date(FX.at).getTime()) / 3600000) : null;
function fxTexto() {
  if (!FX.at) return "Nenhuma cotação baixada ainda.";
  const h = fxIdade();
  return "Cotação de " + fmtBR(FX.at.slice(0, 10)) + (h < 24 ? " (há " + h + "h)" : "") + (FX.src ? " · " + FX.src : "");
}

/* Baixa a cotação das moedas que as contas realmente usam.
   Dois provedores: se o primeiro falhar, tenta o segundo; offline mantém a última. */
async function fxFetch(silencioso) {
  const moedas = [...new Set(S.data.accounts.map(accCur).concat((S.data.assets || []).map(x => x.currency || "BRL")))].filter(c => c && c !== "BRL");
  if (!moedas.length) { if (!silencioso) toast("Nenhuma conta em moeda estrangeira."); return 0; }
  let rates = null, src = "";
  try {
    const r = await fetch("https://economia.awesomeapi.com.br/last/" + moedas.map(c => c + "-BRL").join(","));
    if (r.ok) {
      const j = await r.json(), o = {};
      Object.keys(j).forEach(k => {
        const v = j[k] || {}, c = v.code || k.slice(0, 3), b = +v.bid || +v.ask || +v.high;
        if (b > 0) o[c] = b;
      });
      if (Object.keys(o).length) { rates = o; src = "AwesomeAPI"; }
    }
  } catch (e) { /* offline ou bloqueado: cai para o próximo */ }
  if (!rates) {
    try {
      const r = await fetch("https://open.er-api.com/v6/latest/BRL");
      if (r.ok) {
        const j = await r.json(), o = {};
        moedas.forEach(c => { const x = +((j.rates || {})[c]); if (x > 0) o[c] = 1 / x; });
        if (Object.keys(o).length) { rates = o; src = "ExchangeRate-API"; }
      }
    } catch (e) { /* segue com a última cotação guardada */ }
  }
  if (!rates) { if (!silencioso) toast("Não foi possível baixar as cotações agora — usando a última guardada."); return 0; }
  FX = { rates: Object.assign({}, FX.rates, rates), at: new Date().toISOString(), src: src };
  try { await dbPut("meta", { id: "fx", rates: FX.rates, at: FX.at, src: src }); await loadAll(); fxLoad(); } catch (e) { }
  if (!silencioso) toast(Object.keys(rates).length + " cotação(ões) atualizada(s).");
  return Object.keys(rates).length;
}

/* ---- olhinho: ocultar valores. É preferência de tela, fica no localStorage ---- */
const HIDE_KEY = "ap-hide";
function hideLoad() { try { S.hide = JSON.parse(localStorage.getItem(HIDE_KEY) || "{}") || {}; } catch (e) { S.hide = {}; } }
function hideSave() { try { localStorage.setItem(HIDE_KEY, JSON.stringify(S.hide || {})); } catch (e) { } }
const hidden = id => !!(S.hide && (S.hide.all || S.hide[id]));
function hideToggle(id) {
  S.hide = S.hide || {};
  if (S.hide[id]) delete S.hide[id]; else S.hide[id] = 1;
  hideSave();
}
/* Envolve um valor já formatado: se a conta está oculta, mostra pontinhos. */
const vOcult = (txt, id) => hidden(id) ? '<span class="blur">••••••</span>' : txt;
const eyeBtn = id => '<button class="eye' + (hidden(id) ? " off" : "") + '" data-eye="' + id +
  '" title="' + (hidden(id) ? "Mostrar valores" : "Ocultar valores") + '" aria-label="' + (hidden(id) ? "Mostrar valores" : "Ocultar valores") + '">' +
  (hidden(id) ? "🙈" : "👁") + "</button>";

/* ---- fluxo do mês por conta: o que ainda entra e o que ainda sai ---- */
function monthFlow(accId, mes) {
  mes = mes || monthKey(S.anchor);
  const from = mes + "-01", to = iso(new Date(+mes.slice(0, 4), +mes.slice(5, 7), 0));
  let inn = 0, out = 0, innR = 0, outR = 0;
  cashMoves(from, to).forEach(m => {
    if (m.accId !== accId) return;
    if (m.value >= 0) { inn += m.value; if (m.real) innR += m.value; }
    else { out += -m.value; if (m.real) outR += -m.value; }
  });
  return { inn: inn, out: out, pendIn: inn - innR, pendOut: out - outR };
}
