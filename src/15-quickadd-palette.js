/* Agenda+ — Entrada rápida em linguagem natural e paleta de comandos
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
/* ================= 10f. Entrada rápida e paleta de comandos ================= */
const DIAS_SEM = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
function proximoDiaSemana(alvo) {
  const hoje = pd(TODAY()), delta = (alvo - hoje.getDay() + 7) % 7 || 7;
  return addDays(TODAY(), delta);
}
/* Interpreta "luz 246,90 dia 12 no cartão" ou "reunião amanhã 14h" */
function parseQuick(txtOriginal) {
  let txt = " " + String(txtOriginal || "").trim() + " ";
  if (!txt.trim()) return null;
  const n = norm(txt);
  let date = "", time = "", end = "", amount = null;

  const m24 = txt.match(/\b([01]?\d|2[0-3])\s*[:h]\s*([0-5]\d)\b/);
  const mH = txt.match(/\b([01]?\d|2[0-3])\s*h\b/i);
  if (m24) { time = pad(+m24[1]) + ":" + m24[2]; txt = txt.replace(m24[0], " "); }
  else if (mH) { time = pad(+mH[1]) + ":00"; txt = txt.replace(mH[0], " "); }

  const nd = norm(txt);
  const dt = txt.match(/\b(\d{1,2})[/\-.](\d{1,2})(?:[/\-.](\d{2,4}))?\b/);
  if (/\bdepois de amanha\b/.test(nd)) { date = addDays(TODAY(), 2); txt = txt.replace(/depois de amanh[aã]/i, " "); }
  else if (/\bamanha\b/.test(nd)) { date = addDays(TODAY(), 1); txt = txt.replace(/amanh[aã]/i, " "); }
  else if (/\bhoje\b/.test(nd)) { date = TODAY(); txt = txt.replace(/hoje/i, " "); }
  else if (/\bontem\b/.test(nd)) { date = addDays(TODAY(), -1); txt = txt.replace(/ontem/i, " "); }
  else if (dt) {
    const dd = pad(+dt[1]), mm = pad(+dt[2]);
    const yy = dt[3] ? (dt[3].length === 2 ? "20" + dt[3] : dt[3]) : String(pd(TODAY()).getFullYear());
    date = yy + "-" + mm + "-" + dd; txt = txt.replace(dt[0], " ");
  } else {
    const md = txt.match(/\bdia\s+(\d{1,2})\b/i);
    if (md) {
      const d0 = pd(TODAY()); date = clampDay(d0.getFullYear(), d0.getMonth(), +md[1]);
      txt = txt.replace(md[0], " ");
    } else {
      for (const k in DIAS_SEM) if (new RegExp("\\b" + k + "\\b").test(norm(txt))) {
        date = proximoDiaSemana(DIAS_SEM[k]);
        txt = txt.replace(new RegExp(k.replace("c", "[cç]").replace("a$", "[aá]"), "i"), " ");
        break;
      }
    }
  }

  const mv = txt.match(/\bR?\$?\s*(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{1,2}|\d+\.\d{2}|\d+)\s*(reais|conto)?\b/i);
  if (mv) { amount = parseValorBR(mv[1]); txt = txt.replace(mv[0], " "); }

  let accountId = "";
  S.data.accounts.forEach(a => {
    const na = norm(a.name);
    if (na.length > 3 && norm(txt).includes(na)) { accountId = a.id; txt = txt.replace(new RegExp(a.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " "); }
  });
  if (!accountId && /\bcart(ao|ão)\b/i.test(n)) { const c = cards()[0]; if (c) { accountId = c.id; txt = txt.replace(/\bno cart[aã]o\b|\bcart[aã]o\b/i, " "); } }

  let desc = txt.replace(/\s+/g, " ").replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "").trim();
  const ehReceita = /\b(recebi|receber|salario|entrada|venda|vendi|freela|honorario|reembolso|pix recebido)\b/.test(n);
  const ehTarefa = /^(tarefa|todo|lembrar|lembrete)\b/.test(n.trim());
  const ehEvento = /\b(reuniao|consulta|dentista|medico|aniversario|almoco|jantar|call|entrevista|voo|show|aula)\b/.test(n);

  desc = desc.replace(/^(recebi|receber|paguei|pagar|comprei|gastei|conta de|conta do|conta da)\s+/i, "").trim();
  let cat = "";
  const regra = regraPara(desc);
  if (regra) cat = regra.cat;
  if (!cat) {
    const palavras = norm(desc).split(/\s+/).filter(w => w.length >= 4);
    let melhor = null;
    S.data.cats.forEach(c => {
      const nc = norm(c.name);
      const bate = norm(desc).includes(nc) || palavras.some(w => nc.split(/[^a-z0-9]+/).some(t => t.length >= 4 && (t === w || t.startsWith(w) || w.startsWith(t))));
      if (bate && (!melhor || c.name.length > melhor.length)) melhor = c.name;
    });
    if (melhor) cat = melhor;
  }

  if (ehTarefa) {
    desc = desc.replace(/^(tarefa|todo|lembrar|lembrete)[\s:-]*/i, "");
    return { type: "task", title: desc || "Nova tarefa", date: date || TODAY(), prio: /!!|urgente/i.test(txtOriginal) ? 3 : 2, cat: "Pessoal" };
  }
  if (amount != null && amount > 0) {
    return {
      type: "fin", kind: ehReceita ? "receita" : "despesa", desc: desc || "Lançamento", amount: amount,
      due: date || TODAY(), cat: cat || (ehReceita ? "Outros" : "Outros"),
      accountId: accountId || (cashAccounts()[0] || {}).id || ""
    };
  }
  if (time || ehEvento) return { type: "event", title: desc || "Compromisso", date: date || TODAY(), start: time, end: end, cat: "Pessoal" };
  return { type: "task", title: desc || "Nova tarefa", date: date || TODAY(), prio: 2, cat: "Pessoal" };
}
function quickResumo(q) {
  if (!q) return "";
  if (q.type === "fin") return (q.kind === "receita" ? "Entrada" : "Saída") + " · " + q.desc + " · " + money(q.amount) + " · " + fmtBR(q.due) +
    (q.cat ? " · " + q.cat : "") + (q.accountId ? " · " + accName(q.accountId) : "");
  if (q.type === "event") return "Compromisso · " + q.title + " · " + fmtBR(q.date) + (q.start ? " às " + q.start : "");
  return "Tarefa · " + q.title + " · " + fmtBR(q.date);
}
async function criarQuick(q) {
  const now = new Date().toISOString();
  await act("criar por entrada rápida", async () => {
    if (q.type === "fin") {
      if (isClosed(q.due)) return toast("Mês fechado.");
      await dbPut("finance", {
        id: uid(), kind: q.kind, desc: q.desc, amount: q.amount, due: q.due, cat: q.cat,
        accountId: q.accountId, account: accName(q.accountId), tripId: "", paidAt: "", paidAmount: "",
        interest: 0, discount: 0, myShare: 100, sharedWith: "", seq: 1, total: 1, groupId: "", notes: "", createdAt: now
      });
    } else if (q.type === "event") {
      await dbPut("events", { id: uid(), title: q.title, date: q.date, start: q.start || "", end: q.end || "", allDay: !q.start, cat: q.cat, local: "", tripId: "", notes: "", remind: 0, createdAt: now });
    } else {
      await dbPut("tasks", { id: uid(), title: q.title, date: q.date, prio: q.prio, cat: q.cat, tripId: "", done: false, notes: "", finId: "", createdAt: now });
    }
  });
  await loadAll(); render();
}

/* ---- paleta de comandos (Ctrl+K) ---- */
function comandos() {
  const ir = (v, tab) => () => { S.view = v; if (tab) S.fin.tab = tab; setView(v); };
  return [
    { g: "Ir para", t: "Calendário do mês", k: "mes calendario", f: ir("mes") },
    { g: "Ir para", t: "Meu dia", k: "dia hoje", f: ir("dia") },
    { g: "Ir para", t: "Tarefas", k: "tarefas todo", f: ir("tarefas") },
    { g: "Ir para", t: "Financeiro — Lançamentos", k: "financeiro lancamentos", f: ir("financeiro", "lanc") },
    { g: "Ir para", t: "Financeiro — Orçamento", k: "orcamento budget", f: ir("financeiro", "orcamento") },
    { g: "Ir para", t: "Financeiro — Recorrentes", k: "recorrentes fixas", f: ir("financeiro", "recorrentes") },
    { g: "Ir para", t: "Financeiro — Metas", k: "metas reserva", f: ir("financeiro", "metas") },
    { g: "Ir para", t: "Contas e cartões", k: "contas cartoes saldo", f: ir("financeiro", "contas") },
    { g: "Ações", t: "Enviar vencimentos para a agenda do celular (.ics)", k: "agenda google calendar samsung ics vencimentos alarme", f: exportVencimentosICS },
    { g: "Criar", t: "Colar notificação ou SMS do banco", k: "banco notificacao sms pix compra aprovada colar", f: () => colarDoBanco("") },
    { g: "Ir para", t: "Investimentos", k: "investimentos carteira acoes fii cripto bolsa", f: ir("financeiro", "invest") },
    { g: "Ações", t: "Patrimônio líquido", k: "patrimonio total riqueza", f: patrimonioModal },
    { g: "Criar", t: "Nova operação de investimento", k: "compra venda acao provento dividendo investimento", f: () => opForm(null, {}) },
    { g: "Ações", t: "Atualizar cotações dos investimentos", k: "cotacao cotacoes acoes cripto", f: async () => { await atualizarCotacoes(false); render(); } },
    { g: "Ações", t: "Fontes de cotação (chaves)", k: "brapi finnhub token chave cotacao", f: fontesCotacao },
    { g: "Ir para", t: "Viagens", k: "viagens trip", f: ir("viagens") },
    { g: "Ir para", t: "Relatórios", k: "relatorios graficos", f: ir("relatorios") },
    { g: "Criar", t: "Novo compromisso", k: "compromisso evento", f: () => openForm("event", null, { date: S.sel }) },
    { g: "Criar", t: "Nova tarefa", k: "tarefa", f: () => openForm("task", null, { date: S.sel }) },
    { g: "Criar", t: "Novo lançamento", k: "lancamento conta despesa receita", f: () => openForm("fin", null, { due: S.sel }) },
    { g: "Criar", t: "Nova transferência", k: "transferencia", f: () => openForm("fin", null, { due: S.sel, kind: "transf" }) },
    { g: "Criar", t: "Nova viagem", k: "viagem", f: () => openForm("trip", null, { start: S.sel }) },
    { g: "Criar", t: "Nova conta", k: "conta banco", f: () => openForm("acc", null, {}) },
    { g: "Criar", t: "Novo cartão de crédito", k: "cartao", f: () => openForm("acc", null, { type: "cartao" }) },
    { g: "Criar", t: "Nova conta recorrente", k: "recorrente fixa", f: () => openForm("rec", null, {}) },
    { g: "Criar", t: "Nova meta", k: "meta reserva", f: () => openForm("goal", null, {}) },
    { g: "Ir para", t: "Fechamento do mês (imprimir)", k: "fechamento relatorio imprimir pdf mes", f: () => setView("fechamento") },
    { g: "Ações", t: "Imprimir a tela atual", k: "imprimir print pdf", f: () => window.print() },
    { g: "Ações", t: "Simulador de cenário (e se…)", k: "simulador cenario e se projecao", f: () => { S.view = "financeiro"; S.fin.tab = "lanc"; S.sim.on = true; setView("financeiro"); } },
    { g: "Ações", t: "Importar extrato (OFX/CSV)", k: "importar extrato ofx csv", f: importStatement },
    { g: "Ações", t: "Lixeira", k: "lixeira excluidos restaurar", f: trashManager },
    { g: "Ações", t: "Histórico de alterações", k: "auditoria historico log", f: auditView },
    { g: "Ações", t: "Anexos", k: "anexos comprovantes arquivos", f: anexosManager },
    { g: "Ações", t: "Regras de categorização", k: "regras", f: rulesManager },
    { g: "Ações", t: "Gerenciar categorias", k: "categorias", f: catManager },
    { g: "Ações", t: "Exportar backup", k: "backup exportar senha", f: exportarBackup },
    { g: "Ações", t: "Importar backup", k: "backup importar restaurar", f: importarBackup },
    { g: "Ações", t: "PIN de acesso", k: "pin senha bloquear", f: configPin },
    { g: "Ações", t: "Cofre — banco cifrado", k: "cofre criptografia senha seguranca", f: configCofre },
    { g: "Ações", t: "Sincronizar por pasta", k: "sincronizar sync pasta onedrive drive", f: configSync },
    { g: "Ações", t: "Fechar ou reabrir o mês", k: "fechar mes travar", f: () => toggleClose(monthKey(S.anchor)) },
    { g: "Ações", t: "Ativar notificações", k: "notificacoes alertas", f: askNotifications },
    { g: "Ações", t: "Exportar agenda (.ics)", k: "ics calendario exportar google", f: exportICS },
    { g: "Ações", t: "Importar agenda (.ics)", k: "ics importar", f: importICS },
    { g: "Ações", t: "Desfazer última ação", k: "desfazer undo", f: undoLast },
    { g: "Ações", t: "Alternar tema claro/escuro", k: "tema escuro claro", f: () => $("#theme").click() },
    { g: "Ações", t: "Ir para hoje", k: "hoje today", f: () => { S.anchor = TODAY(); S.sel = TODAY(); render(); } }
  ];
}
function palResults(q) {
  const nq = norm(q);
  const cmds = comandos().filter(c => !nq || norm(c.t).includes(nq) || c.k.includes(nq)).slice(0, 8)
    .map(c => ({ g: c.g, t: c.t, sub: "", f: c.f }));
  const achados = [];
  if (nq.length >= 2) {
    const hit = s => norm(s).includes(nq);
    achaAtivos(q).slice(0, 4).forEach(a => { const p = posicao(a); achados.push({ g: "Ativo", t: "📈 " + a.ticker + (a.name ? " — " + a.name : ""), sub: fmtQtd(p.qtd) + " · " + (p.valor != null ? moneyC(p.valor, a.currency || "BRL") : "sem cotação"), f: () => assetDetail(a.id) }); });
    S.data.finance.filter(f => hit(f.desc)).slice(0, 4).forEach(f => achados.push({ g: "Abrir", t: "💰 " + f.desc, sub: fmtBR(f.due) + " · " + money(f.amount), f: () => openForm("fin", f.id) }));
    S.data.events.filter(e => hit(e.title)).slice(0, 3).forEach(e => achados.push({ g: "Abrir", t: "📅 " + e.title, sub: fmtBR(e.date), f: () => openForm("event", e.id) }));
    S.data.tasks.filter(t => hit(t.title)).slice(0, 3).forEach(t => achados.push({ g: "Abrir", t: "✅ " + t.title, sub: t.date ? fmtBR(t.date) : "", f: () => openForm("task", t.id) }));
  }
  return { cmds: cmds, achados: achados };
}
function openPalette(inicial) {
  showModal('<div class="mh" style="padding:10px 12px"><input id="palin" placeholder="O que você quer fazer? Ex.: luz 246,90 dia 12 no cartão" style="width:100%;padding:11px 13px;border:1px solid var(--line);border-radius:11px;background:var(--panel-2);outline:none;font-size:15px"></div>' +
    '<div class="mb" style="padding:6px 10px 10px"><div id="pallist"></div></div>' +
    '<div class="mf"><span class="hint">↑ ↓ navega · Enter executa · Esc fecha</span><span></span></div>');
  const inp = MD().querySelector("#palin"), lista = MD().querySelector("#pallist");
  let itens = [], idx = 0;
  const desenha = () => {
    const q = inp.value.trim();
    const invq = q.startsWith("$") && q.length >= 2 ? parseInvQuick(q) : null;
    const quick = !invq && q.length >= 3 ? parseQuick(q) : null;
    const { cmds, achados } = palResults(q);
    itens = [];
    if (quick && q.length >= 3) itens.push({ g: "Criar agora", t: quickResumo(quick), sub: "Enter cria direto · Tab abre o formulário", f: () => { closeModal(); criarQuick(quick); }, alt: () => { closeModal(); openForm(quick.type, null, quick); } });
    if (invq) itens.push({ g: "Investir", t: invQuickResumo(invq), sub: "Enter abre a operação preenchida", f: () => opForm(null, Object.assign({ date: TODAY() }, invq)) });
    itens = itens.concat(achados, cmds);
    if (idx >= itens.length) idx = Math.max(0, itens.length - 1);
    lista.innerHTML = itens.length ? itens.map((it, i) => '<div class="palrow' + (i === idx ? " on" : "") + '" data-pal="' + i + '">' +
      '<span class="pg">' + esc(it.g) + '</span><span class="pt">' + esc(it.t) + "</span>" + (it.sub ? '<span class="ps">' + esc(it.sub) + "</span>" : "") + "</div>").join("")
      : '<div class="empty">Nada encontrado.</div>';
    lista.querySelectorAll("[data-pal]").forEach(el => el.onclick = () => { const it = itens[+el.dataset.pal]; closeModal(); it.f(); });
  };
  inp.oninput = () => { idx = 0; desenha(); };
  inp.onkeydown = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); idx = Math.min(itens.length - 1, idx + 1); desenha(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); idx = Math.max(0, idx - 1); desenha(); }
    else if (e.key === "Tab" && itens[idx] && itens[idx].alt) { e.preventDefault(); itens[idx].alt(); }
    else if (e.key === "Enter") { e.preventDefault(); const it = itens[idx]; if (it) { closeModal(); it.f(); } }
  };
  inp.value = inicial || "";
  desenha();
  setTimeout(() => inp.focus(), 50);
}
