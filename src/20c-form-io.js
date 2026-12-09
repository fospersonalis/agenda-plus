/* Agenda+ — Ligação de eventos e gravação dos formulários
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
function bindForm() {
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  const tt = MD().querySelector("#tt");
  if (tt) tt.querySelectorAll("button").forEach(b => b.onclick = (e) => { e.preventDefault(); openForm(b.dataset.tt, null, {}); });
  const kt = MD().querySelector("#kindtabs");
  if (kt) kt.querySelectorAll("button").forEach(b => b.onclick = () => {
    kt.querySelectorAll("button").forEach(x => x.classList.remove("on")); b.classList.add("on");
    const k = b.dataset.kind;
    MD().querySelector('[name="kind"]').value = k;
    const cs = MD().querySelector("#catsel");
    if (cs) { cs.innerHTML = catOptions(cs.value, k === "transf" ? "despesa" : k); const w = cs.closest(".f"); if (w) w.style.display = k === "transf" ? "none" : ""; }
    ["transfbox"].forEach(x => { const e = MD().querySelector("#" + x); if (e) e.style.display = k === "transf" ? "" : "none"; });
    ["sharebox"].forEach(x => { const e = MD().querySelector("#" + x); if (e) e.style.display = k === "transf" ? "none" : ""; });
    const ps = MD().querySelector("#paidsel");
    if (ps) ps.options[1].textContent = k === "transf" ? "Já transferido" : (k === "receita" ? "Já recebido" : "Já pago");
  });
  const rt = MD().querySelector("#rtipo");
  if (rt) {
    const p2 = MD().querySelector("#rp2"), lab = MD().querySelector("#rl2");
    const salvo = MD().querySelector("#frm").dataset.regra ? JSON.parse(MD().querySelector("#frm").dataset.regra) : null;
    const monta = () => {
      const t = rt.value;
      if (t === "dia") {
        lab.textContent = "Dia";
        p2.innerHTML = Array.from({ length: 31 }, (x, i) => '<option value="' + (i + 1) + '"' + ((salvo && salvo.tipo === "dia" && +salvo.dia === i + 1) ? " selected" : "") + ">" + (i + 1) + "</option>").join("");
        p2.disabled = false;
      } else if (t === "diautil") {
        lab.textContent = "Posição";
        p2.innerHTML = '<option value="primeiro">1º dia útil</option>' + Array.from({ length: 9 }, (x, i) => i + 2).map(n => '<option value="' + n + '"' + ((salvo && +salvo.pos === n) ? " selected" : "") + ">" + n + "º dia útil</option>").join("") +
          '<option value="ultimo"' + ((salvo && salvo.pos === "ultimo") ? " selected" : "") + ">Último dia útil</option>";
        p2.disabled = false;
      } else if (t === "semana") {
        lab.textContent = "Qual";
        const ns = [[1, "1ª"], [2, "2ª"], [3, "3ª"], [4, "4ª"], [-1, "última"]];
        let h = "";
        ns.forEach(n => WD3.forEach((w, wd) => {
          const val = n[0] + ":" + wd;
          h += '<option value="' + val + '"' + ((salvo && salvo.tipo === "semana" && +salvo.n === n[0] && +salvo.wd === wd) ? " selected" : "") + ">" + n[1] + " " + w.toLowerCase() + "</option>";
        }));
        p2.innerHTML = h; p2.disabled = false;
      } else { lab.textContent = "—"; p2.innerHTML = "<option value=''>—</option>"; p2.disabled = true; }
    };
    rt.onchange = monta; monta();
  }
  const at = MD().querySelector("#acctype");
  if (at) at.onchange = () => {
    MD().querySelector("#cardbox").style.display = at.value === "cartao" ? "" : "none";
    /* o ícone acompanha o tipo enquanto o usuário não escolher um à mão */
    const ip = MD().querySelector("#iconpick"), hid = MD().querySelector('[name="icon"]');
    if (ip && hid && !ip.dataset.tocado) {
      const novo = ACC_ICON_DEF[at.value] || "🏦";
      hid.value = novo;
      ip.querySelectorAll("[data-ico]").forEach(b => b.classList.toggle("on", b.dataset.ico === novo));
    }
  };
  const ac = MD().querySelector("#acccur");
  if (ac) {
    const updc = () => {
      const fb = MD().querySelector("#fxaccbox");
      if (fb) fb.style.display = ac.value === "BRL" ? "none" : "";
      const ol = MD().querySelector("#openlab");
      if (ol) ol.textContent = "Saldo inicial (" + ac.value + ")";
    };
    ac.onchange = updc; updc();
  }
  const imf = MD().querySelector("#imgfile");
  if (imf) {
    const hidImg = MD().querySelector('[name="img"]'), prev = MD().querySelector("#imgprev"), rm = MD().querySelector("#imgrm");
    imf.onchange = async () => {
      const f = imf.files && imf.files[0];
      imf.value = "";
      if (!f) return;
      try {
        const url = await imagemQuadrada(f, 160);
        hidImg.value = url; prev.innerHTML = '<img src="' + url + '" alt="">'; rm.hidden = false;
      } catch (e) { toast("Não consegui ler essa imagem. Tente um PNG ou JPG."); }
    };
    rm.onclick = () => { hidImg.value = ""; prev.innerHTML = ""; rm.hidden = true; };
  }
  const ip0 = MD().querySelector("#iconpick");
  if (ip0) ip0.querySelectorAll("[data-ico]").forEach(b => b.onclick = () => {
    MD().querySelector('[name="icon"]').value = b.dataset.ico;
    ip0.dataset.tocado = "1";
    ip0.querySelectorAll("[data-ico]").forEach(x => x.classList.toggle("on", x === b));
  });
  /* modelos rápidos de conta e de cartão */
  const aplicaPreset = (nome, tipo, ico, cor, moeda) => {
    const q = n => MD().querySelector('[name="' + n + '"]');
    if (q("name") && !q("name").value.trim()) q("name").value = nome;
    if (q("type")) { q("type").value = tipo; }
    if (q("currency")) q("currency").value = moeda || "BRL";
    if (q("color")) q("color").value = cor;
    if (q("icon")) q("icon").value = ico;
    const ip = MD().querySelector("#iconpick");
    if (ip) { ip.dataset.tocado = "1"; ip.querySelectorAll("[data-ico]").forEach(b => b.classList.toggle("on", b.dataset.ico === ico)); }
    const cb = MD().querySelector("#cardbox");
    if (cb) cb.style.display = tipo === "cartao" ? "" : "none";
    const fb = MD().querySelector("#fxaccbox");
    if (fb) fb.style.display = (moeda && moeda !== "BRL") ? "" : "none";
    const ol = MD().querySelector("#openlab");
    if (ol) ol.textContent = "Saldo inicial (" + (moeda || "BRL") + ")";
  };
  MD().querySelectorAll("[data-apre]").forEach(b => b.onclick = () => {
    const p = ACC_PRESETS[+b.dataset.apre];
    if (p) aplicaPreset(p[0], p[1], p[2], p[3], p[4]);
  });
  MD().querySelectorAll("[data-cpre]").forEach(b => b.onclick = () => {
    const p = CARD_PRESETS[+b.dataset.cpre];
    if (p) aplicaPreset(p[0], "cartao", p[1], p[2], "BRL");
  });
  const ps = MD().querySelector("#paidsel");
  if (ps) ps.onchange = () => {
    MD().querySelector("#paidbox").style.display = ps.value ? "" : "none";
    const pa = MD().querySelector('[name="paidAt"]'); if (ps.value && pa && !pa.value) pa.value = TODAY();
  };
  const asel = MD().querySelector('[name="accountId"]');
  const ah = MD().querySelector("#acchint");
  if (asel && ah) {
    const upd = () => {
      const a = accById(asel.value);
      if (isCard(a)) {
        const inv = invoiceFor(a, MD().querySelector('[name="due"]').value || TODAY());
        ah.innerHTML = "💳 Vai para a fatura que fecha em <b>" + fmtBR(inv.closeDate) + "</b> e vence em <b>" + fmtBR(inv.dueDate) + "</b> — não sai do caixa na data do lançamento.";
      } else ah.textContent = "";
    };
    asel.onchange = upd;
    const dueI = MD().querySelector('[name="due"]'); if (dueI) dueI.addEventListener("change", upd);
    upd();
  }
  const frm0 = MD().querySelector("#frm");
  if (frm0 && frm0.dataset.id && ["fin", "event", "task"].includes(frm0.dataset.type)) bindAttach(frm0.dataset.id, frm0.dataset.type);
  const fxbox = MD().querySelector("#fxbox"), fxon = MD().querySelector("#fxon");
  if (fxbox && fxon) {
    const tsel = MD().querySelector('[name="tripId"]');
    const q = n => fxbox.querySelector('[name="' + n + '"]');
    const amt = MD().querySelector('[name="amount"]');
    const recalc = () => {
      const v = +q("fxAmount").value || 0, tx = +q("fxRate").value || 0, iof = +q("fxIof").value || 0;
      if (v > 0 && tx > 0) {
        const total = Math.round(v * tx * (1 + iof / 100) * 100) / 100;
        amt.value = total;
        fxbox.querySelector("#fxprev").innerHTML = q("fxCurrency").value + " " + v.toFixed(2) + " × " + tx + " + IOF " + iof + "% = <b>" + money(total) + "</b>";
      }
    };
    /* ao escolher uma viagem com moeda própria, já sugere moeda e taxa */
    const daViagem = () => {
      const fx = tsel && tripFx(tsel.value);
      if (!fx) return;
      fxon.checked = true; fxbox.style.display = "";
      q("fxCurrency").value = fx.cur; if (!q("fxRate").value) q("fxRate").value = fx.rate;
      fxbox.querySelector("#fxlab").textContent = "Valor em " + fx.cur;
      recalc();
    };
    fxon.onchange = () => { fxbox.style.display = fxon.checked ? "" : "none"; if (fxon.checked) recalc(); };
    fxbox.querySelectorAll("input,select").forEach(el => el.addEventListener("input", recalc));
    if (tsel) tsel.addEventListener("change", daViagem);
    if (tsel && tripFx(tsel.value) && !o_fx_ja(fxbox)) daViagem();
  }
  const evf = MD().querySelector("[data-evfin]");
  if (evf) evf.onclick = () => {
    const e = S.data.events.find(x => x.id === evf.dataset.evfin);
    openForm("fin", null, { desc: e.title, due: e.date, tripId: e.tripId, cat: e.cat === "Viagem" ? "Viagem" : "", kind: "despesa" });
  };
  const ftk = MD().querySelector("[data-fintask]");
  if (ftk) ftk.onclick = () => {
    const f = S.data.finance.find(x => x.id === ftk.dataset.fintask);
    openForm("task", null, { title: "Pagar " + f.desc, date: addDays(f.due, -1), prio: 3, cat: "Financeiro", finId: f.id });
  };
  const tck = MD().querySelector("[data-tripchk]");
  if (tck) tck.onclick = () => gerarChecklist(tck.dataset.tripchk);
  const sb = MD().querySelector("#subbox");
  if (sb) {
    const frm = MD().querySelector("#frm");
    let subs = frm.dataset.subs ? JSON.parse(frm.dataset.subs) : [];
    const redraw = () => { frm.dataset.subs = JSON.stringify(subs); sb.innerHTML = subLista(subs); liga(); };
    const liga = () => {
      sb.querySelectorAll("[data-sub]").forEach(c => c.onchange = () => { subs[+c.dataset.sub].done = c.checked; redraw(); });
      sb.querySelectorAll("[data-subdel]").forEach(b2 => b2.onclick = () => { subs.splice(+b2.dataset.subdel, 1); redraw(); });
    };
    liga();
    const inp = MD().querySelector("#subnovo"), add = MD().querySelector("#subadd");
    const novo = () => { const v = inp.value.trim(); if (!v) return; subs.push({ t: v, done: false }); inp.value = ""; redraw(); inp.focus(); };
    add.onclick = novo;
    inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); novo(); } };
  }
  const dup = MD().querySelector("[data-dup]");
  if (dup) dup.onclick = () => {
    const f = MD().querySelector("#frm"), r = S.data[TYPES[f.dataset.type][2]].find(x => x.id === f.dataset.id);
    const copia = Object.assign({}, r); delete copia.id; copia.paidAt = ""; copia.paidAmount = ""; copia.groupId = ""; copia.seq = 1; copia.total = 1; copia.recurId = "";
    openForm(f.dataset.type, null, copia);
  };
  const del = MD().querySelector("[data-del]");
  if (del) del.onclick = () => confirmDelete(MD().querySelector("#frm").dataset.type, MD().querySelector("#frm").dataset.id);
  MD().querySelector("#frm").onsubmit = (e) => {
    e.preventDefault();
    const t = e.target;
    act((t.dataset.id ? "editar " : "criar ") + TYPES[t.dataset.type][1].toLowerCase(), () => saveForm(new FormData(t), t.dataset.type, t.dataset.id));
  };
}

async function saveForm(fd, type, id) {
  const g = k => (fd.get(k) == null ? "" : String(fd.get(k)).trim());
  const store = TYPES[type][2];
  const now = new Date().toISOString();
  const repMode = g("rep"), repN = Math.max(2, Math.min(120, +g("repn") || 2));
  if (type === "event") {
    const base = { title: g("title"), date: g("date"), start: g("start"), end: g("end"), allDay: !!fd.get("allDay"), cat: g("cat"), local: g("local"), tripId: g("tripId"), notes: g("notes"), remind: +g("remind") || 0 };
    if (!base.title || !base.date) return toast("Preencha título e data.");
    if (id) { const old = S.data.events.find(x => x.id === id); await dbPut(store, Object.assign({}, old, base)); }
    else {
      const sid = uid(), n = repMode ? repN : 1;
      for (let i = 0; i < n; i++) {
        const d = repMode === "m" ? addMonths(base.date, i) : addDays(base.date, i * (repMode === "w" ? 7 : 1));
        await dbPut(store, Object.assign({}, base, { id: uid(), date: d, seriesId: repMode ? sid : "", createdAt: now }));
      }
    }
  }
  if (type === "task") {
    const base = { title: g("title"), date: g("date"), prio: +g("prio") || 2, cat: g("cat"), tripId: g("tripId"), notes: g("notes"), done: !!fd.get("done"), finId: g("finId"),
      subs: (() => { try { return JSON.parse(fd.get("__subs") || document.querySelector("#frm").dataset.subs || "[]"); } catch (e) { return []; } })() };
    if (!base.title) return toast("Informe o nome da tarefa.");
    base.doneAt = base.done ? (S.data.tasks.find(x => x.id === id) || {}).doneAt || TODAY() : "";
    if (id) { const old = S.data.tasks.find(x => x.id === id); await dbPut(store, Object.assign({}, old, base)); }
    else {
      const sid = uid(), n = repMode && base.date ? repN : 1;
      for (let i = 0; i < n; i++) {
        const d = base.date ? (repMode === "m" ? addMonths(base.date, i) : addDays(base.date, i * (repMode === "w" ? 7 : 1))) : "";
        await dbPut(store, Object.assign({}, base, { id: uid(), date: d, seriesId: repMode ? sid : "", createdAt: now }));
      }
    }
  }
  if (type === "fin") {
    const amount = Math.round((+g("amount") || 0) * 100) / 100;
    const base = { kind: g("kind") || "despesa", desc: g("desc"), amount: amount, due: g("due"), cat: g("cat"), accountId: g("accountId"), account: accName(g("accountId")), toAccountId: g("toAccountId"), tripId: g("tripId"), notes: g("notes"), metodo: g("metodo") || "", revisar: false };
    if (!base.desc || !base.due || !amount) return toast("Preencha descrição, valor e vencimento.");
    if (base.kind === "transf") {
      base.cat = ""; base.tripId = ""; base.myShare = 100;
      if (!base.toAccountId || base.toAccountId === base.accountId) return toast("Escolha uma conta de destino diferente da origem.");
    }
    if (isClosed(base.due)) return toast("O mês de " + MES[+monthKey(base.due).slice(5, 7) - 1] + " está fechado. Reabra o período para alterar.");
    const paid = g("paid") === "1";
    base.paidAt = paid ? (g("paidAt") || TODAY()) : "";
    base.paidAmount = paid && g("paidAmount") !== "" ? Math.round(+g("paidAmount") * 100) / 100 : "";
    base.interest = paid ? (Math.round((+g("interest") || 0) * 100) / 100) : 0;
    base.discount = paid ? (Math.round((+g("discount") || 0) * 100) / 100) : 0;
    base.myShare = Math.min(100, Math.max(1, +g("myShare") || 100));
    base.sharedWith = g("sharedWith");
    const fxV = +g("fxAmount") || 0, fxT = +g("fxRate") || 0, fxI = +g("fxIof") || 0;
    if (fxV > 0 && fxT > 0) {
      base.fxAmount = Math.round(fxV * 100) / 100; base.fxCurrency = g("fxCurrency") || "USD";
      base.fxRate = fxT; base.fxIof = fxI;
      base.amount = Math.round(fxV * fxT * (1 + fxI / 100) * 100) / 100;
    } else { base.fxAmount = ""; base.fxCurrency = ""; base.fxRate = ""; base.fxIof = ""; }
    if (id) { const old = S.data.finance.find(x => x.id === id); await dbPut(store, Object.assign({}, old, base)); }
    else if (repMode === "fixa") {
      const rid = uid();
      await dbPut("recur", {
        id: rid, kind: base.kind, desc: base.desc, amount: amount, mode: "fixa", day: pd(base.due).getDate(),
        cat: base.cat, accountId: base.accountId, tripId: base.tripId, myShare: base.myShare, sharedWith: base.sharedWith,
        startMonth: monthKey(base.due), endMonth: g("repn") && +g("repn") > 0 && g("rep") === "fixa" ? "" : "",
        active: true, notes: base.notes, createdAt: now
      });
      await loadAll(); await runRecurrences();
      toast("Modelo recorrente criado — veja em 🔁 Recorrentes.");
    }
    else {
      const gid = uid(), n = repMode ? repN : 1, parc = repMode === "parc";
      const criados = [];
      for (let i = 0; i < n; i++) {
        const novo = Object.assign({}, base, {
          id: uid(), due: addMonths(base.due, i), groupId: repMode ? gid : "",
          seq: i + 1, total: parc ? n : 1, paidAt: i === 0 ? base.paidAt : "",
          desc: base.desc, createdAt: now
        });
        await dbPut(store, novo); criados.push(novo);
      }
      if (fd.get("genRefund") && base.myShare < 100) {
        for (const c of criados) {
          const valor = Math.round((c.amount * (1 - c.myShare / 100)) * 100) / 100;
          if (valor <= 0) continue;
          await dbPut(store, {
            id: uid(), kind: "receita", desc: "Reembolso — " + c.desc + (c.sharedWith ? " (" + c.sharedWith + ")" : ""),
            amount: valor, due: c.due, cat: "Reembolso", accountId: c.accountId, account: c.account, tripId: c.tripId,
            paidAt: "", paidAmount: "", interest: 0, discount: 0, myShare: 100, sharedWith: c.sharedWith,
            seq: 1, total: 1, groupId: "", refId: c.id, notes: "Gerado automaticamente pela divisão da despesa.", createdAt: now
          });
        }
      }
    }
  }
  if (type === "acc") {
    const base = {
      name: g("name"), type: g("type") || "corrente", opening: Math.round((+g("opening") || 0) * 100) / 100,
      openingDate: g("openingDate") || TODAY(), notes: g("notes"),
      currency: g("currency") || "BRL", icon: g("icon") || "", img: g("img") || "", caixa: g("caixa") || "", color: g("color") || "", fxRate: +g("fxRate") || 0,
      closeDay: +g("closeDay") || 28, dueDay: +g("dueDay") || 5, limit: +g("limit") || 0, payAccountId: g("payAccountId")
    };
    if (!base.name) return toast("Informe o nome da conta.");
    if (base.type === "cartao" && base.payAccountId === id) base.payAccountId = "";
    await dbPut(store, id ? Object.assign({}, S.data.accounts.find(x => x.id === id), base) : Object.assign(base, { id: uid(), createdAt: now }));
    if (id) { const nm = base.name; for (const f of S.data.finance) if (f.accountId === id && f.account !== nm) await dbPut("finance", Object.assign({}, f, { account: nm })); }
  }
  if (type === "rec") {
    const base = {
      kind: g("kind") || "despesa", desc: g("desc"), amount: Math.round((+g("amount") || 0) * 100) / 100,
      mode: g("mode") || "fixa", freq: g("freq") || "mensal", every: Math.max(1, +g("every") || 1),
      regra: (() => {
        const t = g("rtipo") || "dia", p2 = g("rp2");
        const aj = g("rajuste") || "";
        if (t === "ultimo") return { tipo: "ultimo", ajuste: aj };
        if (t === "diautil") return { tipo: "diautil", pos: p2 || "primeiro" };
        if (t === "semana") { const [n, wd] = String(p2 || "1:1").split(":"); return { tipo: "semana", n: +n, wd: +wd, ajuste: aj }; }
        return { tipo: "dia", dia: Math.min(31, Math.max(1, +p2 || 5)), ajuste: aj };
      })(),
      day: Math.min(31, Math.max(1, +g("rp2") || 5)), cat: g("cat"),
      accountId: g("accountId"), tripId: "", startMonth: g("startMonth") || monthKey(TODAY()), endMonth: g("endMonth"),
      notes: g("notes"), active: true
    };
    if (!base.desc || !base.amount) return toast("Preencha descrição e valor.");
    await dbPut(store, id ? Object.assign({}, S.data.recur.find(x => x.id === id), base) : Object.assign(base, { id: uid(), createdAt: now }));
    await loadAll(); await runRecurrences();
  }
  if (type === "goal") {
    const base = { name: g("name"), target: Math.round((+g("target") || 0) * 100) / 100, saved: Math.round((+g("saved") || 0) * 100) / 100, dueDate: g("dueDate"), tripId: g("tripId"), notes: g("notes") };
    if (!base.name || !base.target) return toast("Preencha o nome e o valor alvo.");
    await dbPut(store, id ? Object.assign({}, S.data.goals.find(x => x.id === id), base) : Object.assign(base, { id: uid(), createdAt: now }));
  }
  if (type === "cat") {
    const base = { name: g("name"), kind: g("kind") || "despesa", parent: g("parent"), nature: g("nature") || "variavel", archived: false };
    if (!base.name) return toast("Informe o nome da categoria.");
    const dup = S.data.cats.find(c => c.name === base.name && c.id !== id);
    if (dup) return toast("Já existe uma categoria com esse nome.");
    const antiga = id ? S.data.cats.find(x => x.id === id) : null;
    await dbPut(store, id ? Object.assign({}, antiga, base) : Object.assign(base, { id: uid(), createdAt: now }));
    if (antiga && antiga.name !== base.name) {
      for (const f of S.data.finance) if (f.cat === antiga.name) await dbPut("finance", Object.assign({}, f, { cat: base.name }));
      for (const c of S.data.cats) if (c.parent === antiga.name) await dbPut("cats", Object.assign({}, c, { parent: base.name }));
      for (const r of S.data.recur) if (r.cat === antiga.name) await dbPut("recur", Object.assign({}, r, { cat: base.name }));
      for (const b of S.data.budgets) if (b.id.split("|")[0] === antiga.name) { await dbDel("budgets", b.id); await dbPut("budgets", Object.assign({}, b, { id: base.name + "|" + b.id.split("|")[1], cat: base.name })); }
    }
  }
  if (type === "trip") {
    const base = { name: g("name"), dest: g("dest"), start: g("start"), end: g("end"), budget: +g("budget") || 0, notes: g("notes"), currency: g("currency") || "BRL", rate: +g("rate") || 1 };
    if (!base.name || !base.start || !base.end) return toast("Preencha nome, início e fim.");
    if (base.end < base.start) return toast("A data final deve ser depois do início.");
    await dbPut(store, id ? Object.assign({}, S.data.trips.find(x => x.id === id), base) : Object.assign(base, { id: uid(), createdAt: now }));
  }
  await loadAll(); closeModal(); render(); toast(id ? "Alterações salvas." : "Criado com sucesso.");
}


/* Recorta o centro da imagem num quadrado e reduz para `lado` px.
   WebP quando o navegador gera (arquivo bem menor); senão PNG. */
async function imagemQuadrada(file, lado) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = url; });
    const m = Math.min(img.naturalWidth, img.naturalHeight);
    if (!m) throw new Error("imagem vazia");
    const cv = document.createElement("canvas");
    cv.width = cv.height = lado;
    const cx = cv.getContext("2d");
    cx.imageSmoothingQuality = "high";
    cx.drawImage(img, (img.naturalWidth - m) / 2, (img.naturalHeight - m) / 2, m, m, 0, 0, lado, lado);
    const webp = cv.toDataURL("image/webp", 0.9);
    return webp.startsWith("data:image/webp") ? webp : cv.toDataURL("image/png");
  } finally { URL.revokeObjectURL(url); }
}
