/* Agenda+ — Importação de extrato OFX/CSV e conciliação
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
/* ================= 10e. Importação de extrato e conciliação ================= */
function parseOFX(txt) {
  const out = [];
  const blocos = txt.split(/<STMTTRN>/i).slice(1);
  const campo = (b, tag) => { const m = b.match(new RegExp("<" + tag + ">([^<\\r\\n]*)", "i")); return m ? m[1].trim() : ""; };
  blocos.forEach(b => {
    const d = campo(b, "DTPOSTED").replace(/[^0-9]/g, "").slice(0, 8);
    const v = parseFloat(campo(b, "TRNAMT").replace(",", "."));
    if (d.length !== 8 || isNaN(v)) return;
    const desc = (campo(b, "MEMO") || campo(b, "NAME") || "Lançamento").replace(/\s+/g, " ").trim();
    out.push({ date: d.slice(0, 4) + "-" + d.slice(4, 6) + "-" + d.slice(6, 8), amount: v, desc: desc, fitid: campo(b, "FITID") });
  });
  return out;
}
function splitCSV(line, delim) {
  const out = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (c === delim && !q) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map(x => x.trim().replace(/^"|"$/g, ""));
}
function parseCSVRows(txt) {
  const linhas = txt.replace(/^\uFEFF/, "").split(/\r?\n/).filter(l => l.trim());
  if (!linhas.length) return { rows: [], delim: ";" };
  const cand = [";", ",", "\t", "|"];
  const delim = cand.reduce((a, d) => (linhas[0].split(d).length > linhas[0].split(a).length ? d : a), ";");
  return { rows: linhas.map(l => splitCSV(l, delim)), delim: delim };
}
function parseDataBR(v) {
  v = String(v).trim();
  let m = v.match(/^(\d{2})[/\-.](\d{2})[/\-.](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return y + "-" + m[2] + "-" + m[1]; }
  m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[0];
  m = v.match(/^(\d{8})$/);
  if (m) return v.slice(0, 4) + "-" + v.slice(4, 6) + "-" + v.slice(6, 8);
  return "";
}
function parseValorBR(v) {
  let s = String(v).replace(/[^\d,.\-+]/g, "").trim();
  if (!s) return NaN;
  if (s.indexOf(",") > -1) s = s.replace(/\./g, "").replace(",", ".");
  return parseFloat(s);
}
/* heurística: acha as colunas de data, descrição e valor */
function guessCols(rows) {
  const head = rows[0].map(x => norm(x));
  const acha = (alvos) => head.findIndex(h => alvos.some(a => h.includes(a)));
  let ci = { date: acha(["data", "date", "dt"]), desc: acha(["histor", "descri", "lancamento", "memo", "estabelec", "titulo"]), amount: acha(["valor", "amount", "montante", "credito", "debito"]) };
  const temHead = ci.date >= 0 && ci.amount >= 0;
  if (!temHead) {
    const corpo = rows[0];
    ci = { date: corpo.findIndex(c => parseDataBR(c)), desc: -1, amount: -1 };
    corpo.forEach((c, i) => { if (i !== ci.date && !isNaN(parseValorBR(c)) && /\d/.test(c) && ci.amount < 0) ci.amount = i; });
    ci.desc = corpo.findIndex((c, i) => i !== ci.date && i !== ci.amount && String(c).length > 3);
  }
  return { cols: ci, header: temHead };
}
const txnHash = (accId, t) => accId + "|" + t.date + "|" + t.amount.toFixed(2) + "|" + norm(t.desc).slice(0, 30);
const jaImportado = (accId, t) => S.data.imports.some(i => i.id === (t.fitid ? accId + "|" + t.fitid : txnHash(accId, t)));
/* Regra casa por texto (ou regex), e pode exigir faixa de valor, conta e tipo.
   Regras antigas (só "term") continuam valendo sem mudança. */
function regraCasa(r, desc, amount, accountId, kind) {
  const d = norm(desc);
  let bate;
  if (r.regex) { try { bate = new RegExp(r.term, "i").test(desc); } catch (e) { bate = false; } }
  else bate = d.includes(norm(r.term));
  if (!bate) return false;
  const v = Math.abs(+amount || 0);
  if (r.min != null && r.min !== "" && v < +r.min) return false;
  if (r.max != null && r.max !== "" && v > +r.max) return false;
  if (r.accountId && accountId && r.accountId !== accountId) return false;
  if (r.kind && kind && r.kind !== kind) return false;
  return true;
}
function regraPara(desc, amount, accountId, kind) {
  const cands = S.data.rules.filter(r => regraCasa(r, desc, amount, accountId, kind));
  /* a mais específica ganha: com faixa de valor e conta na frente das genéricas */
  return cands.sort((a, b) => (peso(b) - peso(a)) || (String(b.term).length - String(a.term).length))[0] || null;
  function peso(r) { return (r.min != null && r.min !== "" ? 2 : 0) + (r.max != null && r.max !== "" ? 2 : 0) + (r.accountId ? 3 : 0) + (r.kind ? 1 : 0); }
}
/* Procura o previsto correspondente. Primeiro exato; depois aproximado
   (até 2% ou R$ 5 de diferença), sinalizando que houve ajuste. */
function candidatoConciliacao(accId, t, dias) {
  const alvo = Math.abs(t.amount), kind = t.amount >= 0 ? "receita" : "despesa";
  const janela = dias || 7;
  const base = S.data.finance.filter(f => f.accountId === accId && !f.paidAt && f.kind === kind &&
    Math.abs((pd(f.due) - pd(t.date)) / 86400000) <= janela);
  const perto2 = (f) => Math.abs((+f.amount || 0) - alvo);
  const exato = base.filter(f => perto2(f) <= 0.02);
  if (exato.length) return { f: maisProximo(exato, t), tipo: "exato", dif: 0 };
  const tol = Math.max(5, alvo * 0.02);
  const aprox = base.filter(f => perto2(f) <= tol);
  if (aprox.length) { const f = maisProximo(aprox, t); return { f: f, tipo: "aproximado", dif: Math.round((alvo - (+f.amount || 0)) * 100) / 100 }; }
  const maiores = base.filter(f => (+f.amount || 0) > alvo + tol);
  if (maiores.length) { const f = maisProximo(maiores, t); return { f: f, tipo: "parcial", dif: Math.round(((+f.amount || 0) - alvo) * 100) / 100 }; }
  return null;
  function maisProximo(arr, t2) { return arr.slice().sort((a, b) => Math.abs(pd(a.due) - pd(t2.date)) - Math.abs(pd(b.due) - pd(t2.date)))[0]; }
}

function importStatement() {
  const contas = S.data.accounts;
  if (!contas.length) return toast("Cadastre uma conta antes de importar.");
  showModal('<div class="mh"><h3>⤒ Importar extrato</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    '<div class="hint">Aceita <b>OFX</b> (padrão dos bancos brasileiros) e <b>CSV</b> do banco ou da fatura do cartão. Nada sai do seu dispositivo.</div>' +
    fld("Conta / cartão do extrato", accountOptions("", "impacc")) +
    '<button class="btn ghost" id="pickfile">📂 Escolher arquivo (.ofx ou .csv)</button>' +
    '<div id="ruleslist"></div>' +
    '</div><div class="mf"><button class="btn ghost" id="rulesbtn">⚙ Regras de categorização</button><button class="btn" data-close>Fechar</button></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#rulesbtn").onclick = rulesManager;
  MD().querySelector("#pickfile").onclick = () => {
    const accId = MD().querySelector('[name="impacc"]').value;
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = ".ofx,.csv,.txt,text/csv";
    inp.onchange = async () => {
      const file = inp.files[0]; if (!file) return;
      const txt = await file.text();
      const ofx = /<STMTTRN>/i.test(txt);
      let txns = [];
      if (ofx) txns = parseOFX(txt);
      else {
        const { rows } = parseCSVRows(txt);
        const { cols, header } = guessCols(rows);
        if (cols.date < 0 || cols.amount < 0) return toast("Não consegui identificar as colunas de data e valor no CSV.");
        rows.slice(header ? 1 : 0).forEach(r => {
          const d = parseDataBR(r[cols.date]), v = parseValorBR(r[cols.amount]);
          if (!d || isNaN(v) || v === 0) return;
          txns.push({ date: d, amount: v, desc: (r[cols.desc] || "Lançamento").trim(), fitid: "" });
        });
      }
      if (!txns.length) return toast("Nenhum lançamento encontrado no arquivo.");
      reconcileScreen(accId, txns, file.name);
    };
    inp.click();
  };
}

function reconcileScreen(accId, txns, fileName) {
  const linhas = txns.sort((a, b) => a.date.localeCompare(b.date)).map((t, i) => {
    const dup = jaImportado(accId, t);
    const c = dup ? null : candidatoConciliacao(accId, t);
    const regra = regraPara(t.desc, t.amount, accId, t.amount >= 0 ? "receita" : "despesa");
    return { i: i, t: t, dup: dup, match: c ? c.f : null, tipo: c ? c.tipo : "", dif: c ? c.dif : 0, cat: regra ? regra.cat : "", acao: dup ? "ign" : (c && c.tipo !== "parcial") ? "conc" : "novo" };
  });
  const novos = linhas.filter(l => l.acao === "novo").length, conc = linhas.filter(l => l.acao === "conc").length, dups = linhas.filter(l => l.dup).length;
  const linhaHTML = l => {
    const t = l.t, rec = t.amount >= 0;
    return '<div class="improw' + (l.dup ? " dup" : "") + '">' +
      '<div class="id">' + fmtBR(t.date) + '</div>' +
      '<div class="ix" title="' + esc(t.desc) + '">' + esc(t.desc) + '</div>' +
      '<div class="iv ' + (rec ? "pos" : "neg") + '">' + money(t.amount) + "</div>" +
      '<div class="ia"><select data-imp="' + l.i + '">' +
      '<option value="ign"' + (l.acao === "ign" ? " selected" : "") + ">Ignorar" + (l.dup ? " (já importado)" : "") + "</option>" +
      (l.match ? '<option value="conc"' + (l.acao === "conc" ? " selected" : "") + ">" +
        (l.tipo === "parcial" ? "Baixa parcial: " : l.tipo === "aproximado" ? "Conciliar ajustando: " : "Conciliar: ") + esc(l.match.desc.slice(0, 24)) +
        (l.dif ? " (" + (l.dif > 0 ? "+" : "") + money(l.dif) + ")" : "") + "</option>" : "") +
      '<option value="novo"' + (l.acao === "novo" ? " selected" : "") + ">Criar novo lançamento</option></select></div>" +
      '<div class="ic2"><select data-impcat="' + l.i + '"' + (l.acao === "novo" ? "" : " disabled") + ">" +
      '<option value="">Sem categoria</option>' + catOptions(l.cat, rec ? "receita" : "despesa") + "</select></div></div>";
  };
  showModal('<div class="mh"><h3>⤒ Conciliação — ' + esc(fileName) + '</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    '<div class="stats" style="margin:0">' + stat("Linhas lidas", txns.length, "bra", "#") + stat("A conciliar", conc, "pos", "⇄") +
    stat("Novos", novos, "wrn", "+") + stat("Duplicados", dups, "", "=") + "</div>" +
    '<div class="hint">Conta: <b>' + esc(accName(accId)) + "</b>. Comparei valor e data (± 7 dias) com o que estava em aberto. " +
    "Diferença de até 2% ou R$ 5 vira ajuste de juros/desconto; extrato menor que o previsto vira baixa parcial com saldo remanescente.</div>" +
    '<div class="improw head"><div class="id">Data</div><div class="ix">Descrição</div><div class="iv">Valor</div><div class="ia">Ação</div><div class="ic2">Categoria</div></div>' +
    '<div id="implist">' + linhas.map(linhaHTML).join("") + "</div>" +
    '<label class="switch"><input type="checkbox" id="mkrules" checked> Lembrar as categorias escolhidas como regra para as próximas importações</label>' +
    '</div><div class="mf"><button class="btn ghost" data-close>Cancelar</button><button class="btn" id="okimp">Aplicar</button></div>', true);
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelectorAll("[data-imp]").forEach(sel => sel.onchange = () => {
    const l = linhas[+sel.dataset.imp]; l.acao = sel.value;
    const cs = MD().querySelector('[data-impcat="' + l.i + '"]'); if (cs) cs.disabled = l.acao !== "novo";
  });
  MD().querySelectorAll("[data-impcat]").forEach(sel => sel.onchange = () => { linhas[+sel.dataset.impcat].cat = sel.value; });
  MD().querySelector("#okimp").onclick = async () => {
    const mkrules = MD().querySelector("#mkrules").checked;
    const now = new Date().toISOString();
    let nConc = 0, nNovo = 0, nRegra = 0, bloq = 0, nParcial = 0, nAjuste = 0;
    for (const l of linhas) {
      const t = l.t;
      if (l.acao === "ign") continue;
      if (isClosed(t.date)) { bloq++; continue; }
      if (l.acao === "conc" && l.match) {
        const pago = Math.abs(t.amount), previsto = +l.match.amount || 0;
        if (l.tipo === "parcial") {
          /* pagou menos que o previsto: baixa o valor pago e deixa o resto em aberto */
          await dbPut("finance", Object.assign({}, l.match, { amount: pago, paidAt: t.date, paidAmount: pago, notes: (l.match.notes || "") }));
          const resto = Math.round((previsto - pago) * 100) / 100;
          if (resto > 0.01) await dbPut("finance", Object.assign({}, l.match, {
            id: uid(), amount: resto, paidAt: "", paidAmount: "", seq: 1, total: 1, groupId: "",
            desc: l.match.desc + " (saldo)", notes: "Saldo remanescente após baixa parcial de " + fmtBR(t.date), createdAt: now
          }));
          nParcial++;
        } else {
          const dif = Math.round((pago - previsto) * 100) / 100;
          await dbPut("finance", Object.assign({}, l.match, {
            paidAt: t.date, paidAmount: pago,
            interest: dif > 0 ? dif : 0, discount: dif < 0 ? -dif : 0
          }));
          if (dif) nAjuste++;
          nConc++;
        }
      } else if (l.acao === "novo") {
        const rec = t.amount >= 0;
        await dbPut("finance", {
          id: uid(), kind: rec ? "receita" : "despesa", desc: t.desc, amount: Math.abs(t.amount), due: t.date,
          cat: l.cat || (rec ? "Outros" : "Outros"), accountId: accId, account: accName(accId), tripId: "",
          paidAt: t.date, paidAmount: Math.abs(t.amount), interest: 0, discount: 0, myShare: 100, sharedWith: "",
          seq: 1, total: 1, groupId: "", notes: "Importado de extrato", importedAt: now, revisar: true, createdAt: now
        });
        nNovo++;
        if (mkrules && l.cat) {
          const termo = t.desc.replace(/\d{2,}/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 2).join(" ");
          if (termo.length >= 3 && !S.data.rules.some(r => norm(r.term) === norm(termo))) {
            await dbPut("rules", { id: uid(), term: termo, cat: l.cat, createdAt: now }); nRegra++;
          }
        }
      }
      await dbPut("imports", { id: t.fitid ? accId + "|" + t.fitid : txnHash(accId, t), accId: accId, date: t.date, at: now });
    }
    await loadAll(); closeModal(); render();
    toast(nConc + " conciliado(s)" + (nAjuste ? " (" + nAjuste + " com ajuste)" : "") + (nParcial ? ", " + nParcial + " baixa(s) parcial(is)" : "") +
      ", " + nNovo + " novo(s)" + (nRegra ? ", " + nRegra + " regra(s)" : "") + (bloq ? " · " + bloq + " em mês fechado" : "") + ".");
  };
}

function rulesManager() {
  const list = S.data.rules.slice().sort((a, b) => a.term.localeCompare(b.term));
  const desc = r => esc(r.term) + (r.regex ? " (regex)" : "") +
    (r.min || r.max ? " · " + (r.min ? "de " + money(r.min) : "") + (r.max ? " até " + money(r.max) : "") : "") +
    (r.accountId ? " · " + esc(accName(r.accountId)) : "") + (r.kind ? " · " + (r.kind === "receita" ? "entradas" : "saídas") : "");
  showModal('<div class="mh"><h3>⚙ Regras de categorização</h3><button class="ic" data-close aria-label="Fechar">✕</button></div><div class="mb">' +
    '<div class="hint">A regra casa pela descrição do extrato e pode ser restringida por faixa de valor, conta e tipo. A mais específica vence.</div>' +
    '<div class="g2">' + fld("Termo ou expressão", '<input id="rterm" placeholder="Ex.: NEOENERGIA ou ^UBER.*">') +
    fld("Categoria", '<select id="rcat">' + catOptions("", "despesa") + "</select>") + "</div>" +
    '<div class="g3">' + fld("Valor mínimo", '<input type="number" id="rmin" step="0.01" min="0" placeholder="opcional">') +
    fld("Valor máximo", '<input type="number" id="rmax" step="0.01" min="0" placeholder="opcional">') +
    fld("Tipo", '<select id="rkind"><option value="">Qualquer</option><option value="despesa">Saídas</option><option value="receita">Entradas</option></select>') + "</div>" +
    '<div class="g2">' + fld("Conta/cartão", '<select id="racc"><option value="">Qualquer</option>' + S.data.accounts.map(a2 => '<option value="' + a2.id + '">' + esc(a2.name) + "</option>").join("") + "</select>") +
    '<label class="switch" style="align-self:end;padding-bottom:9px"><input type="checkbox" id="rregex"> Tratar como expressão regular</label></div>' +
    '<button class="btn ghost" id="raddbtn">+ Adicionar regra</button>' +
    (list.length ? list.map(r => '<div class="row" style="border-left-color:var(--brand);padding:6px 9px"><div class="grow"><div class="t1" style="font-size:13px">' +
      desc(r) + ' → <b>' + esc(r.cat) + '</b></div></div><button class="mini-btn" data-rmrule="' + r.id + '" aria-label="Excluir regra">✕</button></div>').join("")
      : empty("Nenhuma regra ainda. Elas são criadas sozinhas quando você categoriza uma importação.")) +
    '</div><div class="mf"><button class="btn ghost" id="rtest">Testar regras</button><button class="btn" data-close>Fechar</button></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#raddbtn").onclick = async () => {
    const g = id => MD().querySelector("#" + id).value.trim();
    const t = g("rterm"), c = g("rcat");
    if (!t || !c) return toast("Informe o termo e a categoria.");
    if (MD().querySelector("#rregex").checked) { try { new RegExp(t); } catch (e) { return toast("Expressão regular inválida."); } }
    await act("criar regra", () => dbPut("rules", {
      id: uid(), term: t, cat: c, min: g("rmin"), max: g("rmax"), kind: g("rkind"),
      accountId: g("racc"), regex: MD().querySelector("#rregex").checked, createdAt: new Date().toISOString()
    }));
    await loadAll(); rulesManager(); toast("Regra criada.");
  };
  MD().querySelectorAll("[data-rmrule]").forEach(b => b.onclick = async () => {
    await act("excluir regra", () => dbDel("rules", b.dataset.rmrule));
    await loadAll(); rulesManager();
  });
  MD().querySelector("#rtest").onclick = () => {
    const amostra = S.data.finance.slice(-40);
    const acertos = amostra.filter(f => { const r = regraPara(f.desc, f.amount, f.accountId, f.kind); return r && r.cat === f.cat; }).length;
    const pegou = amostra.filter(f => regraPara(f.desc, f.amount, f.accountId, f.kind)).length;
    toast("Nos últimos " + amostra.length + " lançamentos: " + pegou + " casaram alguma regra, " + acertos + " na categoria atual.");
  };
}
