/* Agenda+ — Detalhe do cartão, extrato da conta, transferência e Configurações
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
/* ============ Detalhe do cartão ============ */
function blocoFatura(inv, rotulo) {
  if (!inv) return '<div class="fatbox vazio"><span class="accl">' + rotulo + "</span><b>—</b><span class=\"accl\">sem lançamentos</span></div>";
  const paga = inv.pay && inv.pay.paidAt;
  const atrasada = !paga && inv.dueDate < TODAY();
  return '<div class="fatbox" data-invoice="' + inv.key + '"><span class="accl">' + rotulo + "</span>" +
    '<b class="' + (paga ? "pos" : atrasada ? "neg" : "") + '">' + money(inv.total) + "</b>" +
    '<span class="accl">' + (paga ? "paga " + fmtBR(inv.pay.paidAt) : "vence " + fmtBR(inv.dueDate)) +
    " · " + inv.items.length + " item(ns)</span></div>";
}
function showCard(id) {
  const c = accById(id);
  if (!c || !isCard(c)) return;
  const r = cartaoResumo(c), cor = accColor(c);
  const paga = r.atual && r.atual.pay && r.atual.pay.paidAt;
  showModal('<div class="mh"><h3><span class="accic" style="--ac:' + cor + '">' + accIconH(c) + "</span> " + esc(c.name) +
    '</h3><button class="ic" data-close aria-label="Fechar">✕</button></div><div class="mb">' +
    '<div class="hint">Fecha dia ' + (c.closeDay || 28) + " · vence dia " + (c.dueDay || 5) +
    (c.payAccountId ? " · debita em " + esc(accName(c.payAccountId)) : " · conta de débito não definida") + "</div>" +
    '<div class="stats" style="margin:0">' +
    stat("Fatura atual", money(r.atual ? r.atual.total : 0), paga ? "pos" : "neg", "💳") +
    stat("Limite", r.lim ? money(r.lim) : "—", "bra", "≡") +
    stat("Limite usado", money(r.used), r.used ? "neg" : "", "▮") +
    stat("Limite disponível", r.lim ? money(r.livre) : "—", r.lim && r.livre <= 0 ? "neg" : "pos", "◻") + "</div>" +
    (r.lim ? '<div class="bar"><i class="' + (r.used > r.lim ? "over" : "") + '" style="width:' + r.pct + "%;background:" + (r.used > r.lim ? "var(--out)" : cor) + '"></i></div>' +
      '<div class="hint">' + r.pct.toFixed(0) + "% do limite comprometido com faturas ainda não pagas.</div>" : "") +
    '<div class="glabel"><span>Faturas</span></div>' +
    '<div class="fatgrid">' + blocoFatura(r.anterior, "Fatura anterior") + blocoFatura(r.atual, "Fatura atual") + blocoFatura(r.proxima, "Próxima fatura") + "</div>" +
    '<div class="accflow" style="margin-top:9px">' +
    '<div><span>Lançamentos futuros (depois da próxima fatura)</span><b class="' + (r.futurasTot ? "neg" : "") + '">' + money(r.futurasTot) + "</b></div>" +
    '<div><span>Faturas futuras já lançadas</span><b>' + r.futuras.length + "</b></div></div>" +
    (r.futuras.length ? '<div class="glabel"><span>Faturas futuras</span></div>' + r.futuras.slice(0, 12).map(rowInvoice).join("") : "") +
    (r.atual && r.atual.items.length ? '<div class="glabel"><span>Lançamentos da fatura atual</span></div>' +
      r.atual.items.slice().sort((a, b) => a.due.localeCompare(b.due)).map(rowFn).join("") : "") +
    '</div><div class="mf"><button type="button" class="btn ghost" data-editacc="' + c.id + '">✎ Editar cartão</button>' +
    '<div style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn ghost" data-close>Fechar</button>' +
    (r.atual && r.atual.total > 0 ? '<button class="btn" data-pi="' + r.atual.key + '">' + (paga ? "Desfazer pagamento" : "Pagar fatura") + "</button>" : "") +
    "</div></div>");
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelectorAll("[data-open]").forEach(el => el.onclick = () => { const [st, i] = el.dataset.open.split(":"); openForm(STORE2TYPE[st], i); });
  MD().querySelectorAll("[data-invoice]").forEach(el => el.onclick = () => showInvoice(el.dataset.invoice));
  MD().querySelectorAll("[data-payinv]").forEach(el => el.onclick = (e) => { e.stopPropagation(); payInvoice(el.dataset.payinv); });
  MD().querySelector("[data-editacc]").onclick = () => openForm("acc", c.id);
  const pi = MD().querySelector("[data-pi]");
  if (pi) pi.onclick = () => payInvoice(pi.dataset.pi);
}

/* ============ Extrato da conta ============ */
function showAccount(id) {
  const a = accById(id);
  if (!a) return;
  const cur = accCur(a), t0 = TODAY();
  const de = addDays(t0, -60), ate = addDays(t0, 60);
  const movs = cashMoves(de, ate).filter(m => m.accId === id).sort((a2, b2) => b2.date.localeCompare(a2.date));
  const saldo = (balanceByAccount(t0))[id] || 0;
  const f = monthFlow(id);
  showModal('<div class="mh"><h3><span class="accic" style="--ac:' + accColor(a) + '">' + accIconH(a) + "</span> " + esc(a.name) +
    '</h3><button class="ic" data-close aria-label="Fechar">✕</button></div><div class="mb">' +
    '<div class="stats" style="margin:0">' +
    stat("Saldo hoje", moneyC(saldo, cur), saldo >= 0 ? "pos" : "neg", "◎") +
    (cur !== "BRL" ? stat("Em reais", toBRL(saldo, a) != null ? money(toBRL(saldo, a)) : "sem cotação", "bra", "R$") : stat("Tipo", ACC_LABEL(a.type), "", "🏦")) +
    stat("A sair neste mês", moneyC(f.pendOut, cur), f.pendOut ? "neg" : "", "↓") +
    stat("A entrar neste mês", moneyC(f.pendIn, cur), f.pendIn ? "pos" : "", "↑") + "</div>" +
    '<div class="hint">Saldo inicial ' + moneyC(a.opening, cur) + (a.openingDate ? " em " + fmtBR(a.openingDate) : "") + "." +
    (cur !== "BRL" ? " " + fxTexto() : "") + "</div>" +
    '<div class="glabel"><span>Movimentos — 60 dias antes e depois de hoje</span></div>' +
    (movs.length ? movs.map(m =>
      '<div class="row" style="border-left-color:' + (m.value >= 0 ? "var(--in)" : "var(--out)") + '">' +
      '<div class="grow"><div class="t1">' + (m.invoice ? "💳 " : m.transf ? "⇄ " : "") + esc(m.label || "Movimento") + "</div>" +
      '<div class="t2"><span>' + fmtBR(m.date) + '</span><span style="color:' + (m.real ? "var(--in)" : "var(--warn)") + ';font-weight:650">· ' +
      (m.real ? "realizado" : "previsto") + "</span></div></div>" +
      '<div class="val ' + (m.value >= 0 ? "pos" : "neg") + '">' + (m.value >= 0 ? "+" : "−") + moneyC(Math.abs(m.value), cur) + "</div></div>").join("")
      : empty("Nenhum movimento nesse intervalo.")) +
    '</div><div class="mf"><button type="button" class="btn ghost" data-editacc="' + a.id + '">✎ Editar conta</button>' +
    '<div style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn ghost" data-close>Fechar</button>' +
    '<button class="btn ghost" data-transf2="' + a.id + '">⇄ Transferir</button>' +
    '<button class="btn" data-accnew2="' + a.id + '">+ Lançamento</button></div></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("[data-editacc]").onclick = () => openForm("acc", a.id);
  MD().querySelector("[data-transf2]").onclick = () => openTransfer(a.id);
  MD().querySelector("[data-accnew2]").onclick = () => openForm("fin", null, { accountId: a.id, due: TODAY() });
}

/* ============ Transferência entre contas ============ */
function openTransfer(fromId, toId) {
  const cs = cashAccounts();
  if (cs.length < 2) return toast("Cadastre pelo menos duas contas para transferir.");
  const opc = (sel, name) => '<select name="' + name + '">' +
    cs.map(a => '<option value="' + a.id + '"' + (a.id === sel ? " selected" : "") + ">" + accIcon(a) + " " + esc(a.name) + " (" + accCur(a) + ")</option>").join("") + "</select>";
  const de0 = fromId || cs[0].id, para0 = toId || (cs.find(a => a.id !== de0) || cs[0]).id;
  showModal('<div class="mh"><h3>⇄ Transferir entre contas</h3><button class="ic" data-close aria-label="Fechar">✕</button></div>' +
    '<form id="frmtr"><div class="mb">' +
    '<div class="g2">' + fld("De", opc(de0, "de")) + fld("Para", opc(para0, "para")) + "</div>" +
    '<div class="g2">' + fld('<span id="trlab">Valor que sai</span>', '<input type="number" name="valor" step="0.01" min="0" required placeholder="0,00">') +
    fld("Data", '<input type="date" name="data" required value="' + TODAY() + '">') + "</div>" +
    '<div id="trconv" style="display:none">' + fld('<span id="trlab2">Valor que entra na conta destino</span>', '<input type="number" name="valor2" step="0.01" min="0" placeholder="0,00">') +
    '<div class="hint" id="trhint"></div></div>' +
    fld("Descrição", '<input name="desc" value="Transferência" placeholder="Ex.: Inter → Carteira">') +
    '<label class="switch"><input type="checkbox" name="feito" checked> Já aconteceu (marcar como realizada)</label>' +
    '<div class="hint">A transferência não é receita nem despesa: ela só muda o dinheiro de lugar, por isso não entra no resultado do mês.</div>' +
    '</div><div class="mf"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="submit" class="btn">Transferir</button></div></form>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  const frm = MD().querySelector("#frmtr");
  const upd = () => {
    const de = accById(frm.de.value), para = accById(frm.para.value);
    const cd = accCur(de), cp = accCur(para);
    MD().querySelector("#trlab").innerHTML = "Valor que sai (" + esc(cd) + ")";
    const dif = cd !== cp;
    MD().querySelector("#trconv").style.display = dif ? "" : "none";
    if (dif) {
      MD().querySelector("#trlab2").innerHTML = "Valor que entra (" + esc(cp) + ")";
      const rd = accRate(de), rp = accRate(para);
      const v = +frm.valor.value || 0;
      if (rd && rp && v) {
        const sug = Math.round((v * rd / rp) * 100) / 100;
        if (!frm.valor2.value) frm.valor2.value = sug;
        MD().querySelector("#trhint").innerHTML = "Pelas cotações atuais, " + moneyC(v, cd) + " ≈ " + moneyC(sug, cp) + ". Ajuste para o valor que o banco realmente creditou.";
      } else MD().querySelector("#trhint").textContent = "Moedas diferentes: informe quanto entrou de fato na conta destino.";
    }
  };
  frm.de.onchange = upd; frm.para.onchange = upd; frm.valor.oninput = upd;
  upd();
  frm.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(frm);
    const de = String(fd.get("de")), para = String(fd.get("para"));
    if (de === para) return toast("Escolha contas diferentes.");
    const v = Math.round((+fd.get("valor") || 0) * 100) / 100;
    if (!v) return toast("Informe o valor.");
    const v2 = Math.round((+fd.get("valor2") || 0) * 100) / 100;
    const data = String(fd.get("data") || TODAY());
    if (isClosed(data)) return toast("Mês fechado — reabra o período para lançar.");
    const now = new Date().toISOString();
    await act("transferência entre contas", async () => {
      await dbPut("finance", {
        id: uid(), kind: "transf", desc: String(fd.get("desc") || "Transferência"),
        amount: v, toAmount: (v2 && v2 !== v) ? v2 : 0, due: data, cat: "",
        accountId: de, account: accName(de), toAccountId: para, tripId: "",
        paidAt: fd.get("feito") ? data : "", paidAmount: fd.get("feito") ? v : "",
        interest: 0, discount: 0, myShare: 100, sharedWith: "", notes: "", createdAt: now
      });
    });
    await loadAll(); closeModal(); render();
    toast("Transferência de " + moneyC(v, accCur(accById(de))) + " registrada.");
  };
}

/* ============ Tela de Configurações ============ */
function blocoCatsConfig(kind, titulo) {
  const roots = catRoots(kind);
  return '<div class="glabel"><span>' + titulo + "</span><button class='btn sm ghost' data-newcat='" + kind + "'>+ Categoria</button></div>" +
    (roots.length ? roots.map(r => {
      const ch = catChildren(r), c = catByName(r);
      return '<div class="row" style="border-left-color:' + NAT_COLOR[catNature(r)] + '"><div class="grow" data-open="cats:' + (c ? c.id : "") + '">' +
        '<div class="t1">' + esc(r) + ' <span class="natchip" style="color:' + NAT_COLOR[catNature(r)] + '">' + NAT_LABEL(catNature(r)) + "</span></div>" +
        (ch.length ? '<div class="t2">' + ch.map(x => "<span>↳ " + esc(x) + "</span>").join("") + "</div>" : "") + "</div>" +
        '<button class="mini-btn" data-newcat="' + kind + "|" + esc(r) + '" title="Adicionar subcategoria" aria-label="Adicionar subcategoria">+</button></div>';
    }).join("") : empty("Nenhuma categoria."));
}
function viewConfig() {
  const ca = cashAccounts(), cs = cards();
  const moedas = [...new Set(S.data.accounts.map(accCur))].filter(c => c !== "BRL");
  const tudoOculto = !!(S.hide && S.hide.all);
  let h = '<div class="subtabs">' +
    ['<button class="' + (S.cfg === "contas" ? "on" : "") + '" data-cfg="contas">🏦 Contas</button>',
     '<button class="' + (S.cfg === "cartoes" ? "on" : "") + '" data-cfg="cartoes">💳 Cartões</button>',
     '<button class="' + (S.cfg === "cats" ? "on" : "") + '" data-cfg="cats">🏷️ Categorias</button>',
     '<button class="' + (S.cfg === "moedas" ? "on" : "") + '" data-cfg="moedas">💱 Moedas</button>',
     '<button class="' + (S.cfg === "app" ? "on" : "") + '" data-cfg="app">⚙️ App e dados</button>'].join("") + "</div>";

  if (S.cfg === "contas") {
    h += '<div class="filters"><div class="hint" style="max-width:520px">Cada conta tem ícone, moeda e saldo inicial. O saldo é calculado a partir dos lançamentos — você não digita o saldo atual, só o inicial.</div>' +
      '<div class="spacer"></div><button class="btn sm" data-newtype="acc">+ Nova conta</button></div>';
    h += '<div class="glabel"><span>Modelos rápidos</span></div><div class="presets">' +
      ACC_PRESETS.map((p, i) => '<button class="preset" data-preset="' + i + '" style="--ac:' + p[3] + '"><span>' + p[2] + "</span>" + esc(p[0]) +
        (p[4] !== "BRL" ? ' <i class="natchip">' + p[4] + "</i>" : "") + "</button>").join("") + "</div>";
    h += '<div class="glabel"><span>Minhas contas · ' + ca.length + "</span></div>";
    h += ca.length ? '<div class="list">' + ca.map(a =>
      '<div class="row" style="border-left-color:' + accColor(a) + '"><span class="accic sm" style="--ac:' + accColor(a) + '">' + accIconH(a) + "</span>" +
      '<div class="grow" data-open="accounts:' + a.id + '"><div class="t1">' + esc(a.name) + '</div><div class="t2"><span>' + ACC_LABEL(a.type) + "</span>" +
      "<span>· " + esc(accCur(a)) + "</span><span>· inicial " + moneyC(a.opening, accCur(a)) + (a.openingDate ? " em " + fmtBR(a.openingDate) : "") + "</span></div></div>" +
      '<button class="mini-btn" data-accdet="' + a.id + '" title="Extrato" aria-label="Extrato">🔍</button>' +
      '<button class="mini-btn" data-open="accounts:' + a.id + '" title="Editar" aria-label="Editar">✎</button></div>').join("") + "</div>"
      : empty("Nenhuma conta ainda. Use um modelo rápido acima.");
  }

  if (S.cfg === "cartoes") {
    h += '<div class="filters"><div class="hint" style="max-width:520px">O cartão precisa do dia em que fecha, do dia em que vence, do limite e da conta que paga a fatura. Com isso as compras são agrupadas em faturas automaticamente.</div>' +
      '<div class="spacer"></div><button class="btn sm" data-newcard="1">+ Novo cartão</button></div>';
    h += '<div class="glabel"><span>Modelos rápidos</span></div><div class="presets">' +
      CARD_PRESETS.map((p, i) => '<button class="preset" data-cpreset="' + i + '" style="--ac:' + p[2] + '"><span>' + p[1] + "</span>" + esc(p[0]) + "</button>").join("") + "</div>";
    h += '<div class="glabel"><span>Meus cartões · ' + cs.length + "</span></div>";
    h += cs.length ? '<div class="list">' + cs.map(c =>
      '<div class="row" style="border-left-color:' + accColor(c) + '"><span class="accic sm" style="--ac:' + accColor(c) + '">' + accIconH(c) + "</span>" +
      '<div class="grow" data-carddet="' + c.id + '"><div class="t1">' + esc(c.name) + '</div><div class="t2">' +
      "<span>fecha dia " + (c.closeDay || 28) + "</span><span>· vence dia " + (c.dueDay || 5) + "</span>" +
      "<span>· limite " + (c.limit ? money(c.limit) : "não informado") + "</span>" +
      (c.payAccountId ? "<span>· debita em " + esc(accName(c.payAccountId)) + "</span>" : '<span style="color:var(--warn)">· sem conta de débito</span>') + "</div></div>" +
      '<button class="mini-btn" data-open="accounts:' + c.id + '" title="Editar" aria-label="Editar">✎</button></div>').join("") + "</div>"
      : empty("Nenhum cartão ainda.");
  }

  if (S.cfg === "cats") {
    h += '<div class="filters"><div class="hint" style="max-width:560px">Clique numa categoria para editar nome, categoria pai e natureza (fixo, variável, investimento). Renomear atualiza todos os lançamentos, recorrências e orçamentos.</div></div>';
    h += '<div class="card"><div class="cb">' + blocoCatsConfig("despesa", "Saídas") + blocoCatsConfig("receita", "Entradas") + "</div></div>";
  }

  if (S.cfg === "moedas") {
    h += '<div class="filters"><div class="hint" style="max-width:520px">A cotação é baixada da internet e guardada no aparelho — offline o app continua usando a última. Contas sem cotação ficam fora do saldo total em reais.</div>' +
      '<div class="spacer"></div><button class="btn sm" id="fxnow">↻ Atualizar cotações</button></div>';
    h += '<div class="stats">' + stat("Última atualização", FX.at ? fmtBR(FX.at.slice(0, 10)) : "nunca", FX.at ? "pos" : "wrn", "⏱") +
      stat("Fonte", FX.src || "—", "", "☁") + stat("Moedas em uso", moedas.length ? moedas.join(", ") : "só BRL", "bra", "💱") + "</div>";
    h += card("💱 Cotações guardadas", "", (moedas.length ? moedas.map(c => {
      const r = +FX.rates[c] || 0;
      const contas = S.data.accounts.filter(a => accCur(a) === c);
      const tot = contas.reduce((s, a) => s + ((balanceByAccount(TODAY()))[a.id] || 0), 0);
      return '<div class="row" style="border-left-color:var(--brand)"><div class="grow"><div class="t1">' + esc(c) + " — " +
        esc((MOEDAS.find(m => m[0] === c) || [c, c])[1]) + '</div><div class="t2"><span>' + contas.map(a => esc(a.name)).join(", ") +
        "</span><span>· total " + moneyC(tot, c) + "</span></div></div>" +
        '<div class="val ' + (r ? "" : "neg") + '">' + (r ? money(r) + " / " + esc(c) : "sem cotação") + "</div></div>";
    }).join("") : empty("Nenhuma conta em moeda estrangeira. Edite uma conta e escolha a moeda para ativar a cotação.")), "");
  }

  if (S.cfg === "app") {
    h += '<div class="stats">' + stat("Compromissos", S.data.events.length, "bra") + stat("Tarefas", S.data.tasks.length, "") +
      stat("Lançamentos", S.data.finance.length, "") + stat("Contas e cartões", S.data.accounts.length, "bra") +
      stat("Categorias", S.data.cats.length, "") + stat("Versão", APP_VER, "", "🏷") + "</div>";
    h += card("⚙️ Aparência e privacidade", "", '<div class="accbtns" style="flex-wrap:wrap">' +
      '<button class="btn sm ghost" id="hideall">' + (tudoOculto ? "👁 Mostrar todos os valores" : "🙈 Ocultar todos os valores") + "</button>" +
      '<button class="btn sm ghost" id="cfgtheme">◐ Alternar tema</button>' +
      '<button class="btn sm ghost" id="cfgpin">🔒 PIN de acesso</button>' +
      '<button class="btn sm ghost" id="cfgcofre">🛡️ Cofre cifrado</button></div>', "");
    h += '<div style="height:12px"></div>' + card("💾 Dados", "", statusDadosHTML() + '<div class="accbtns" style="flex-wrap:wrap">' +
      '<button class="btn sm ghost" id="cfgexp">⤓ Exportar backup</button>' +
      '<button class="btn sm ghost" id="cfgimp">⤒ Importar backup</button>' +
      '<button class="btn sm ghost" id="cfgsync">🔄 Sincronizar por pasta</button>' +
      '<button class="btn sm ghost" id="cfgvenc">📅 Vencimentos para a agenda do celular</button>' +
      '<button class="btn sm ghost" id="cfgtrash">🗑️ Lixeira (' + trashCount() + ")</button>" +
      '<button class="btn sm ghost" id="cfgaudit">📜 Histórico</button>' +
      '<button class="btn sm ghost" id="cfgmenu">⋯ Menu completo de dados</button></div>', "");
    h += '<div style="height:12px"></div>' + card("📲 App e atualização", "", '<div class="hint">Instalado pela página do GitHub Pages, o app se atualiza sozinho: ao abrir, ele procura a versão nova e avisa quando ela estiver pronta.</div>' +
      '<div class="accbtns" style="flex-wrap:wrap;margin-top:8px"><button class="btn sm ghost" id="cfgupd">↻ Procurar atualização agora</button>' +
      '<button class="btn sm ghost" id="cfgnotif">🔔 Ativar notificações de vencimento</button></div>', "");
  }
  return h;
}
