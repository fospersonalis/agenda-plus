/* Agenda+ — Busca global
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
function viewSearch() {
  const q = norm(S.q);
  if (!q) return '<div class="card"><div class="cb">' + empty("Digite algo na busca para pesquisar em compromissos, tarefas, lançamentos e viagens.") + "</div></div>";
  const hit = s => norm(s).includes(q);
  const ev = S.data.events.filter(e => hit(e.title) || hit(e.notes) || hit(e.local) || hit(e.cat));
  const tk = S.data.tasks.filter(t => hit(t.title) || hit(t.notes) || hit(t.cat));
  const fn = S.data.finance.filter(f => hit(f.desc) || hit(f.notes) || hit(f.cat) || hit(f.account)).sort((a, b) => b.due.localeCompare(a.due));
  const tr = S.data.trips.filter(t => hit(t.name) || hit(t.dest) || hit(t.notes));
  const at = achaAtivos(S.q);
  const tot = ev.length + tk.length + fn.length + tr.length + at.length;
  const somaFn = fn.reduce((a, f) => a + (f.kind === "transf" ? 0 : f.kind === "receita" ? +f.amount : -f.amount), 0);
  let h = '<div class="stats">' + stat("Resultados", tot, "bra", "🔎") + stat("Compromissos", ev.length, "", "📅") +
    stat("Tarefas", tk.length, "", "✅") + stat("Lançamentos", fn.length, "", "💰") +
    stat("Soma dos lançamentos", money(somaFn), somaFn >= 0 ? "pos" : "neg", "Σ") + "</div>";
  if (!tot) return h + '<div class="card"><div class="cb">' + empty('Nada encontrado para "' + S.q + '".') + "</div></div>";
  if (tot > 150) h += '<div class="hint" style="margin:-4px 0 8px">Mostrando os 150 primeiros de cada tipo. Refine a busca para ver o resto.</div>';
  if (at.length) {
    const linhas = carteira().linhas;
    h += card("📈 Investimentos", at.length, '<div class="list">' + at.map(a => invRow(linhas.find(l => l.a.id === a.id))).join("") + "</div>", "") + "<div style='height:12px'></div>";
  }
  if (fn.length) h += card("💰 Lançamentos", fn.length, fn.slice(0, 150).map(f => '<div>' + rowFn(f) + "</div>").join(""), "") + "<div style='height:12px'></div>";
  if (ev.length) h += card("📅 Compromissos", ev.length, ev.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 150).map(e => rowEv(e).replace('class="t2">', 'class="t2"><span>' + fmtBR(e.date) + "</span>")).join(""), "") + "<div style='height:12px'></div>";
  if (tk.length) h += card("✅ Tarefas", tk.length, tk.slice(0, 150).map(rowTk).join(""), "") + "<div style='height:12px'></div>";
  if (tr.length) h += card("✈️ Viagens", tr.length, tr.map(t => '<div class="row" style="border-left-color:var(--trip)" data-open="trips:' + t.id + '"><div style="font-size:16px">✈️</div><div class="grow"><div class="t1">' + esc(t.name) + '</div><div class="t2"><span>' + esc(t.dest || "") + "</span><span>· " + fmtBR(t.start) + " → " + fmtBR(t.end) + '</span></div></div><div class="val tri">' + money(tripTotals(t.id).prev) + "</div></div>").join(""), "");
  return h;
}

/* ------------------------------ 13. Modal / formulários ------------------------------ */
