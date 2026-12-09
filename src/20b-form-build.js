/* Agenda+ — Montagem dos formulários (openForm)
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
function openForm(type, id, presets) {
  presets = presets || {};
  const rec = id ? S.data[TYPES[type][2]].find(x => x.id === id) : null;
  const o = Object.assign({}, rec || {}, rec ? {} : presets);
  const isNew = !rec;
  let body = "";
  if (isNew) {
    body += '<div class="typetabs" id="tt">' + TABS.map(k => [k, TYPES[k]]).map(([k, v]) =>
      '<button data-tt="' + k + '" class="' + (k === type ? "on" : "") + '"><span style="font-size:15px">' + v[0] + "</span>" + v[1] + "</button>").join("") + "</div>";
  }
  if (type === "event") {
    body += fld("Título", '<input name="title" required value="' + esc(o.title || "") + '" placeholder="Ex.: Reunião de orçamento">');
    body += '<div class="g3">' + fld("Data", '<input type="date" name="date" required value="' + (o.date || S.sel) + '">') +
      fld("Início", '<input type="time" name="start" value="' + (o.start || "") + '">') +
      fld("Fim", '<input type="time" name="end" value="' + (o.end || "") + '">') + "</div>";
    body += '<label class="switch"><input type="checkbox" name="allDay" ' + (o.allDay ? "checked" : "") + "> Dia inteiro</label>";
    body += '<div class="g2">' + fld("Categoria", '<select name="cat">' + optList(CAT_EV, o.cat || "Pessoal") + "</select>") +
      fld("Local", '<input name="local" value="' + esc(o.local || "") + '" placeholder="Opcional">') + "</div>";
    body += '<div class="g2">' + fld("Viagem vinculada", tripOptions(o.tripId)) +
      fld("Lembrete", '<select name="remind"><option value="0">Sem lembrete</option><option value="5"' + (o.remind == 5 ? " selected" : "") + '>5 min antes</option><option value="15"' + (o.remind == 15 ? " selected" : "") + '>15 min antes</option><option value="30"' + (o.remind == 30 ? " selected" : "") + '>30 min antes</option><option value="60"' + (o.remind == 60 ? " selected" : "") + '>1 hora antes</option><option value="1440"' + (o.remind == 1440 ? " selected" : "") + ">1 dia antes</option></select>") + "</div>";
    body += '<div class="hint">O lembrete dispara enquanto o app estiver aberto (não há servidor de push). Exporte em .ics para levar ao Google Calendar.</div>';
    if (isNew) body += '<div class="g2">' + fld("Repetir", '<select name="rep"><option value="">Não repetir</option><option value="d">Diariamente</option><option value="w">Semanalmente</option><option value="m">Mensalmente</option></select>') +
      fld("Quantas vezes", '<input type="number" name="repn" min="2" max="60" value="4">') + "</div>";
    body += fld("Observações", '<textarea name="notes" placeholder="Detalhes, pauta, links…">' + esc(o.notes || "") + "</textarea>");
    if (id) body += '<button type="button" class="btn sm ghost" data-evfin="' + id + '" style="align-self:flex-start">💰 Lançar despesa deste compromisso</button>' + campoAnexos(id, "event");
  }
  if (type === "task") {
    body += fld("Tarefa", '<input name="title" required value="' + esc(o.title || "") + '" placeholder="Ex.: Fechar relatório de custos">');
    body += '<div class="g3">' + fld("Data", '<input type="date" name="date" value="' + (o.date || S.sel) + '">') +
      fld("Prioridade", '<select name="prio"><option value="3"' + (o.prio == 3 ? " selected" : "") + '>Alta</option><option value="2"' + (o.prio == 2 || !o.prio ? " selected" : "") + '>Média</option><option value="1"' + (o.prio == 1 ? " selected" : "") + ">Baixa</option></select>") +
      fld("Categoria", '<select name="cat">' + optList(CAT_EV, o.cat || "Pessoal") + "</select>") + "</div>";
    const pend = S.data.finance.filter(f => f.kind !== "transf" && (!f.paidAt || f.id === o.finId)).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 120);
    body += '<div class="g2">' + fld("Viagem vinculada", tripOptions(o.tripId)) +
      fld("Dar baixa no lançamento", '<select name="finId"><option value="">— nenhum —</option>' +
        pend.map(f => '<option value="' + f.id + '"' + (f.id === o.finId ? " selected" : "") + ">" + esc(f.desc) + " · " + fmtBR(f.due) + " · " + money(f.amount) + "</option>").join("") + "</select>") + "</div>";
    body += '<div class="hint">Ao concluir a tarefa, o lançamento vinculado é baixado automaticamente — e vice-versa.</div>';
    body += '<div class="f"><label>Subtarefas</label><div id="subbox">' + subLista(o.subs || []) + "</div>" +
      '<div class="subadd"><input id="subnovo" placeholder="Adicionar item do checklist"><button type="button" class="btn sm ghost" id="subadd">+</button></div></div>';
    body += '<label class="switch"><input type="checkbox" name="done" ' + (o.done ? "checked" : "") + "> Concluída</label>";
    if (isNew) body += '<div class="g2">' + fld("Repetir", '<select name="rep"><option value="">Não repetir</option><option value="d">Diariamente</option><option value="w">Semanalmente</option><option value="m">Mensalmente</option></select>') +
      fld("Quantas vezes", '<input type="number" name="repn" min="2" max="60" value="4">') + "</div>";
    body += fld("Observações", '<textarea name="notes">' + esc(o.notes || "") + "</textarea>");
    if (id) body += campoAnexos(id, "task");
  }
  if (type === "fin") {
    const kind = o.kind || presets.kind || "despesa";
    body += '<div class="typetabs" style="grid-template-columns:1fr 1fr 1fr" id="kindtabs">' +
      '<button type="button" data-kind="despesa" class="' + (kind === "despesa" ? "on" : "") + '"><span style="font-size:15px">↓</span>Saída</button>' +
      '<button type="button" data-kind="receita" class="' + (kind === "receita" ? "on" : "") + '"><span style="font-size:15px">↑</span>Entrada</button>' +
      '<button type="button" data-kind="transf" class="' + (kind === "transf" ? "on" : "") + '"><span style="font-size:15px">⇄</span>Transferência</button></div>' +
      '<input type="hidden" name="kind" value="' + kind + '">';
    body += fld("Descrição", '<input name="desc" required value="' + esc(o.desc || "") + '" placeholder="Ex.: Conta de luz — Neoenergia">');
    body += '<div class="g2">' + fld("Valor (R$)", '<input type="number" name="amount" step="0.01" min="0" required value="' + (o.amount != null ? o.amount : "") + '" placeholder="0,00">') +
      fld("Vencimento", '<input type="date" name="due" required value="' + (o.due || S.sel) + '">') + "</div>";
    body += '<div class="g2">' + fld("Categoria", '<select name="cat" id="catsel">' + catOptions(o.cat, kind) + "</select>") +
      fld("Conta / cartão", accountOptions(o.accountId)) + "</div>";
    body += '<div id="transfbox" style="' + (kind === "transf" ? "" : "display:none") + '">' + fld("Transferir para a conta", accountOptions(o.toAccountId, "toAccountId")) + "</div>";
    body += fld("Meio de pagamento", '<select name="metodo">' + metodoOptions(o.metodo) + "</select>");
    body += '<div class="hint" id="acchint"></div>';
    body += fld("Viagem vinculada", tripOptions(o.tripId));
    body += '<label class="switch"><input type="checkbox" id="fxon"' + (o.fxAmount ? " checked" : "") + "> Compra em moeda estrangeira</label>";
    body += '<div id="fxbox" style="' + (o.fxAmount ? "" : "display:none") + '"><div class="g2">' +
      fld("Moeda", '<select name="fxCurrency">' + MOEDAS.filter(m => m[0] !== "BRL").map(m => '<option value="' + m[0] + '"' + (m[0] === o.fxCurrency ? " selected" : "") + ">" + m[1] + "</option>").join("") + "</select>") +
      fld('<span id="fxlab">Valor na moeda</span>', '<input type="number" name="fxAmount" step="0.01" min="0" value="' + (o.fxAmount || "") + '" placeholder="0,00">') + "</div>" +
      '<div class="g2">' + fld("Taxa (R$ por unidade)", '<input type="number" name="fxRate" step="0.0001" min="0" value="' + (o.fxRate || "") + '">') +
      fld("IOF %", '<input type="number" name="fxIof" step="0.01" min="0" value="' + (o.fxIof != null && o.fxIof !== "" ? o.fxIof : "3.5") + '">') + "</div>" +
      '<div class="hint" id="fxprev">O valor em reais é calculado como valor × taxa × (1 + IOF).</div></div>';
    body += '<div class="g2">' + fld("Situação", '<select name="paid" id="paidsel"><option value="">Pendente</option><option value="1"' + (o.paidAt ? " selected" : "") + ">Já " + (kind === "receita" ? "recebido" : "pago") + "</option></select>") +
      fld("Data da baixa", '<input type="date" name="paidAt" value="' + (o.paidAt || "") + '">') + "</div>";
    body += '<div id="paidbox" style="' + (o.paidAt ? "" : "display:none") + '"><div class="g3">' +
      fld("Valor pago", '<input type="number" name="paidAmount" step="0.01" min="0" value="' + (o.paidAmount != null ? o.paidAmount : "") + '" placeholder="igual ao previsto">') +
      fld("Juros / multa", '<input type="number" name="interest" step="0.01" min="0" value="' + (o.interest || "") + '" placeholder="0,00">') +
      fld("Desconto", '<input type="number" name="discount" step="0.01" min="0" value="' + (o.discount || "") + '" placeholder="0,00">') +
      '</div><div class="hint">Deixe o valor pago em branco para usar o previsto. Juros e desconto entram no caixa e no relatório de custo do atraso.</div></div>';
    body += '<div id="sharebox">';
    body += '<div class="g2">' + fld("Dividido com (opcional)", '<input name="sharedWith" value="' + esc(o.sharedWith || "") + '" placeholder="Ex.: esposa, irmão, equipe">') +
      fld("Minha parte (%)", '<input type="number" name="myShare" min="1" max="100" step="1" value="' + (o.myShare == null || o.myShare === "" ? 100 : o.myShare) + '">') + "</div>";
    if (isNew) body += '<label class="switch"><input type="checkbox" name="genRefund"> Gerar cobrança do reembolso (a receber) pela parte do outro</label>';
    body += "</div>";
    if (isNew) body += '<div class="g2">' + fld("Repetição", '<select name="rep"><option value="">Lançamento único</option><option value="parc">Parcelado (1/N, 2/N…)</option><option value="fixa">Conta recorrente (vira modelo)</option></select>') +
      fld("Nº de meses / parcelas", '<input type="number" name="repn" min="2" max="120" value="12">') + "</div>" +
      '<div class="hint">Parcelado: informe o valor de <b>cada parcela</b>. Recorrente: cria um modelo em 🔁 Recorrentes que gera os meses seguintes sozinho.</div>';
    body += fld("Observações", '<textarea name="notes">' + esc(o.notes || "") + "</textarea>");
    if (id) body += '<button type="button" class="btn sm ghost" data-fintask="' + id + '" style="align-self:flex-start">✅ Criar tarefa de pagamento</button>';
    if (id) body += campoAnexos(id, "fin");
  }
  if (type === "rec") {
    const kind = o.kind || presets.kind || "despesa";
    body += '<div class="typetabs" style="grid-template-columns:1fr 1fr" id="kindtabs">' +
      '<button type="button" data-kind="despesa" class="' + (kind === "despesa" ? "on" : "") + '"><span style="font-size:15px">↓</span>Conta a pagar</button>' +
      '<button type="button" data-kind="receita" class="' + (kind === "receita" ? "on" : "") + '"><span style="font-size:15px">↑</span>Renda recorrente</button></div>' +
      '<input type="hidden" name="kind" value="' + kind + '">';
    body += fld("Descrição", '<input name="desc" required value="' + esc(o.desc || "") + '" placeholder="Ex.: Energia — Neoenergia">');
    body += '<div class="g3">' + fld("Tipo de valor", '<select name="mode"><option value="fixa"' + (!o.mode || o.mode === "fixa" ? " selected" : "") + '>Valor fixo</option><option value="estimada"' + (o.mode === "estimada" ? " selected" : "") + '>Estimado pela média de 3</option><option value="sazonal"' + (o.mode === "sazonal" ? " selected" : "") + ">Sazonal (mesmo mês do ano passado)</option></select>") +
      fld("Valor (R$)", '<input type="number" name="amount" step="0.01" min="0" required value="' + (o.amount != null ? o.amount : "") + '">') +
      fld("Frequência", '<select name="freq">' + [["mensal", "Mensal"], ["quinzenal", "Quinzenal"], ["semanal", "Semanal"], ["anual", "Anual"]].map(f => '<option value="' + f[0] + '"' + ((o.freq || "mensal") === f[0] ? " selected" : "") + ">" + f[1] + "</option>").join("") + "</select>") + "</div>";
    const rg = o.regra || { tipo: "dia", dia: o.day || 5 };
    body += '<div class="g3">' +
      fld("Quando", '<select name="rtipo" id="rtipo">' + [["dia", "Dia fixo do mês"], ["ultimo", "Último dia do mês"], ["diautil", "Dia útil"], ["semana", "Dia da semana"]].map(t => '<option value="' + t[0] + '"' + (rg.tipo === t[0] ? " selected" : "") + ">" + t[1] + "</option>").join("") + "</select>") +
      fld('<span id="rl2">Dia</span>', '<select name="rp2" id="rp2"></select>') +
      fld("A cada (meses)", '<input type="number" name="every" min="1" max="12" value="' + (o.every || 1) + '">') + "</div>";
    body += fld("Se cair em fim de semana ou feriado nacional", '<select name="rajuste">' + [["", "Manter a data"], ["antes", "Antecipar para o dia útil anterior"], ["depois", "Adiar para o próximo dia útil"]]
      .map(x => '<option value="' + x[0] + '"' + ((rg.ajuste || "") === x[0] ? " selected" : "") + ">" + x[1] + "</option>").join("") + "</select>");
    body += '<div class="g2">' + fld("Categoria", '<select name="cat" id="catsel">' + catOptions(o.cat, kind) + "</select>") +
      fld("Conta / cartão", accountOptions(o.accountId)) + "</div>";
    body += '<div class="g2">' + fld("Começa em (mês)", '<input type="month" name="startMonth" value="' + (o.startMonth || monthKey(TODAY())) + '">') +
      fld("Termina em (opcional)", '<input type="month" name="endMonth" value="' + (o.endMonth || "") + '">') + "</div>";
    body += '<div class="hint">Deixe o fim em branco para assinaturas e contas sem prazo. <b>Estimado</b> usa a média das 3 últimas baixas; <b>sazonal</b> usa o mesmo mês do ano anterior (melhor para energia e água), caindo para a média quando ainda não há histórico.</div>';
    body += fld("Observações", '<textarea name="notes">' + esc(o.notes || "") + "</textarea>");
  }
  if (type === "goal") {
    body += fld("Nome da meta", '<input name="name" required value="' + esc(o.name || "") + '" placeholder="Ex.: IPVA 2027">');
    body += '<div class="g3">' + fld("Valor alvo (R$)", '<input type="number" name="target" step="0.01" min="0" required value="' + (o.target != null ? o.target : "") + '">') +
      fld("Já reservado (R$)", '<input type="number" name="saved" step="0.01" min="0" value="' + (o.saved != null ? o.saved : 0) + '">') +
      fld("Prazo", '<input type="date" name="dueDate" value="' + (o.dueDate || "") + '">') + "</div>";
    body += fld("Viagem vinculada", tripOptions(o.tripId));
    body += fld("Observações", '<textarea name="notes">' + esc(o.notes || "") + "</textarea>");
  }
  if (type === "cat") {
    const kind = o.kind || presets.kind || "despesa";
    body += fld("Nome", '<input name="name" required value="' + esc(o.name || "") + '">');
    body += '<div class="g3">' + fld("Tipo", '<select name="kind"><option value="despesa"' + (kind === "despesa" ? " selected" : "") + '>Saída</option><option value="receita"' + (kind === "receita" ? " selected" : "") + ">Entrada</option></select>") +
      fld("Categoria pai", '<select name="parent"><option value="">— sem pai (nível 1) —</option>' + catRoots(kind).filter(r => r !== o.name).map(r => '<option value="' + esc(r) + '"' + (r === o.parent ? " selected" : "") + ">" + esc(r) + "</option>").join("") + "</select>") +
      fld("Natureza", '<select name="nature">' + NATUREZA.map(n => '<option value="' + n[0] + '"' + (n[0] === (o.nature || "variavel") ? " selected" : "") + ">" + n[1] + "</option>").join("") + "</select>") + "</div>";
    body += '<div class="hint">A natureza alimenta os indicadores de custo fixo, variável e investimento nos relatórios.</div>';
  }
  if (type === "acc") {
    const tp = o.type || presets.type || "corrente";
    const ehCartao = tp === "cartao";
    const cur = o.currency || presets.currency || "BRL";
    const cor = o.color || presets.color || (ehCartao ? "#b24038" : "#4e9390");
    const ico = o.icon || presets.icon || ACC_ICON_DEF[tp] || "🏦";
    if (isNew) body += '<div class="glabel"><span>Modelo rápido — preenche tudo com um toque</span></div><div class="presets">' +
      (ehCartao
        ? CARD_PRESETS.map((p, i2) => '<button type="button" class="preset" data-cpre="' + i2 + '" style="--ac:' + p[2] + '"><span>' + p[1] + "</span>" + esc(p[0]) + "</button>").join("")
        : ACC_PRESETS.map((p, i2) => '<button type="button" class="preset" data-apre="' + i2 + '" style="--ac:' + p[3] + '"><span>' + p[2] + "</span>" + esc(p[0]) +
            (p[4] !== "BRL" ? ' <i class="natchip">' + p[4] + "</i>" : "") + "</button>").join("")) + "</div>";
    body += fld("Nome", '<input name="name" required value="' + esc(o.name || "") + '" placeholder="' + (ehCartao ? "Ex.: Nubank — crédito" : "Ex.: Banco Inter — corrente") + '">');
    body += '<div class="g3">' + fld("Tipo", '<select name="type" id="acctype">' + ACC_TYPES.map(t2 => '<option value="' + t2[0] + '"' + (t2[0] === tp ? " selected" : "") + ">" + t2[1] + "</option>").join("") + "</select>") +
      fld("Moeda", '<select name="currency" id="acccur">' + MOEDAS.map(m => '<option value="' + m[0] + '"' + (m[0] === cur ? " selected" : "") + ">" + m[1] + "</option>").join("") + "</select>") +
      fld('<span id="openlab">Saldo inicial</span>', '<input type="number" name="opening" step="0.01" value="' + (o.opening != null ? o.opening : 0) + '">') + "</div>";
    body += '<div class="g2">' + fld("Saldo inicial vale a partir de", '<input type="date" name="openingDate" value="' + (o.openingDate || TODAY()) + '">') +
      fld("Cor do ícone", '<input type="color" name="color" value="' + esc(cor) + '">') + "</div>";
    if (!ehCartao) body += fld("Entra no saldo em caixa?", '<select name="caixa">' +
      [["", "Automático pelo tipo e moeda"], ["sim", "Sim, conta como caixa"], ["nao", "Não, só no patrimônio"]].map(x => '<option value="' + x[0] + '"' + ((o.caixa || "") === x[0] ? " selected" : "") + ">" + x[1] + "</option>").join("") + "</select>") +
      '<div class="hint" style="margin-top:-6px">No automático, reserva física, dinheiro em espécie, papel-moeda, investimentos e contas em moeda estrangeira ficam fora do caixa e contam só no Patrimônio.</div>';
    body += '<div class="f"><label>Ícone</label><input type="hidden" name="icon" value="' + esc(ico) + '">' +
      '<div class="iconpick" id="iconpick">' + ICON_CHOICES.map(x => '<button type="button" data-ico="' + x + '" class="' + (x === ico ? "on" : "") + '">' + x + "</button>").join("") + "</div>" +
      '<input type="hidden" name="img" value="' + esc(o.img || "") + '"><div class="imgpick" style="--ac:' + esc(cor) + '">' +
      '<span class="accic lg" id="imgprev">' + (o.img ? '<img src="' + esc(o.img) + '" alt="">' : "") + "</span>" +
      '<label class="btn sm ghost">Usar imagem própria<input type="file" accept="image/*" id="imgfile" hidden></label>' +
      '<button type="button" class="btn sm ghost" id="imgrm"' + (o.img ? "" : " hidden") + ">Remover imagem</button></div>" +
      '<div class="hint">Ex.: um print do ícone do app do banco. A imagem é recortada num quadrado, fica no lugar do ícone e é salva só neste aparelho, junto com os dados (entra no backup).</div></div>';
    body += '<div id="fxaccbox" style="' + (cur === "BRL" ? "display:none" : "") + '">' +
      fld("Cotação manual (R$ por unidade)", '<input type="number" name="fxRate" step="0.0001" min="0" value="' + (o.fxRate || "") + '" placeholder="deixe vazio para usar a cotação da internet">') +
      '<div class="hint">A cotação é baixada automaticamente em ⚙️ Configurações → Moedas. Preencha aqui só se quiser uma taxa fixa para quando não houver internet.</div></div>';
    body += '<div class="hint">Informe o saldo que a conta tinha nessa data. Lançamentos anteriores a ela não entram no cálculo — o saldo atual é sempre calculado, nunca digitado.</div>';
    body += '<div id="cardbox" style="' + (ehCartao ? "" : "display:none") + '"><div class="g3">' +
      fld("Fecha no dia", '<input type="number" name="closeDay" min="1" max="31" value="' + (o.closeDay || 28) + '">') +
      fld("Vence no dia", '<input type="number" name="dueDay" min="1" max="31" value="' + (o.dueDay || 5) + '">') +
      fld("Limite (R$)", '<input type="number" name="limit" step="0.01" min="0" value="' + (o.limit || "") + '">') + "</div>" +
      fld("Fatura debita em", accountOptions(o.payAccountId, "payAccountId")) +
      '<div class="hint">As compras feitas até o dia do fechamento entram na fatura que vence no mês seguinte; depois disso, na fatura seguinte.</div></div>';
    body += fld("Observações", '<textarea name="notes">' + esc(o.notes || "") + "</textarea>");
  }
  if (type === "trip") {
    body += fld("Nome da viagem", '<input name="name" required value="' + esc(o.name || "") + '" placeholder="Ex.: Férias — Fernando de Noronha">');
    body += '<div class="g2">' + fld("Destino", '<input name="dest" value="' + esc(o.dest || "") + '" placeholder="Cidade / país">') +
      fld("Orçamento (R$)", '<input type="number" name="budget" step="0.01" min="0" value="' + (o.budget != null ? o.budget : "") + '" placeholder="Opcional">') + "</div>";
    body += '<div class="g2">' + fld("Início", '<input type="date" name="start" required value="' + (o.start || S.sel) + '">') +
      fld("Fim", '<input type="date" name="end" required value="' + (o.end || S.sel) + '">') + "</div>";
    body += '<div class="g2">' + fld("Moeda dos gastos", '<select name="currency">' + MOEDAS.map(m => '<option value="' + m[0] + '"' + (m[0] === (o.currency || "BRL") ? " selected" : "") + ">" + m[1] + "</option>").join("") + "</select>") +
      fld("Taxa para R$", '<input type="number" name="rate" step="0.0001" min="0" value="' + (o.rate || 1) + '">') + "</div>";
    body += '<div class="hint">Se a viagem for em outra moeda, informe a taxa. Ao lançar um custo dessa viagem você digita o valor na moeda local e o app converte.</div>';
    body += fld("Observações", '<textarea name="notes" placeholder="Roteiro, reservas, documentos…">' + esc(o.notes || "") + "</textarea>");
    if (id) body += '<button type="button" class="btn sm ghost" data-tripchk="' + id + '" style="align-self:flex-start">✅ Gerar checklist da viagem</button>';
  }
  const nomeT = TYPES[type][1].toLowerCase();
  const title = (isNew ? (/^(conta|tarefa|viagem|meta|categoria)/.test(nomeT) ? "Nova " : "Novo ") : "Editar ") + nomeT;
  showModal('<div class="mh"><h3>' + TYPES[type][0] + " " + title + '</h3><button class="ic" data-close>✕</button></div>' +
    '<form id="frm" data-type="' + type + '" data-id="' + (id || "") + '" data-regra="' + esc(JSON.stringify((rec && rec.regra) || (type === "rec" ? { tipo: "dia", dia: (rec && rec.day) || 5 } : null))) + '" data-subs="' + esc(JSON.stringify(o.subs || [])) + '"><div class="mb">' + body + '</div>' +
    '<div class="mf">' + (isNew ? "<span></span>" : '<div style="display:flex;gap:8px"><button type="button" class="btn ghost" data-del>Excluir</button><button type="button" class="btn ghost" data-dup>Duplicar</button></div>') +
    '<div style="display:flex;gap:8px"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="submit" class="btn">Salvar</button></div></div></form>');
  bindForm();
}
function subLista(subs) {
  if (!subs.length) return '<div class="hint">Sem subtarefas.</div>';
  return subs.map((sb, i) => '<label class="subrow"><input type="checkbox" data-sub="' + i + '"' + (sb.done ? " checked" : "") + ">" +
    '<span class="' + (sb.done ? "feito" : "") + '">' + esc(sb.t) + "</span>" +
    '<button type="button" class="mini-btn" data-subdel="' + i + '" aria-label="Remover subtarefa">✕</button></label>').join("");
}
function fld(lb, inp) { return '<div class="f"><label>' + lb + "</label>" + inp + "</div>"; }

const o_fx_ja = box => !!(box.querySelector('[name="fxAmount"]') || {}).value;
