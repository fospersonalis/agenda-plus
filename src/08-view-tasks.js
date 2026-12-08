/* Agenda+ — Visão de tarefas
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
function viewTasks() {
  const f = S.tasksF.show, t0 = TODAY();
  let list = S.data.tasks.slice();
  if (f === "abertas") list = list.filter(t => !t.done);
  if (f === "concluidas") list = list.filter(t => t.done);
  if (f === "atrasadas") list = list.filter(t => !t.done && t.date && t.date < t0);
  if (f === "hoje") list = list.filter(t => t.date === t0);
  list.sort((a, b) => (a.done - b.done) || String(a.date || "9999").localeCompare(b.date || "9999") || (b.prio - a.prio));
  const abertas = S.data.tasks.filter(t => !t.done);
  let h = '<div class="stats">' +
    stat("Abertas", abertas.length, "bra", "○") +
    stat("Atrasadas", abertas.filter(t => t.date && t.date < t0).length, "neg", "!") +
    stat("Para hoje", S.data.tasks.filter(t => t.date === t0 && !t.done).length, "wrn", "★") +
    stat("Concluídas", S.data.tasks.filter(t => t.done).length, "pos", "✓") + "</div>";
  h += '<div class="filters">';
  [["abertas", "Abertas"], ["hoje", "Hoje"], ["atrasadas", "Atrasadas"], ["concluidas", "Concluídas"], ["todas", "Todas"]]
    .forEach(([k, l]) => h += '<button class="chip ' + (f === k ? "on" : "") + '" data-tf="' + k + '">' + l + "</button>");
  h += '<div class="spacer"></div><button class="btn sm" data-newtype="task">+ Nova tarefa</button></div>';
  const grp = {};
  list.forEach(t => { const k = t.date || "sem-data"; (grp[k] = grp[k] || []).push(t); });
  const keys = Object.keys(grp).sort();
  h += '<div class="card"><div class="cb">';
  if (!keys.length) h += empty("Nenhuma tarefa neste filtro.");
  keys.forEach(k => {
    h += '<div class="glabel"><span>' + (k === "sem-data" ? "Sem data" : fmtLong(k) + (k === t0 ? " · hoje" : "")) + "</span><span>" + grp[k].length + "</span></div>";
    h += grp[k].map(rowTk).join("");
  });
  return h + "</div></div>";
}

/* ------------------------------ 9. Visão Financeiro ------------------------------ */
