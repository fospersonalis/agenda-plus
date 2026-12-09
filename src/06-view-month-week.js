/* Agenda+ — Visões de mês e semana (lista)
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
function pillEv(e) {
  const t = e.allDay ? "" : "<b>" + (e.start || "") + "</b> ";
  return '<div class="pill p-ev" draggable="true" data-drag="events:' + e.id + '" data-open="events:' + e.id + '">' + t + esc(e.title) + "</div>";
}
function pillTk(t) {
  return '<div class="pill p-tk ' + (t.done ? "done" : "") + '" draggable="true" data-drag="tasks:' + t.id + '" data-open="tasks:' + t.id + '">' + (t.done ? "✓ " : "○ ") + esc(t.title) + "</div>";
}
function pillFn(f) {
  const cls = f.kind === "receita" ? "p-in" : "p-out";
  const mark = f.paidAt ? "✓" : (isLate(f) ? "!" : "•");
  return '<div class="pill ' + cls + '" draggable="true" data-drag="finance:' + f.id + '" data-open="finance:' + f.id + '">' + mark + " " + esc(f.desc) + " <b>" + moneyShort(f.amount) + "</b></div>";
}
function viewMonth() {
  const a = pd(S.anchor), y = a.getFullYear(), mo = a.getMonth();
  const start = new Date(y, mo, 1 - new Date(y, mo, 1).getDay());
  let h = '<div class="mgrid">' + WD.map(w => '<div class="wd">' + w + "</div>").join("");
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), s = iso(d);
    const out = d.getMonth() !== mo, we = d.getDay() === 0 || d.getDay() === 6;
    const ev = evOn(s), tk = tkOn(s), fn = fnOn(s), tr = tripsOn(s);
    const bal = dayBalance(s);
    let badge = "";
    if (bal.inn || bal.out) {
      const c = bal.net >= 0 ? "var(--in)" : "var(--out)", bg = bal.net >= 0 ? "var(--in-soft)" : "var(--out-soft)";
      badge = '<span class="daybal" style="color:' + c + ";background:" + bg + '">' + (bal.net >= 0 ? "+" : "−") + moneyShort(Math.abs(bal.net)) + "</span>";
    }
    const items = [];
    tr.forEach(t => items.push('<div class="pill p-tr" data-open="trips:' + t.id + '">✈️ ' + esc(t.name) + "</div>"));
    ev.forEach(e => items.push(pillEv(e)));
    fn.forEach(f => items.push(pillFn(f)));
    tk.forEach(t => items.push(pillTk(t)));
    const fer = feriado(s);
    if (fer) items.unshift('<div class="pill p-fer" title="Feriado nacional">' + esc(fer) + "</div>");
    const shown = items.slice(0, 4).join("");
    const more = items.length > 4 ? '<div class="more">+' + (items.length - 4) + " mais</div>" : "";
    const resumo = [ev.length ? ev.length + " compromisso(s)" : "", tk.length ? tk.length + " tarefa(s)" : "", fn.length ? fn.length + " lançamento(s)" : ""].filter(Boolean).join(", ");
    h += '<div class="mcell ' + (out ? "out " : "") + (we || fer ? "weekend " : "") + (s === TODAY() ? "today" : "") + '" data-day="' + s + '"' +
      ' tabindex="0" role="button" aria-label="' + fmtLong(s) + (resumo ? " — " + resumo : " — sem itens") + '">' +
      '<div class="top"><span class="dnum">' + d.getDate() + "</span>" + badge + '</div><div class="pills">' + shown + more + "</div></div>";
  }
  return h + "</div>";
}


/* ------------------------------ 7. Visão Dia ------------------------------ */
