/* Agenda+ — Captura do banco, links que criam lançamentos e fila "Para revisar"
   Parte do build: src/*.js é concatenado em index.html por build.mjs.

   - parseBanco(texto): lê notificação/SMS de banco ("Compra aprovada R$ 45,90
     em PADARIA X", "Você recebeu um Pix de R$ 100,00 de FULANO"…).
   - colarDoBanco(texto): janela com o texto, a prévia editável e "Lançar".
   - Links: ?banco=<texto> abre essa janela; ?add=<texto> abre a entrada rápida;
     ?novo=despesa|receita|tarefa|compromisso abre o formulário; #dia, #financeiro…
     trocam de tela. Servem para os atalhos do ícone e para Tasker/MacroDroid.
   - Lançamentos que chegam por aqui (e pela importação de extrato) ficam com
     revisar:true e aparecem no card "Para revisar" do Meu dia. */
/* ================= 10g. Captura do banco e fila de revisão ================= */

const METODOS = [["", "Não informado"], ["pix", "Pix"], ["debito", "Débito"], ["credito", "Crédito"], ["dinheiro", "Dinheiro"],
  ["boleto", "Boleto"], ["transferencia", "Transferência / TED"], ["vale", "Vale (VR/VA)"]];
const metodoNome = k => (METODOS.find(m => m[0] === k) || METODOS[0])[1];
const metodoOptions = sel => METODOS.map(m => '<option value="' + m[0] + '"' + (m[0] === (sel || "") ? " selected" : "") + ">" + m[1] + "</option>").join("");

const BANCOS_CONHECIDOS = ["nubank", "nu pagamentos", "itau", "inter", "wise", "bradesco", "santander", "caixa", "banco do brasil", "c6", "picpay", "mercado pago", "neon", "next", "sicoob", "sicredi", "btg", "xp"];
function parseBanco(textoOriginal) {
  const texto = String(textoOriginal || "").replace(/\s+/g, " ").trim();
  if (!texto) return null;
  const n = norm(texto);
  const mv = texto.match(/R\$\s*-?\s*(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2}|\d+(?:\.\d{2})?)/i) || texto.match(/\b(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})\b/);
  if (!mv) return null;
  const amount = parseValorBR(mv[1]);
  if (!(amount > 0)) return null;
  const receita = /\b(recebeu|recebido|recebida|credito em conta|creditado|deposito|estorno|reembolso|cashback|rendimento|salario)\b/.test(n)
    && !/\b(compra|pagamento efetuado|pix enviado|enviou)\b/.test(n);
  let metodo = "";
  if (/\bpix\b/.test(n)) metodo = "pix";
  else if (/\bcredito\b|\bcartao\b(?!.*debito)|fatura/.test(n) && !/credito em conta/.test(n)) metodo = "credito";
  else if (/\bdebito\b/.test(n)) metodo = "debito";
  else if (/\bboleto\b/.test(n)) metodo = "boleto";
  else if (/\bted\b|\bdoc\b|transferencia/.test(n)) metodo = "transferencia";
  /* quem/onde: "em LOJA", "para FULANO", "de FULANO" — até pontuação ou palavra de corte */
  const corte = "(?=\\s*(?:[.,;!]|\\bpara o\\b|\\bno cart|\\bcom final|\\bàs\\b|\\bas \\d|\\bem \\d|\\bfinal \\d|\\bvalor\\b|\\bdia \\d|$))";
  const primeiro = (re, ruim) => { for (const m of texto.matchAll(re)) { const v = m[1].replace(/^(o|a|os|as)\s+/i, "").trim(); if (v && !(ruim && ruim.test(v))) return v; } return ""; };
  const RUIM = /^(sua|seu)\b|^conta$|^cart|^R\$|^\d/i;
  let onde = receita
    ? primeiro(new RegExp("\\b(?:de|do|da)\\s+(?!R\\$|\\d)([^.,;!]{2,60}?)" + corte, "gi"), RUIM)
    : primeiro(new RegExp("\\b(?:em|no|na)\\s+(?!R\\$|\\d)([^.,;!]{2,60}?)" + corte, "gi"), RUIM) ||
      primeiro(new RegExp("\\bpara\\s+(?!o cart|R\\$|\\d)([^.,;!]{2,60}?)" + corte, "gi"), RUIM) ||
      primeiro(/pagamento(?:\s+efetuado|\s+realizado)?\s*(?:de\s+|a\s+|:\s*)?([A-Za-zÀ-ú][^.,;!]{2,60}?)\s*(?:[.,;!]|$)/gi, RUIM);
  onde = onde.replace(/\s+(no|na|em)\s+(seu|sua).*$/i, "").trim();
  if (!onde) { const k = (n.match(/\b(salario|estorno|reembolso|cashback|rendimento|deposito)\b/) || [])[1]; if (k) onde = { salario: "Salário", deposito: "Depósito" }[k] || k; }
  /* data dd/mm(/aaaa); senão hoje */
  let due = TODAY();
  const md = texto.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (md && +md[1] <= 31 && +md[2] <= 12) { const y = md[3] ? (md[3].length === 2 ? "20" + md[3] : md[3]) : String(pd(TODAY()).getFullYear()); due = y + "-" + pad(+md[2]) + "-" + pad(+md[1]); if (due > addDays(TODAY(), 1)) due = TODAY(); }
  /* conta: banco citado no texto; crédito → cartão desse banco */
  let accountId = "";
  const banco = BANCOS_CONHECIDOS.find(b => n.includes(b));
  const fin = (texto.match(/final\s*(\d{4})/i) || [])[1];
  const candidatas = S.data.accounts.filter(a => !a.archived);
  const porNome = arr => arr.find(a => banco && norm(a.name).includes(banco.split(" ")[0])) || null;
  if (fin) { const a = candidatas.find(x => String(x.name + " " + (x.notes || "") + " " + (x.last4 || "")).includes(fin)); if (a) accountId = a.id; }
  if (!accountId && metodo === "credito") { const c = porNome(cards()) || (cards().length === 1 ? cards()[0] : null); if (c) accountId = c.id; }
  if (!accountId) { const a = porNome(cashAccounts()); if (a) accountId = a.id; }
  if (!accountId) accountId = (metodo === "credito" && cards()[0] ? cards()[0].id : (cashAccounts().filter(naCaixa)[0] || cashAccounts()[0] || {}).id) || "";
  const titulo = t => t.toLowerCase().split(" ").map((w, i) => (w.length > 2 || i === 0) ? w.charAt(0).toUpperCase() + w.slice(1) : w).join(" ");
  const desc = onde ? titulo(onde) : (receita ? "Entrada" : "Compra") + (metodo ? " " + metodoNome(metodo).split(" ")[0] : "");
  const regra = regraPara(desc);
  return { kind: receita ? "receita" : "despesa", amount, desc, due, metodo, accountId, cat: regra ? regra.cat : "", texto };
}

function colarDoBanco(textoInicial) {
  showModal('<div class="mh"><h3>📲 Colar do banco</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    '<div class="hint">Cole a notificação, o SMS ou o comprovante do banco. O app separa valor, loja/pessoa, data e conta — confira e lance.</div>' +
    '<textarea id="bktxt" rows="3" placeholder="Ex.: Compra aprovada no cartão final 1234 de R$ 45,90 em PADARIA X">' + esc(textoInicial || "") + "</textarea>" +
    '<div class="accbtns" style="margin:6px 0 4px"><button type="button" class="btn sm ghost" id="bkclip">Colar da área de transferência</button></div>' +
    '<div id="bkprev"></div></div><div class="mf"><button class="btn ghost" data-close>Cancelar</button>' +
    '<button class="btn ghost" id="bkrev">Lançar e revisar depois</button><button class="btn" id="bkok">Lançar</button></div>');
  const M = MD(), $m = s => M.querySelector(s);
  M.querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  let q = null;
  const desenha = () => {
    q = parseBanco($m("#bktxt").value);
    if (!q) { $m("#bkprev").innerHTML = $m("#bktxt").value.trim() ? '<div class="hint wrn">Não achei um valor em reais nesse texto.</div>' : ""; return; }
    $m("#bkprev").innerHTML = '<div class="segm" id="bkkind"><button type="button" data-k="despesa" class="' + (q.kind === "despesa" ? "on" : "") + '">↓ Saída</button>' +
      '<button type="button" data-k="receita" class="' + (q.kind === "receita" ? "on" : "") + '">↑ Entrada</button></div>' +
      '<div class="g2">' + fld("Descrição", '<input id="bkdesc" value="' + esc(q.desc) + '">') + fld("Valor (R$)", '<input type="number" step="0.01" id="bkval" value="' + q.amount + '">') + "</div>" +
      '<div class="g2">' + fld("Data", '<input type="date" id="bkdue" value="' + q.due + '">') + fld("Meio de pagamento", '<select id="bkmet">' + metodoOptions(q.metodo) + "</select>") + "</div>" +
      '<div class="g2">' + fld("Categoria", '<select id="bkcat">' + catOptions(q.cat || "", q.kind) + "</select>") + fld("Conta / cartão", accountOptions(q.accountId).replace('name="accountId"', 'id="bkacc"')) + "</div>";
    M.querySelectorAll("#bkkind [data-k]").forEach(b => b.onclick = () => {
      q.kind = b.dataset.k; M.querySelectorAll("#bkkind button").forEach(x => x.classList.toggle("on", x === b));
      const c = $m("#bkcat").value; $m("#bkcat").innerHTML = catOptions(c, q.kind);
    });
  };
  $m("#bktxt").oninput = desenha;
  $m("#bkclip").onclick = async () => {
    try { const t = await navigator.clipboard.readText(); if (t) { $m("#bktxt").value = t; desenha(); } else toast("A área de transferência está vazia."); }
    catch (e) { toast("O navegador não liberou a área de transferência. Toque e segure no campo e escolha Colar."); }
  };
  const lanca = async (revisar) => {
    if (!q) return toast("Cole um texto com valor em reais.");
    const amount = +$m("#bkval").value || 0, due = $m("#bkdue").value || TODAY(), accountId = $m("#bkacc").value;
    if (!(amount > 0)) return toast("Informe o valor.");
    if (isClosed(due)) return toast("Esse mês está fechado.");
    const pago = due <= TODAY();
    const now = new Date().toISOString();
    await act("lançar do banco", () => dbPut("finance", {
      id: uid(), kind: q.kind, desc: $m("#bkdesc").value.trim() || q.desc, amount, due, cat: $m("#bkcat").value || "Outros",
      accountId, account: accName(accountId), tripId: "", paidAt: pago && !isCard(accById(accountId)) ? due : "", paidAmount: pago && !isCard(accById(accountId)) ? amount : "",
      interest: 0, discount: 0, myShare: 100, sharedWith: "", seq: 1, total: 1, groupId: "", metodo: $m("#bkmet").value,
      notes: "Do banco: " + q.texto.slice(0, 200), revisar: !!revisar, createdAt: now
    }));
    await loadAll(); closeModal(); render(); toast((q.kind === "receita" ? "Entrada" : "Saída") + " de " + money(amount) + " lançada" + (revisar ? " — está em \"Para revisar\"." : "."));
  };
  $m("#bkok").onclick = () => lanca(false);
  $m("#bkrev").onclick = () => lanca(true);
  desenha();
  if (!textoInicial) setTimeout(() => $m("#bktxt").focus(), 50);
}

/* ---- links: atalhos do ícone, Tasker/MacroDroid, compartilhamentos ---- */
const VIEWS_HASH = { mes: "mes", calendario: "mes", semana: "semana", dia: "dia", hoje: "dia", tarefas: "tarefas", financeiro: "financeiro", financas: "financeiro",
  investimentos: "financeiro", viagens: "viagens", relatorios: "relatorios", config: "config", configuracoes: "config" };
function rotaURL() {
  let usou = false;
  try {
    const u = new URL(location.href), p = u.searchParams;
    const h = norm(decodeURIComponent((u.hash || "").replace(/^#/, "")));
    if (h && VIEWS_HASH[h]) { if (h === "investimentos") S.fin.tab = "invest"; setView(VIEWS_HASH[h]); usou = true; }
    const banco = p.get("banco"), add = p.get("add"), novo = norm(p.get("novo") || ""), txt = p.get("text") || p.get("texto");
    if (banco !== null) { colarDoBanco(banco || txt || ""); usou = true; }
    else if (add) { openPalette(add); usou = true; }
    else if (novo) {
      const tipo = { despesa: "fin", receita: "fin", saida: "fin", entrada: "fin", lancamento: "fin", tarefa: "task", compromisso: "event", evento: "event" }[novo];
      if (tipo) { openForm(tipo, null, tipo === "fin" ? { kind: /receita|entrada/.test(novo) ? "receita" : "despesa", due: TODAY() } : { date: TODAY() }); usou = true; }
    } else if (txt) { colarDoBanco(txt); usou = true; }
    if (usou || u.search || u.hash) history.replaceState(null, "", u.pathname);
  } catch (e) { }
  return usou;
}
window.addEventListener("hashchange", rotaURL);

/* ---- fila "Para revisar" ---- */
const paraRevisar = () => S.data.finance.filter(f => f.revisar).sort((a, b) => (b.due || "").localeCompare(a.due || ""));
function cardRevisar() {
  const fila = paraRevisar();
  if (!fila.length) return "";
  const linhas = fila.slice(0, 12).map(f => '<div class="row revrow" data-rev="' + f.id + '" style="border-left-color:' + (f.kind === "receita" ? "var(--in)" : "var(--out)") + '">' +
    '<div class="grow"><div class="t1">' + esc(f.desc) + '</div><div class="t2"><span>' + fmtBR(f.due) + "</span><span>" + esc(accName(f.accountId)) + "</span>" +
    (f.metodo ? "<span>" + metodoNome(f.metodo) + "</span>" : "") + "</div>" +
    '<select class="revcat" aria-label="Categoria de ' + esc(f.desc) + '">' + catOptions(f.cat, f.kind) + "</select></div>" +
    '<div class="val ' + (f.kind === "receita" ? "pos" : "neg") + '">' + money(f.amount) + "</div>" +
    '<div class="revbtns"><button class="ic" data-revok="' + f.id + '" title="Confirmar" aria-label="Confirmar">✓</button>' +
    '<button class="ic" data-open="finance:' + f.id + '" title="Editar" aria-label="Editar">✎</button></div></div>').join("");
  return card("📥 Para revisar", fila.length, '<div class="hint" style="margin-bottom:8px">Chegaram por notificação, link ou extrato. Ajuste a categoria e confirme.</div>' + linhas +
    (fila.length > 12 ? '<div class="hint">+ ' + (fila.length - 12) + " na fila</div>" : ""), '<button class="btn sm" id="revall">Confirmar todos</button>') + "<div style='height:12px'></div>";
}
function bindRevisar(m) {
  m.querySelectorAll("[data-revok]").forEach(b => b.onclick = async (e) => {
    e.stopPropagation();
    const f = S.data.finance.find(x => x.id === b.dataset.revok); if (!f) return;
    const sel = b.closest(".revrow").querySelector(".revcat");
    await act("revisar lançamento", () => dbPut("finance", Object.assign({}, f, { cat: sel ? sel.value : f.cat, revisar: false })));
    await loadAll(); render();
  });
  m.querySelectorAll(".revcat").forEach(s => { s.onclick = e => e.stopPropagation(); });
  const all = m.querySelector("#revall");
  if (all) all.onclick = async () => {
    const cats = {};
    m.querySelectorAll(".revrow").forEach(r => { const s = r.querySelector(".revcat"); if (s) cats[r.dataset.rev] = s.value; });
    const fila = paraRevisar();
    await act("confirmar revisão", async () => { for (const f of fila) await dbPut("finance", Object.assign({}, f, { cat: cats[f.id] || f.cat, revisar: false })); });
    await loadAll(); render(); toast(fila.length + " lançamento(s) confirmados.");
  };
}
