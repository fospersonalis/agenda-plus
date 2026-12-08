/* Agenda+ — Grade de horas, arrastar, conflitos, lembretes e ICS
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
/* ================= 10g. Calendário: grade de horas, arrastar, conflitos, ICS ================= */
const HR0 = 6, HR1 = 23, PXH = 44;          /* faixa exibida e altura da hora */
const minOf = t => { const p = String(t || "").split(":"); return (+p[0] || 0) * 60 + (+p[1] || 0); };
const hhmm = m => pad(Math.floor(m / 60) % 24) + ":" + pad(m % 60);
const evDur = e => { const a = minOf(e.start), b = e.end ? minOf(e.end) : a + 60; return Math.max(20, b - a); };
/* Distribui eventos simultâneos em colunas, para que não fiquem empilhados. */
function layoutDia(evs) {
  const its = evs.map(e => ({ e: e, ini: minOf(e.start), fim: minOf(e.start) + evDur(e) })).sort((a, b) => a.ini - b.ini || a.fim - b.fim);
  const grupos = [];
  let atual = [], fimMax = -1;
  its.forEach(it => {
    if (atual.length && it.ini >= fimMax) { grupos.push(atual); atual = []; fimMax = -1; }
    atual.push(it); fimMax = Math.max(fimMax, it.fim);
  });
  if (atual.length) grupos.push(atual);
  const out = [];
  grupos.forEach(g => {
    const cols = [];
    g.forEach(it => {
      let c = cols.findIndex(fim => it.ini >= fim);
      if (c < 0) { c = cols.length; cols.push(0); }
      cols[c] = it.fim; it.col = c;
    });
    g.forEach(it => out.push({ e: it.e, col: it.col, cols: cols.length }));
  });
  return out;
}
function conflitos(date) {
  const evs = evOn(date).filter(e => !e.allDay && e.start);
  const set = new Set();
  for (let i = 0; i < evs.length; i++) for (let j = i + 1; j < evs.length; j++) {
    const a = evs[i], b = evs[j], ai = minOf(a.start), af = ai + evDur(a), bi = minOf(b.start), bf = bi + evDur(b);
    if (ai < bf && bi < af) { set.add(a.id); set.add(b.id); }
  }
  return set;
}
function viewWeekGrid() {
  const a = startOfWeek(S.anchor);
  const dias = []; for (let i = 0; i < 7; i++) dias.push(addDays(a, i));
  let head = '<div class="wkhead"><div class="wkgut"></div>' + dias.map(s => {
    const d = pd(s), b = dayBalance(s);
    return '<div class="wkdh ' + (s === TODAY() ? "today" : "") + '" data-day="' + s + '"><div class="wd">' + WD[d.getDay()] + '</div><div class="dd">' + d.getDate() + "</div>" +
      (b.inn || b.out ? '<div style="font-size:10px;font-weight:700;color:' + (b.net >= 0 ? "var(--in)" : "var(--out)") + '">' + moneyShort(b.net) + "</div>" : "") + "</div>";
  }).join("") + "</div>";
  /* faixa de itens sem hora */
  let banda = '<div class="wkband"><div class="wkgut">dia<br>todo</div>' + dias.map(s => {
    const itens = [];
    tripsOn(s).forEach(t => itens.push('<div class="pill p-tr" data-open="trips:' + t.id + '">✈️ ' + esc(t.name) + "</div>"));
    evOn(s).filter(e => e.allDay || !e.start).forEach(e => itens.push('<div class="pill p-ev" draggable="true" data-drag="events:' + e.id + '" data-open="events:' + e.id + '">' + esc(e.title) + "</div>"));
    fnOn(s).forEach(f => itens.push(pillFn(f)));
    tkOn(s).forEach(t => itens.push(pillTk(t)));
    return '<div class="wkbc" data-drop="' + s + '" data-allday="1">' + itens.join("") + "</div>";
  }).join("") + "</div>";
  /* grade de horas */
  let gut = '<div class="wkgut">';
  for (let h = HR0; h <= HR1; h++) gut += '<div class="wkh" style="height:' + PXH + 'px">' + pad(h) + ":00</div>";
  gut += "</div>";
  let cols = dias.map(s => {
    const conf = conflitos(s);
    let linhas = "";
    for (let h = HR0; h <= HR1; h++) linhas += '<div class="wkslot" style="height:' + PXH + 'px" data-slot="' + s + "|" + pad(h) + ':00"></div>';
    const blocos = layoutDia(evOn(s).filter(e => !e.allDay && e.start)).map(it => {
      const e = it.e;
      const top = ((minOf(e.start) - HR0 * 60) / 60) * PXH, alt = (evDur(e) / 60) * PXH;
      if (top + alt < 0) return "";
      const larg = 100 / it.cols, esq = it.col * larg;
      return '<div class="wkev' + (conf.has(e.id) ? " conf" : "") + '" draggable="true" data-drag="events:' + e.id + '" data-open="events:' + e.id + '" ' +
        'tabindex="0" role="button" aria-label="' + esc(e.title) + " às " + (e.start || "") + '" ' +
        'style="top:' + Math.max(0, top) + "px;height:" + Math.max(18, alt) + "px;left:calc(" + esq + "% + 2px);width:calc(" + larg + '% - 4px)" title="' + esc(e.title) + " · " + (e.start || "") + (e.end ? "–" + e.end : "") + (conf.has(e.id) ? " — conflito de horário" : "") + '">' +
        "<b>" + (e.start || "") + "</b> " + esc(e.title) +
        '<span class="wkgrip" data-resize="' + e.id + '" title="Arraste para mudar a duração"></span></div>';
    }).join("");
    return '<div class="wkcol ' + (s === TODAY() ? "today" : "") + '" data-drop="' + s + '">' + linhas + blocos + "</div>";
  }).join("");
  const agora = pd(TODAY()) && dias.includes(TODAY()) ? '<div class="nowline" style="top:' + (((new Date().getHours() * 60 + new Date().getMinutes()) - HR0 * 60) / 60) * PXH + 'px"></div>' : "";
  return '<div class="wkwrap">' + head + banda + '<div class="wkbody">' + gut + '<div class="wkgrid">' + cols + agora + "</div></div></div>" +
    '<div class="hint" style="margin-top:8px">Arraste um compromisso para mudar dia e horário. Blocos com borda vermelha estão em conflito.</div>';
}
function bindCalendarDnD() {
  const m = $("#main");
  let arrastando = null;
  m.querySelectorAll("[data-drag]").forEach(el => {
    el.addEventListener("dragstart", (e) => {
      arrastando = el.dataset.drag;
      e.dataTransfer.effectAllowed = "move";
      try { e.dataTransfer.setData("text/plain", el.dataset.drag); } catch (x) { }
      el.classList.add("arrastando");
    });
    el.addEventListener("dragend", () => {
      arrastando = null; el.classList.remove("arrastando");
      m.querySelectorAll(".dragover").forEach(x => x.classList.remove("dragover"));
    });
  });
  /* Move compromisso, tarefa ou lançamento para outro dia (e horário). */
  const solta = async (chave, novaData, novaHora, diaTodo) => {
    const [store, id] = String(chave || "").split(":");
    if (!store || !id) return;
    if (store === "events") {
      const ev = S.data.events.find(x => x.id === id); if (!ev) return;
      if (ev.date === novaData && (novaHora == null || ev.start === novaHora) && !diaTodo) return;
      const dur = evDur(ev), patch = { date: novaData };
      if (diaTodo) { patch.allDay = true; patch.start = ""; patch.end = ""; }
      else if (novaHora != null) { patch.allDay = false; patch.start = novaHora; patch.end = hhmm(Math.min(23 * 60 + 59, minOf(novaHora) + dur)); }
      await act("mover compromisso", () => dbPut("events", Object.assign({}, ev, patch)));
      await loadAll(); render();
      toast("Movido para " + fmtBR(novaData) + (patch.start ? " às " + patch.start : ""));
    } else if (store === "tasks") {
      const tk = S.data.tasks.find(x => x.id === id); if (!tk || tk.date === novaData) return;
      await act("mover tarefa", () => dbPut("tasks", Object.assign({}, tk, { date: novaData })));
      await loadAll(); render(); toast("Tarefa movida para " + fmtBR(novaData));
    } else if (store === "finance") {
      const f = S.data.finance.find(x => x.id === id); if (!f || f.due === novaData) return;
      if (isClosed(f.due) || isClosed(novaData)) return toast("Mês fechado — reabra o período para mover.");
      if (f.paidAt) return toast("Lançamento já baixado: altere pela ficha se quiser mudar a data.");
      await act("mover vencimento", () => dbPut("finance", Object.assign({}, f, { due: novaData })));
      await loadAll(); render(); toast("Vencimento movido para " + fmtBR(novaData));
    }
  };
  m.querySelectorAll("[data-drop],[data-day],.mcell").forEach(zona => {
    zona.addEventListener("dragover", (e) => { if (!arrastando) return; e.preventDefault(); zona.classList.add("dragover"); });
    zona.addEventListener("dragleave", () => zona.classList.remove("dragover"));
    zona.addEventListener("drop", (e) => {
      e.preventDefault(); zona.classList.remove("dragover");
      const dia = zona.dataset.drop || zona.dataset.day;
      const chave = arrastando || (() => { try { return e.dataTransfer.getData("text/plain"); } catch (x) { return ""; } })();
      if (!dia || !chave) return;
      if (zona.dataset.allday) return solta(chave, dia, null, true);
      if (zona.classList.contains("wkcol")) {
        const r = zona.getBoundingClientRect();
        const min = HR0 * 60 + Math.round(((e.clientY - r.top) / PXH) * 60 / 15) * 15;
        return solta(chave, dia, hhmm(Math.max(0, Math.min(23 * 60 + 45, min))), false);
      }
      solta(chave, dia, null, false);
    });
  });
  /* Redimensionar a duração arrastando a alça de baixo do bloco. */
  m.querySelectorAll("[data-resize]").forEach(gr => {
    gr.addEventListener("pointerdown", (e) => {
      e.preventDefault(); e.stopPropagation();
      const bloco = gr.parentElement, ev = S.data.events.find(x => x.id === gr.dataset.resize);
      if (!ev) return;
      const y0 = e.clientY, h0 = bloco.offsetHeight;
      bloco.classList.add("resizing");
      gr.setPointerCapture(e.pointerId);
      const mover = (e2) => {
        const nova = Math.max(PXH / 4, h0 + (e2.clientY - y0));
        bloco.style.height = nova + "px";
      };
      const soltar = async (e2) => {
        gr.removeEventListener("pointermove", mover);
        gr.removeEventListener("pointerup", soltar);
        bloco.classList.remove("resizing");
        const minutos = Math.max(15, Math.round((bloco.offsetHeight / PXH) * 60 / 15) * 15);
        const fim = hhmm(Math.min(23 * 60 + 59, minOf(ev.start) + minutos));
        if (fim !== ev.end) {
          await act("mudar duração", () => dbPut("events", Object.assign({}, ev, { end: fim })));
          await loadAll(); render(); toast("Duração: " + minutos + " min (até " + fim + ")");
        }
      };
      gr.addEventListener("pointermove", mover);
      gr.addEventListener("pointerup", soltar);
    });
  });
}

/* ---- lembretes (funcionam com o app aberto) ---- */
let TIMERS = [];
function scheduleReminders() {
  TIMERS.forEach(clearTimeout); TIMERS = [];
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const agora = Date.now();
  S.data.events.filter(e => e.date === TODAY() && e.start && +e.remind > 0).forEach(e => {
    const alvo = pd(e.date).getTime() + minOf(e.start) * 60000 - (+e.remind) * 60000;
    const dt = alvo - agora;
    if (dt > 0 && dt < 12 * 3600 * 1000) TIMERS.push(setTimeout(() => {
      new Notification("Agenda+ — " + e.title, { body: "Começa às " + e.start + (e.local ? " · " + e.local : ""), tag: "ev-" + e.id });
    }, dt));
  });
}

/* ---- ICS ---- */
const icsDT = (d, t) => d.replace(/-/g, "") + (t ? "T" + t.replace(":", "") + "00" : "");
const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo"; } catch (e) { return "America/Sao_Paulo"; } })();
/* VTIMEZONE mínimo: o Brasil não usa horário de verão desde 2019, então um
   offset fixo descreve o fuso corretamente e evita a ambiguidade do floating time. */
function vtimezone() {
  const off = -new Date().getTimezoneOffset();
  const sinal = off < 0 ? "-" : "+", h = pad(Math.floor(Math.abs(off) / 60)), m = pad(Math.abs(off) % 60);
  const utc = sinal + h + m;
  return ["BEGIN:VTIMEZONE", "TZID:" + TZ, "BEGIN:STANDARD", "DTSTART:19700101T000000",
    "TZOFFSETFROM:" + utc, "TZOFFSETTO:" + utc, "TZNAME:" + TZ, "END:STANDARD", "END:VTIMEZONE"];
}
const icsEsc = s => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
function exportICS() {
  const evs = S.data.events.slice().sort((a, b) => a.date.localeCompare(b.date));
  if (!evs.length) return toast("Nenhum compromisso para exportar.");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  let out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Agenda+//PT-BR//", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"].concat(vtimezone());
  evs.forEach(e => {
    out.push("BEGIN:VEVENT", "UID:" + e.id + "@agendaplus", "DTSTAMP:" + stamp);
    if (e.allDay || !e.start) {
      out.push("DTSTART;VALUE=DATE:" + icsDT(e.date, ""), "DTEND;VALUE=DATE:" + icsDT(addDays(e.date, 1), ""));
    } else {
      out.push("DTSTART;TZID=" + TZ + ":" + icsDT(e.date, e.start), "DTEND;TZID=" + TZ + ":" + icsDT(e.date, e.end || hhmm(minOf(e.start) + 60)));
    }
    out.push("SUMMARY:" + icsEsc(e.title));
    if (e.local) out.push("LOCATION:" + icsEsc(e.local));
    const tr = e.tripId ? tripById(e.tripId) : null;
    const desc = [e.notes, e.cat ? "Categoria: " + e.cat : "", tr ? "Viagem: " + tr.name : ""].filter(Boolean).join("\n");
    if (desc) out.push("DESCRIPTION:" + icsEsc(desc));
    if (+e.remind > 0) out.push("BEGIN:VALARM", "TRIGGER:-PT" + (+e.remind) + "M", "ACTION:DISPLAY", "DESCRIPTION:" + icsEsc(e.title), "END:VALARM");
    out.push("END:VEVENT");
  });
  out.push("END:VCALENDAR");
  download("agenda-" + TODAY() + ".ics", out.join("\r\n"), "text/calendar;charset=utf-8");
  toast(evs.length + " compromisso(s) exportado(s) em .ics.");
}
function parseICS(txt) {
  const linhas = txt.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").split(/\r?\n/);
  const evs = []; let cur = null;
  linhas.forEach(l => {
    if (/^BEGIN:VEVENT/i.test(l)) { cur = {}; return; }
    if (/^END:VEVENT/i.test(l)) { if (cur && cur.date) evs.push(cur); cur = null; return; }
    if (!cur) return;
    const i = l.indexOf(":"); if (i < 0) return;
    const chave = l.slice(0, i), val = l.slice(i + 1).replace(/\\n/g, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");
    const nome = chave.split(";")[0].toUpperCase();
    if (nome === "SUMMARY") cur.title = val;
    else if (nome === "LOCATION") cur.local = val;
    else if (nome === "DESCRIPTION") cur.notes = val;
    else if (nome === "UID") cur.uid = val;
    else if (nome === "DTSTART" || nome === "DTEND") {
      const m = val.match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
      if (!m) return;
      const d = m[1] + "-" + m[2] + "-" + m[3], t = m[4] ? m[4] + ":" + m[5] : "";
      if (nome === "DTSTART") { cur.date = d; cur.start = t; cur.allDay = !t; }
      else cur.end = t;
    }
  });
  return evs;
}
function importICS() {
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = ".ics,text/calendar";
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    const evs = parseICS(await f.text());
    if (!evs.length) return toast("Nenhum compromisso encontrado no arquivo.");
    let novos = 0, dup = 0;
    await act("importar " + evs.length + " compromisso(s)", async () => {
      for (const e of evs) {
        const existe = S.data.events.some(x => (e.uid && x.icsUid === e.uid) || (x.title === e.title && x.date === e.date && (x.start || "") === (e.start || "")));
        if (existe) { dup++; continue; }
        await dbPut("events", {
          id: uid(), title: e.title || "Compromisso", date: e.date, start: e.start || "", end: e.end || "",
          allDay: !!e.allDay, cat: "Outro", local: e.local || "", tripId: "", notes: e.notes || "",
          remind: 0, icsUid: e.uid || "", createdAt: new Date().toISOString()
        });
        novos++;
      }
    });
    await loadAll(); render();
    toast(novos + " importado(s)" + (dup ? ", " + dup + " já existiam" : "") + ".");
  };
  inp.click();
}
