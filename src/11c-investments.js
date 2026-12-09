/* Agenda+ — Investimentos, cotações e Patrimônio
   Parte do build: src/*.js é concatenado em index.html por build.mjs.

   Modelo:
   - assets: um registro por ativo (ticker, classe, moeda, última cotação).
   - invops: operações (compra, venda, provento, ajuste). Quantidade, preço médio,
     resultado e proventos são SEMPRE calculados a partir das operações.
   - Uma operação pode movimentar uma conta (campo accountId + cash): entra em
     cashMoves como saída/entrada, sem virar "despesa" nos relatórios.
   - Patrimônio líquido = contas no caixa + contas fora do caixa + investimentos
     − faturas de cartão em aberto. */
/* ================= 11c. Investimentos e patrimônio ================= */

/* classe: [id, nome, moeda padrão, fonte de cotação, cor] */
const INV_CLS = [
  ["acao", "Ações (B3)", "BRL", "brapi", "#2f4842"],
  ["fii", "Fundos imobiliários", "BRL", "brapi", "#4e9390"],
  ["bdr", "BDRs", "BRL", "brapi", "#a58e1e"],
  ["etf", "ETFs (B3)", "BRL", "brapi", "#bc704a"],
  ["exterior", "Ações e ETFs no exterior", "USD", "finnhub", "#5b3d2e"],
  ["cripto", "Criptomoedas", "BRL", "coingecko", "#d65f43"],
  ["fundo", "Fundos de investimento", "BRL", "manual", "#6f8a5c"],
  ["rf", "Renda fixa e Tesouro", "BRL", "manual", "#b24038"],
  ["outro", "Outros", "BRL", "manual", "#9c8d80"]
];
const invCls = k => INV_CLS.find(c => c[0] === k) || INV_CLS[INV_CLS.length - 1];
const CRIPTOS = {
  BTC: "bitcoin", ETH: "ethereum", SOL: "solana", USDT: "tether", USDC: "usd-coin", BNB: "binancecoin", XRP: "ripple",
  ADA: "cardano", DOGE: "dogecoin", LTC: "litecoin", DOT: "polkadot", AVAX: "avalanche-2", TRX: "tron", LINK: "chainlink",
  POL: "polygon-ecosystem-token", TON: "the-open-network", SHIB: "shiba-inu", XLM: "stellar", ATOM: "cosmos", UNI: "uniswap"
};
const normTicker = t => String(t || "").trim().replace(/^\$/, "").toUpperCase();
function adivinhaClasse(t) {
  t = normTicker(t);
  if (CRIPTOS[t]) return "cripto";
  if (/^[A-Z]{4}11$/.test(t)) return "fii";
  if (/^[A-Z]{4}3[1-59]$/.test(t)) return "bdr";
  if (/^[A-Z]{4}\d{1,2}F?$/.test(t)) return "acao";
  if (/^TESOURO|^CDB|^LCI|^LCA|^CRI|^CRA|^DEB/.test(t)) return "rf";
  if (/^[A-Z]{1,5}([.-][A-Z])?$/.test(t)) return "exterior";
  return "outro";
}
const assetById = id => (S.data.assets || []).find(a => a.id === id);
const assetByTicker = t => (S.data.assets || []).find(a => a.ticker === normTicker(t));
const opsDo = id => (S.data.invops || []).filter(o => o.assetId === id)
  .sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
const OP_NOME = { compra: "Compra", venda: "Venda", provento: "Proventos", ajuste: "Ajuste de quantidade" };
function invOpRotulo(op) { const a = assetById(op.assetId); return (OP_NOME[op.kind] || "Operação") + " " + (a ? a.ticker : "ativo"); }
const fmtQtd = q => (+q || 0).toLocaleString("pt-BR", { maximumFractionDigits: 8 });
const fmtPct = p => (p > 0 ? "+" : "") + (p || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";

/* ---- preço e posição ---- */
function precoAtual(a) {
  const auto = +a.price > 0 ? +a.price : 0, man = +a.manualPrice > 0 ? +a.manualPrice : 0;
  if (invFonte(a) === "manual") return man || auto || null;
  return auto || man || null;
}
const invFonte = a => a.src || invCls(a.cls)[3];
function posicao(a) {
  let qtd = 0, custo = 0, realizado = 0, proventos = 0, prov12 = 0;
  const lim12 = addDays(TODAY(), -365);
  opsDo(a.id).forEach(o => {
    const q = +o.qty || 0, p = +o.price || 0, tx = +o.fees || 0;
    if (o.kind === "compra") { qtd += q; custo += q * p + tx; }
    else if (o.kind === "venda") {
      const pm = qtd > 0 ? custo / qtd : 0, qv = Math.min(q, qtd);
      realizado += qv * p - tx - qv * pm; custo -= qv * pm; qtd -= qv;
    } else if (o.kind === "provento") { const v = +o.amount || 0; proventos += v; if (o.date >= lim12) prov12 += v; }
    else if (o.kind === "ajuste") qtd += q;
    if (qtd < 1e-9) { qtd = 0; custo = 0; }
  });
  const preco = precoAtual(a);
  const valor = preco != null ? qtd * preco : null;
  return { qtd, custo, pm: qtd ? custo / qtd : 0, realizado, proventos, prov12, preco, valor, resultado: valor != null ? valor - custo : null };
}
/* Carteira em reais. Sem preço, o ativo entra pelo custo (e fica marcado). */
function carteira() {
  const linhas = (S.data.assets || []).map(a => {
    const p = posicao(a), r = fxRate(a.currency || "BRL");
    const vBRL = r ? ((p.valor != null ? p.valor : p.custo) * r) : 0;
    const chg = +a.chg || 0;
    return { a, p, r, vBRL, cBRL: r ? p.custo * r : 0, semPreco: p.valor == null || !r, prov12: r ? p.prov12 * r : 0,
      dia: (p.valor != null && r && chg && a.priceAt && a.priceAt.slice(0, 10) === TODAY()) ? vBRL * (chg / 100) / (1 + chg / 100) : 0 };
  });
  const ativas = linhas.filter(l => l.p.qtd > 0);
  const soma = (arr, k) => arr.reduce((s, l) => s + (l[k] || 0), 0);
  return { linhas, ativas, encerradas: linhas.filter(l => !l.p.qtd), total: soma(ativas, "vBRL"), custo: soma(ativas, "cBRL"),
    prov12: soma(linhas, "prov12"), dia: soma(ativas, "dia"), semPreco: ativas.filter(l => l.semPreco) };
}
function patrimonio() {
  const b = balanceByAccount(TODAY());
  let caixa = 0, fora = 0;
  const foraList = [];
  Object.keys(b).forEach(id => {
    const a = accById(id), r = accRate(id);
    if (!a || !r) return;
    const v = b[id] * r;
    if (naCaixa(a)) caixa += v; else { fora += v; foraList.push({ a, v, orig: b[id] }); }
  });
  const c = carteira();
  const faturas = cards().reduce((s, k) => s + cardUsed(k), 0);
  return { caixa, fora, foraList, invest: c.total, faturas, total: caixa + fora + c.total - faturas, cart: c };
}
const statPatrimonio = () => {
  const p = patrimonio();
  return stat("Patrimônio líquido", vOcult(money(p.total), "all"), p.total >= 0 ? "bra" : "neg", "🏛️")
    .replace('<div class="stat">', '<div class="stat clk" data-patri="1" role="button" tabindex="0" title="Ver composição do patrimônio">');
};
function patrimonioModal() {
  const p = patrimonio();
  const linha = (rot, v, cls, sub) => '<div class="prow"><span>' + rot + (sub ? '<i class="hint">' + sub + "</i>" : "") + '</span><b class="' + (cls || "") + '">' + vOcult(money(v), "all") + "</b></div>";
  const partes = [["Caixa", p.caixa, "var(--brand)"], ["Fora do caixa", p.fora, "var(--trip)"], ["Investimentos", p.invest, "var(--in)"]].filter(x => x[1] > 0);
  const ativos = partes.reduce((s, x) => s + x[1], 0) || 1;
  showModal('<div class="mh"><h3>🏛️ Patrimônio líquido</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    '<div class="pbig ' + (p.total >= 0 ? "pos" : "neg") + '">' + vOcult(money(p.total), "all") + "</div>" +
    '<div class="allocbar">' + partes.map(x => '<i style="width:' + (x[1] / ativos * 100).toFixed(2) + "%;background:" + x[2] + '" title="' + esc(x[0]) + '"></i>').join("") + "</div>" +
    linha("Saldo em caixa", p.caixa, p.caixa >= 0 ? "pos" : "neg", "contas do dia a dia") +
    linha("Fora do caixa", p.fora, "", "reservas, espécie e moedas") +
    p.foraList.sort((a, b) => b.v - a.v).map(x => '<div class="prow sub"><span>' + esc(x.a.name) +
      (accCur(x.a) !== "BRL" ? ' <i class="hint">' + moneyC(x.orig, accCur(x.a)) + "</i>" : "") + "</span><b>" + vOcult(money(x.v), "all") + "</b></div>").join("") +
    linha("Investimentos", p.invest, "pos", p.cart.ativas.length + " ativo(s)" + (p.cart.semPreco.length ? " · " + p.cart.semPreco.length + " sem cotação (pelo custo)" : "")) +
    linha("− Faturas de cartão em aberto", -p.faturas, p.faturas ? "neg" : "", "inclui parcelas futuras") +
    '<div class="hint" style="margin-top:8px">O saldo em caixa é só o dinheiro do dia a dia. O que fica fora dele é definido no cadastro de cada conta ("Entra no saldo em caixa?").</div>' +
    '</div><div class="mf"><button class="btn ghost" data-close>Fechar</button><button class="btn" id="patinv">Ver investimentos</button></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#patinv").onclick = () => { closeModal(); S.view = "financeiro"; S.fin.tab = "invest"; setView("financeiro"); };
}

/* ---- cotações ---- */
const TOK_BRAPI = "ap-tok-brapi", TOK_FINNHUB = "ap-tok-finnhub";
const BRAPI_LIVRES = ["PETR4", "VALE3", "MGLU3", "ITUB4"];
const espera = ms => new Promise(r => setTimeout(r, ms));
async function cotaBrapi(t) {
  const tok = LS_GET(TOK_BRAPI) || "";
  if (!tok && !BRAPI_LIVRES.includes(t)) return { erro: "token" };
  const r = await fetch("https://brapi.dev/api/quote/" + encodeURIComponent(t) + (tok ? "?token=" + encodeURIComponent(tok) : ""));
  if (!r.ok) return { erro: r.status === 401 || r.status === 403 ? "token" : "http" };
  const j = await r.json(), x = (j.results || [])[0];
  if (!x) return { erro: "naoachou" };
  const d = x.data || x;
  return +d.regularMarketPrice > 0 ? { price: +d.regularMarketPrice, chg: +d.regularMarketChangePercent || 0, name: d.longName || d.shortName || "" } : { erro: "naoachou" };
}
async function cotaFinnhub(t) {
  const tok = LS_GET(TOK_FINNHUB) || "";
  if (!tok) return { erro: "token" };
  const r = await fetch("https://finnhub.io/api/v1/quote?symbol=" + encodeURIComponent(t) + "&token=" + encodeURIComponent(tok));
  if (!r.ok) return { erro: r.status === 401 || r.status === 403 ? "token" : "http" };
  const j = await r.json();
  return +j.c > 0 ? { price: +j.c, chg: +j.dp || 0 } : { erro: "naoachou" };
}
async function idCoingecko(t) {
  if (CRIPTOS[t]) return CRIPTOS[t];
  const r = await fetch("https://api.coingecko.com/api/v3/search?query=" + encodeURIComponent(t));
  if (!r.ok) return "";
  const j = await r.json(), c = (j.coins || []).find(x => String(x.symbol).toUpperCase() === t);
  return c ? c.id : "";
}
let COTANDO = false, ULTIMA_COTACAO = 0;
async function atualizarCotacoes(silencioso) {
  if (COTANDO) return 0;
  if (!navigator.onLine) { if (!silencioso) toast("Sem internet — usando as últimas cotações guardadas."); return 0; }
  COTANDO = true; ULTIMA_COTACAO = Date.now();
  const alvos = (S.data.assets || []).filter(a => invFonte(a) !== "manual" && posicao(a).qtd > 0);
  let ok = 0, semTok = new Set(), falhas = [];
  const grava = async (a, q) => {
    const novo = Object.assign({}, a, { price: q.price, chg: q.chg, priceAt: new Date().toISOString() });
    if (q.name && !a.name) novo.name = q.name;
    await dbPut("assets", novo); ok++;
  };
  try {
    if ((S.data.assets || []).some(a => (a.currency || "BRL") !== "BRL")) await fxFetch(true);
    const cg = alvos.filter(a => invFonte(a) === "coingecko");
    if (cg.length) {
      const ids = {};
      for (const a of cg) { const id = a.cgId || await idCoingecko(a.ticker); if (id) ids[a.id] = id; else falhas.push(a.ticker); }
      const lista = [...new Set(Object.values(ids))];
      if (lista.length) {
        const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=" + lista.join(",") + "&vs_currencies=brl&include_24hr_change=true");
        if (r.ok) {
          const j = await r.json();
          for (const a of cg) {
            const x = j[ids[a.id]];
            if (x && +x.brl > 0) await grava(Object.assign({}, a, { cgId: ids[a.id], currency: "BRL" }), { price: +x.brl, chg: +x.brl_24h_change || 0 });
            else if (ids[a.id]) falhas.push(a.ticker);
          }
        } else cg.forEach(a => falhas.push(a.ticker));
      }
    }
    for (const a of alvos.filter(x => ["brapi", "finnhub"].includes(invFonte(x)))) {
      let q;
      try { q = invFonte(a) === "brapi" ? await cotaBrapi(a.ticker) : await cotaFinnhub(a.ticker); }
      catch (e) { q = { erro: "rede" }; }
      if (q.erro === "token") semTok.add(invFonte(a) === "brapi" ? "brapi (B3)" : "Finnhub (exterior)");
      else if (q.erro) falhas.push(a.ticker);
      else await grava(a, q);
      await espera(invFonte(a) === "brapi" ? 250 : 120);
    }
  } finally { COTANDO = false; }
  await loadAll();
  if (!silencioso || ok) {
    let msg = ok + " cotação(ões) atualizada(s).";
    if (semTok.size) msg += " Falta a chave de " + [...semTok].join(" e ") + " em Fontes de cotação.";
    if (falhas.length) msg += " Sem resposta: " + falhas.slice(0, 4).join(", ") + (falhas.length > 4 ? "…" : "") + ".";
    if (!silencioso || semTok.size || falhas.length) toast(msg);
  }
  return ok;
}
/* Ao abrir a aba: se a última atualização tem mais de 30 min, atualiza em segundo plano. */
function autoCotacoes() {
  if (COTANDO || !navigator.onLine || Date.now() - ULTIMA_COTACAO < 30 * 60000) return;
  const velhas = (S.data.assets || []).some(a => invFonte(a) !== "manual" && posicao(a).qtd > 0 &&
    (!a.priceAt || Date.now() - new Date(a.priceAt).getTime() > 30 * 60000));
  if (!velhas) return;
  setTimeout(() => atualizarCotacoes(true).then(n => { if (n && S.view === "financeiro" && S.fin.tab === "invest") render(); }), 300);
}
function fontesCotacao() {
  showModal('<div class="mh"><h3>🔑 Fontes de cotação</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    '<div class="hint">As cotações são buscadas direto do seu celular, sem servidor. As chaves ficam só neste aparelho (não entram no backup).</div>' +
    '<div class="srcbox"><b>Criptomoedas — CoinGecko</b><div class="hint">Não precisa de chave.</div></div>' +
    '<div class="srcbox"><b>Ações, FIIs, BDRs e ETFs da B3 — brapi</b><div class="hint">Plano grátis: 15 mil consultas por mês, 1 ativo por consulta. Sem chave só funcionam PETR4, VALE3, MGLU3 e ITUB4. ' +
    'Crie a conta em <a href="https://brapi.dev/dashboard" target="_blank" rel="noopener">brapi.dev</a> e copie o token em "Chaves de API".</div>' +
    fld("Token da brapi", '<input id="tokbrapi" autocomplete="off" spellcheck="false" value="' + esc(LS_GET(TOK_BRAPI) || "") + '">') + "</div>" +
    '<div class="srcbox"><b>Ações e ETFs no exterior — Finnhub</b><div class="hint">Chave grátis para uso pessoal (60 consultas por minuto). Crie em <a href="https://finnhub.io/register" target="_blank" rel="noopener">finnhub.io</a> e copie a "API key".</div>' +
    fld("Chave da Finnhub", '<input id="tokfinn" autocomplete="off" spellcheck="false" value="' + esc(LS_GET(TOK_FINNHUB) || "") + '">') + "</div>" +
    '<div class="hint">Fundos, renda fixa e "outros" usam o preço que você digita no ativo.</div>' +
    '</div><div class="mf"><button class="btn ghost" data-close>Cancelar</button><button class="btn" id="toksave">Salvar e atualizar</button></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#toksave").onclick = async () => {
    LS_SET(TOK_BRAPI, MD().querySelector("#tokbrapi").value.trim());
    LS_SET(TOK_FINNHUB, MD().querySelector("#tokfinn").value.trim());
    closeModal(); ULTIMA_COTACAO = 0; await atualizarCotacoes(false); render();
  };
}

/* ---- tela ---- */
const tkBadge = a => '<span class="tk" style="--ac:' + invCls(a.cls)[4] + '">' + esc(a.ticker.replace(/[^A-Z0-9]/g, "").slice(0, 4)) + "</span>";
function invRow(l) {
  const a = l.a, p = l.p, cur = a.currency || "BRL";
  const resPct = p.custo > 0 && p.valor != null ? (p.valor - p.custo) / p.custo * 100 : null;
  const hoje = a.priceAt && a.priceAt.slice(0, 10) === TODAY() && +a.chg;
  return '<div class="row invrow" data-asset="' + a.id + '" style="border-left-color:' + invCls(a.cls)[4] + '">' + tkBadge(a) +
    '<div class="grow"><div class="t1">' + esc(a.ticker) + (a.name ? ' <span class="nm">' + esc(a.name) + "</span>" : "") + "</div>" +
    '<div class="t2"><span>' + fmtQtd(p.qtd) + (a.cls === "cripto" ? "" : " un.") + "</span><span>PM " + moneyC(p.pm, cur) + "</span>" +
    (p.preco != null ? "<span>" + moneyC(p.preco, cur) + (invFonte(a) === "manual" ? " (manual)" : "") + "</span>" : '<span class="wrn">sem cotação</span>') + "</div></div>" +
    '<div class="invv"><b>' + vOcult(money(l.vBRL), "all") + "</b>" +
    (resPct != null ? '<span class="' + (resPct >= 0 ? "pos" : "neg") + '">' + fmtPct(resPct) + "</span>" : "") +
    (hoje ? '<span class="' + (a.chg >= 0 ? "pos" : "neg") + '">hoje ' + fmtPct(+a.chg) + "</span>" : "") + "</div></div>";
}
function viewInvest() {
  autoCotacoes();
  const c = carteira();
  const res = c.total - c.custo, resPct = c.custo ? res / c.custo * 100 : 0;
  let h = '<div class="stats">' + statPatrimonio() +
    stat("Investimentos hoje", vOcult(money(c.total), "all"), "bra", "📈") +
    stat("Resultado", vOcult(money(res), "all") + ' <small>' + fmtPct(resPct) + "</small>", res >= 0 ? "pos" : "neg", "±") +
    stat("Proventos 12 meses", vOcult(money(c.prov12), "all"), c.prov12 ? "pos" : "", "🪙") +
    stat("Variação hoje", vOcult(money(c.dia), "all"), c.dia > 0 ? "pos" : c.dia < 0 ? "neg" : "", "↕") + "</div>";
  const ult = (S.data.assets || []).map(a => a.priceAt || "").sort().pop();
  h += '<div class="filters"><div class="hint grow">' + (ult ? "Cotações de " + fmtBR(ult.slice(0, 10)) + " " + ult.slice(11, 16) + (COTANDO ? " · atualizando…" : "") + "." : "Nenhuma cotação baixada ainda.") +
    ' Digite <b>$PETR4</b> na busca ou no "+" para achar ou lançar um ativo.</div>' +
    '<div class="finacts"><button class="btn sm ghost" id="invfontes">🔑 Fontes de cotação</button>' +
    '<button class="btn sm ghost" id="invcotar">🔄 Atualizar cotações</button>' +
    '<button class="btn sm ghost" id="invnovoat">+ Ativo</button><button class="btn sm" id="invnovaop">+ Operação</button></div></div>';
  if (c.semPreco.length) h += '<div class="alertbar" style="margin-bottom:11px">⚠️ ' + c.semPreco.length + " ativo(s) sem cotação entram pelo custo: " +
    c.semPreco.map(l => esc(l.a.ticker)).join(", ") + ". Configure as fontes de cotação ou informe o preço manual no ativo.</div>";
  if (!c.ativas.length) {
    h += card("📈 Sua carteira", "", empty("Nenhuma posição ainda. Toque em \"+ Operação\" e informe o ticker (ex.: $PETR4, $HGLG11, $AAPL, $BTC), a quantidade e o preço — o app cria o ativo e calcula preço médio, resultado e proventos."), "");
  } else {
    const tot = c.total || 1;
    const porCls = INV_CLS.map(k => ({ k, ls: c.ativas.filter(l => (l.a.cls || "outro") === k[0]) })).filter(g => g.ls.length)
      .map(g => Object.assign(g, { v: g.ls.reduce((s, l) => s + l.vBRL, 0) })).sort((a, b) => b.v - a.v);
    h += '<div class="card"><div class="cb"><div class="allocbar">' + porCls.map(g => '<i style="width:' + (g.v / tot * 100).toFixed(2) + "%;background:" + g.k[4] + '"></i>').join("") + "</div>" +
      '<div class="alloclg">' + porCls.map(g => '<span><i style="background:' + g.k[4] + '"></i>' + esc(g.k[1]) + " <b>" + (g.v / tot * 100).toFixed(1).replace(".", ",") + "%</b></span>").join("") + "</div></div></div>";
    porCls.forEach(g => {
      h += '<div class="glabel" style="margin-top:12px"><span>' + esc(g.k[1]) + " · " + g.ls.length + "</span><span>" + vOcult(money(g.v), "all") + "</span></div>";
      h += '<div class="list">' + g.ls.sort((a, b) => b.vBRL - a.vBRL).map(invRow).join("") + "</div>";
    });
  }
  if (c.encerradas.length) h += '<details class="encerr"><summary>Posições encerradas · ' + c.encerradas.length + "</summary>" +
    '<div class="list">' + c.encerradas.map(l => '<div class="row invrow" data-asset="' + l.a.id + '">' + tkBadge(l.a) + '<div class="grow"><div class="t1">' + esc(l.a.ticker) +
      '</div><div class="t2">Resultado realizado ' + moneyC(l.p.realizado, l.a.currency || "BRL") + (l.p.proventos ? " · proventos " + moneyC(l.p.proventos, l.a.currency || "BRL") : "") + "</div></div></div>").join("") + "</div></details>";
  return h;
}

/* ---- detalhe do ativo ---- */
function assetDetail(id) {
  const a = assetById(id); if (!a) return;
  const p = posicao(a), cur = a.currency || "BRL", ops = opsDo(id).slice().reverse();
  const res = p.valor != null ? p.valor - p.custo : null;
  showModal('<div class="mh"><h3>' + tkBadge(a) + " " + esc(a.ticker) + (a.name ? ' <span class="hint">' + esc(a.name) + "</span>" : "") + '</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    '<div class="hint">' + esc(invCls(a.cls)[1]) + " · " + cur + " · cotação: " + ({ brapi: "brapi", finnhub: "Finnhub", coingecko: "CoinGecko", manual: "manual" }[invFonte(a)] || "") +
    (a.priceAt ? " de " + fmtBR(a.priceAt.slice(0, 10)) + " " + a.priceAt.slice(11, 16) : "") + "</div>" +
    '<div class="stats" style="margin:8px 0">' + stat("Quantidade", fmtQtd(p.qtd), "", "#") + stat("Preço médio", moneyC(p.pm, cur), "", "Ø") +
    stat("Preço atual", p.preco != null ? moneyC(p.preco, cur) : "—", "bra", "◎") + stat("Valor", p.valor != null ? moneyC(p.valor, cur) : "—", "", "Σ") +
    stat("Resultado", res != null ? moneyC(res, cur) : "—", res >= 0 ? "pos" : "neg", "±") + stat("Realizado", moneyC(p.realizado, cur), p.realizado >= 0 ? "pos" : "neg", "✓") +
    stat("Proventos", moneyC(p.proventos, cur), p.proventos ? "pos" : "", "🪙") + "</div>" +
    '<div class="g2">' + fld("Preço manual (" + cur + ")", '<input type="number" step="any" id="pman" value="' + (+a.manualPrice || "") + '" placeholder="Usado sem cotação automática">') +
    '<div class="f"><label>&nbsp;</label><button class="btn ghost" id="pmansave">Salvar preço</button></div></div>' +
    '<div class="accbtns" style="margin:4px 0 10px"><button class="btn sm" data-novaop="compra">+ Compra</button><button class="btn sm ghost" data-novaop="venda">Venda</button>' +
    '<button class="btn sm ghost" data-novaop="provento">Provento</button><button class="btn sm ghost" data-novaop="ajuste">Ajuste</button></div>' +
    '<div class="glabel"><span>Operações · ' + ops.length + "</span></div>" +
    (ops.length ? '<div class="list">' + ops.map(o => '<div class="row" data-editop="' + o.id + '" style="border-left-color:' + (o.kind === "venda" ? "var(--out)" : o.kind === "provento" ? "var(--in)" : "var(--brand)") + '">' +
      '<div class="grow"><div class="t1">' + OP_NOME[o.kind] + "</div><div class=\"t2\"><span>" + fmtBR(o.date) + "</span>" +
      (o.kind === "provento" ? "" : "<span>" + fmtQtd(o.qty) + (o.kind === "ajuste" ? "" : " × " + moneyC(o.price, cur)) + "</span>") +
      (o.accountId ? "<span>" + esc(accName(o.accountId)) + "</span>" : "") + "</div></div>" +
      '<div class="val">' + (o.kind === "provento" ? moneyC(o.amount, cur) : o.kind === "ajuste" ? "" : moneyC((+o.qty) * (+o.price) + (o.kind === "compra" ? 1 : -1) * (+o.fees || 0), cur)) + "</div></div>").join("") + "</div>"
      : empty("Nenhuma operação.")) +
    '</div><div class="mf"><button class="btn danger" id="assetdel">Excluir</button><button class="btn ghost" id="assetedit">Editar ativo</button><button class="btn ghost" data-close>Fechar</button></div>', true);
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#pmansave").onclick = async () => {
    const v = +MD().querySelector("#pman").value || 0;
    await act("Preço manual de " + a.ticker, () => dbPut("assets", Object.assign({}, a, { manualPrice: v })));
    await loadAll(); render(); assetDetail(id); toast("Preço salvo.");
  };
  MD().querySelectorAll("[data-novaop]").forEach(b => b.onclick = () => opForm(null, { ticker: a.ticker, kind: b.dataset.novaop }));
  MD().querySelectorAll("[data-editop]").forEach(r => r.onclick = () => opForm(r.dataset.editop));
  MD().querySelector("#assetedit").onclick = () => assetForm(id);
  MD().querySelector("#assetdel").onclick = async () => {
    if (!confirm("Excluir " + a.ticker + (ops.length ? " e suas " + ops.length + " operação(ões)" : "") + "? Vai para a lixeira.")) return;
    await act("Excluir ativo " + a.ticker, async () => { for (const o of ops) await dbDel("invops", o.id); await dbDel("assets", id); });
    await loadAll(); closeModal(); render(); toast(a.ticker + " foi para a lixeira.");
  };
}

/* ---- formulário do ativo ---- */
const MOEDAS_INV = ["BRL", "USD", "EUR", "GBP"];
function assetForm(id, preset) {
  const a = id ? assetById(id) : Object.assign({ ticker: "", name: "", cls: "", currency: "", src: "", manualPrice: "" }, preset || {});
  const cls = a.cls || adivinhaClasse(a.ticker);
  showModal('<div class="mh"><h3>' + (id ? "Editar ativo" : "Novo ativo") + '</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    '<div class="g2">' + fld("Ticker", '<input id="atk" value="' + esc(a.ticker) + '" placeholder="PETR4, AAPL, BTC…" autocapitalize="characters" required>') +
    fld("Nome (opcional)", '<input id="anm" value="' + esc(a.name || "") + '">') + "</div>" +
    '<div class="g3">' + fld("Classe", '<select id="acl">' + INV_CLS.map(k => '<option value="' + k[0] + '"' + (k[0] === cls ? " selected" : "") + ">" + k[1] + "</option>").join("") + "</select>") +
    fld("Moeda", '<select id="acu">' + MOEDAS_INV.map(m => '<option' + (m === (a.currency || invCls(cls)[2]) ? " selected" : "") + ">" + m + "</option>").join("") + "</select>") +
    fld("Cotação", '<select id="asr"><option value="">Automática pela classe</option><option value="manual"' + (a.src === "manual" ? " selected" : "") + ">Só manual</option></select>") + "</div>" +
    fld("Preço manual (opcional)", '<input type="number" step="any" id="amp" value="' + (+a.manualPrice || "") + '">') +
    '<div class="hint">Renda fixa e fundos: use quantidade 1 e o valor aplicado como preço; depois atualize o "preço manual" com o valor atual do extrato.</div>' +
    '</div><div class="mf"><button class="btn ghost" data-close>Cancelar</button><button class="btn" id="asave">Salvar</button></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  const tk = MD().querySelector("#atk"), cl = MD().querySelector("#acl"), cu = MD().querySelector("#acu");
  if (!id) tk.oninput = () => { const g = adivinhaClasse(tk.value); cl.value = g; cu.value = invCls(g)[2]; };
  cl.onchange = () => { cu.value = invCls(cl.value)[2]; };
  MD().querySelector("#asave").onclick = async () => {
    const t = normTicker(tk.value);
    if (!t) return toast("Informe o ticker.");
    const outro = assetByTicker(t);
    if (outro && outro.id !== id) return toast(t + " já está cadastrado.");
    const novo = Object.assign({}, id ? a : { id: uid() }, { ticker: t, name: MD().querySelector("#anm").value.trim(), cls: cl.value, currency: cu.value,
      src: MD().querySelector("#asr").value, manualPrice: +MD().querySelector("#amp").value || 0 });
    if (cl.value === "cripto" && !novo.cgId && CRIPTOS[t]) novo.cgId = CRIPTOS[t];
    await act((id ? "Editar" : "Novo") + " ativo " + t, () => dbPut("assets", novo));
    await loadAll(); render(); assetDetail(novo.id);
  };
}

/* ---- formulário da operação ---- */
function opForm(opId, preset) {
  const o = opId ? (S.data.invops || []).find(x => x.id === opId) : Object.assign({ kind: "compra", date: TODAY(), qty: "", price: "", fees: "", amount: "", accountId: "", cash: "", notes: "" }, preset || {});
  if (!o) return;
  const a0 = opId ? assetById(o.assetId) : assetByTicker(o.ticker || "");
  const tick = a0 ? a0.ticker : normTicker(o.ticker || "");
  const contas = cashAccounts();
  showModal('<div class="mh"><h3>' + (opId ? "Editar operação" : "Nova operação") + '</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    '<div class="segm" id="opkind">' + Object.keys(OP_NOME).map(k => '<button type="button" data-k="' + k + '" class="' + (k === o.kind ? "on" : "") + '">' + OP_NOME[k].replace(" de quantidade", "") + "</button>").join("") + "</div>" +
    '<div class="g2">' + fld("Ativo", '<input id="optk" list="optklist" value="' + esc(tick ? "$" + tick : "") + '" placeholder="$PETR4, $AAPL, $BTC" autocapitalize="characters"' + (opId ? " disabled" : "") + ">" +
      '<datalist id="optklist">' + (S.data.assets || []).map(x => '<option value="$' + esc(x.ticker) + '">' + esc(x.name || "") + "</option>").join("") + "</datalist>") +
    fld("Data", '<input type="date" id="opdt" value="' + esc(o.date) + '">') + "</div>" +
    '<div id="opnovo" class="g2" hidden>' + fld("Classe do novo ativo", '<select id="opcls">' + INV_CLS.map(k => '<option value="' + k[0] + '">' + k[1] + "</option>").join("") + "</select>") +
    fld("Moeda", '<select id="opcur">' + MOEDAS_INV.map(m => "<option>" + m + "</option>").join("") + "</select>") + "</div>" +
    '<div class="g3" id="opqp">' + fld('<span id="lbqtd">Quantidade</span>', '<input type="number" step="any" id="opq" value="' + (o.qty || "") + '">') +
    fld('Preço unitário <span class="curlb"></span>', '<input type="number" step="any" id="opp" value="' + (o.price || "") + '">') +
    fld("Taxas", '<input type="number" step="any" id="opf" value="' + (o.fees || "") + '">') + "</div>" +
    '<div id="opprov">' + fld('Valor total recebido <span class="curlb"></span>', '<input type="number" step="any" id="opa" value="' + (o.amount || "") + '">') + "</div>" +
    '<div class="hint" id="optot"></div>' +
    '<div class="g2" id="opconta">' + fld("Movimentar conta", '<select id="opacc"><option value="">Não movimentar (só registrar)</option>' +
      contas.map(c => '<option value="' + c.id + '"' + (c.id === o.accountId ? " selected" : "") + ">" + esc(c.name) + (accCur(c) !== "BRL" ? " (" + accCur(c) + ")" : "") + "</option>").join("") + "</select>") +
    fld('Valor na conta <span id="cashcur"></span>', '<input type="number" step="any" id="opcash" value="' + (o.cash || "") + '" placeholder="automático">') + "</div>" +
    fld("Observação", '<input id="opn" value="' + esc(o.notes || "") + '">') +
    '</div><div class="mf">' + (opId ? '<button class="btn danger" id="opdel">Excluir</button>' : "") +
    '<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="opsave">Salvar</button></div>');
  const M = MD(), $m = s => M.querySelector(s);
  M.querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  let kind = o.kind, cashMexido = !!o.cash;
  const moedaAtivo = () => { const t = normTicker($m("#optk").value), a = assetByTicker(t); return a ? (a.currency || "BRL") : $m("#opcur").value; };
  const total = () => kind === "provento" ? (+$m("#opa").value || 0) : kind === "ajuste" ? 0 :
    (+$m("#opq").value || 0) * (+$m("#opp").value || 0) + (kind === "compra" ? 1 : -1) * (+$m("#opf").value || 0);
  const atualiza = () => {
    const t = normTicker($m("#optk").value), a = assetByTicker(t), cur = moedaAtivo();
    $m("#opnovo").hidden = !!a || !t || !!opId;
    M.querySelectorAll(".curlb").forEach(x => x.textContent = "(" + cur + ")");
    $m("#opprov").hidden = kind !== "provento"; $m("#opqp").hidden = kind === "provento";
    M.querySelectorAll("#opqp .f")[1].hidden = kind === "ajuste"; M.querySelectorAll("#opqp .f")[2].hidden = kind === "ajuste";
    $m("#lbqtd").textContent = kind === "ajuste" ? "Quantidade a somar (negativa para tirar)" : "Quantidade";
    $m("#opconta").hidden = kind === "ajuste";
    const acc = accById($m("#opacc").value), ccur = acc ? accCur(acc) : "";
    $m("#cashcur").textContent = ccur ? "(" + ccur + ")" : "";
    const v = total();
    if (!cashMexido && acc) $m("#opcash").value = ccur === cur ? (Math.round(v * 100) / 100 || "") : (fxRate(cur) && fxRate(ccur) ? Math.round(v * fxRate(cur) / fxRate(ccur) * 100) / 100 : "");
    const pos = a ? posicao(a) : null;
    $m("#optot").innerHTML = (v ? "Total: <b>" + moneyC(v, cur) + "</b>" : "") +
      (pos && kind === "venda" ? " · você tem " + fmtQtd(pos.qtd) + " (PM " + moneyC(pos.pm, cur) + ")" : "") +
      (kind === "compra" && pos && pos.qtd ? " · posição atual " + fmtQtd(pos.qtd) : "") +
      (kind !== "ajuste" && kind !== "provento" ? "" : kind === "provento" ? " Dividendos, JCP e rendimentos já líquidos." : "");
  };
  $m("#optk").oninput = () => { const t = normTicker($m("#optk").value); if (!assetByTicker(t)) { const g = adivinhaClasse(t); $m("#opcls").value = g; $m("#opcur").value = invCls(g)[2]; } atualiza(); };
  ["#opq", "#opp", "#opf", "#opa", "#opacc", "#opcur"].forEach(s => { $m(s).oninput = atualiza; $m(s).onchange = atualiza; });
  $m("#opcash").oninput = () => { cashMexido = !!$m("#opcash").value; };
  M.querySelectorAll("#opkind [data-k]").forEach(b => b.onclick = () => { kind = b.dataset.k; M.querySelectorAll("#opkind button").forEach(x => x.classList.toggle("on", x === b)); atualiza(); });
  if (!a0 && tick) $m("#optk").oninput();
  atualiza();
  if (opId) $m("#opdel").onclick = async () => {
    await act("Excluir operação", () => dbDel("invops", opId));
    await loadAll(); render(); toast("Operação excluída."); assetDetail(o.assetId);
  };
  $m("#opsave").onclick = async () => {
    const t = normTicker($m("#optk").value);
    if (!t) return toast("Informe o ativo, ex.: $PETR4.");
    const q = +$m("#opq").value || 0, pr = +$m("#opp").value || 0, am = +$m("#opa").value || 0;
    if (kind === "provento" && !(am > 0)) return toast("Informe o valor recebido.");
    if ((kind === "compra" || kind === "venda") && (!(q > 0) || !(pr > 0))) return toast("Informe quantidade e preço.");
    if (kind === "ajuste" && !q) return toast("Informe a quantidade do ajuste.");
    let a = opId ? assetById(o.assetId) : assetByTicker(t);
    if (kind === "venda" && a) { const ps = posicao(a), atual = opId ? ps.qtd + (+o.qty || 0) : ps.qtd; if (q > atual + 1e-9) return toast("Você só tem " + fmtQtd(atual) + " " + t + "."); }
    const conta = kind === "ajuste" ? "" : $m("#opacc").value;
    await act((OP_NOME[kind] || "Operação") + " " + t, async () => {
      if (!a) {
        const cl = $m("#opcls").value;
        a = { id: uid(), ticker: t, name: "", cls: cl, currency: $m("#opcur").value, src: "", manualPrice: 0, cgId: CRIPTOS[t] || "" };
        await dbPut("assets", a);
      }
      await dbPut("invops", Object.assign({}, opId ? o : { id: uid() }, {
        assetId: a.id, kind, date: $m("#opdt").value || TODAY(), qty: kind === "provento" ? 0 : q, price: kind === "compra" || kind === "venda" ? pr : 0,
        fees: kind === "compra" || kind === "venda" ? (+$m("#opf").value || 0) : 0, amount: kind === "provento" ? am : 0,
        accountId: conta, cash: conta ? Math.abs(+$m("#opcash").value || 0) : 0, notes: $m("#opn").value.trim()
      }));
    });
    await loadAll(); closeModal(); render(); toast(OP_NOME[kind] + " de " + t + " registrada.");
    if (invFonte(a) !== "manual" && !a.priceAt) atualizarCotacoes(true).then(n => { if (n) render(); });
  };
}

/* ---- $ticker na entrada rápida: "$petr4 100 32,50", "$petr4 venda 50 40", "$hglg11 provento 85,20" ---- */
function parseInvQuick(txt) {
  const m = String(txt || "").trim().match(/^\$([A-Za-z0-9.-]{1,14})\s*(.*)$/);
  if (!m) return null;
  const t = normTicker(m[1]), resto = norm(m[2] || "");
  let kind = "compra";
  if (/\bvend/.test(resto)) kind = "venda";
  else if (/\b(provento|dividendo|jcp|rendimento|juros)/.test(resto)) kind = "provento";
  const nums = (m[2].match(/\d[\d.]*,\d+|\d+(\.\d+)?/g) || []).map(parseValorBR).filter(n => !isNaN(n));
  return kind === "provento" ? { ticker: t, kind, amount: nums[0] || 0 } : { ticker: t, kind, qty: nums[0] || 0, price: nums[1] || 0 };
}
function invQuickResumo(q) {
  const a = assetByTicker(q.ticker), cur = a ? (a.currency || "BRL") : invCls(adivinhaClasse(q.ticker))[2];
  if (q.kind === "provento") return "Proventos de " + q.ticker + (q.amount ? ": " + moneyC(q.amount, cur) : "");
  return OP_NOME[q.kind] + " de " + (q.qty ? fmtQtd(q.qty) + " " : "") + q.ticker + (q.price ? " a " + moneyC(q.price, cur) : "") + (a ? "" : " (ativo novo)");
}
function achaAtivos(q) {
  const nq = norm(String(q || "").replace(/^\$/, ""));
  if (!nq) return [];
  return (S.data.assets || []).filter(a => norm(a.ticker).startsWith(nq) || (nq.length >= 3 && norm(a.name).includes(nq)));
}

/* ---- ligações da tela (chamado por bindMain) ---- */
function bindInvest(m) {
  m.querySelectorAll("[data-patri]").forEach(el => { el.onclick = patrimonioModal; el.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); patrimonioModal(); } }; });
  m.querySelectorAll("[data-asset]").forEach(el => el.onclick = () => assetDetail(el.dataset.asset));
  const on = (id, fn) => { const e = m.querySelector("#" + id); if (e) e.onclick = fn; };
  on("invnovaop", () => opForm(null, {}));
  on("invnovoat", () => assetForm(null));
  on("invfontes", fontesCotacao);
  on("invcotar", async () => { ULTIMA_COTACAO = 0; toast("Atualizando cotações…"); await atualizarCotacoes(false); render(); });
}
