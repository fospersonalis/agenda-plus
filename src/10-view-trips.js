/* Agenda+ — Viagens
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
function tripTotals(id) {
  let real = 0, prev = 0;
  S.data.finance.forEach(f => { if (f.tripId === id && f.kind === "despesa") { prev += +f.amount; if (f.paidAt) real += +f.amount; } });
  let receb = 0;
  S.data.finance.forEach(f => { if (f.tripId === id && f.kind === "receita") receb += +f.amount; });
  return { real, prev, receb };
}
function viewTrips() {
  const t0 = TODAY();
  const trips = S.data.trips.slice().sort((a, b) => b.start.localeCompare(a.start));
  const fut = trips.filter(t => t.end >= t0), pas = trips.filter(t => t.end < t0);
  const gastoTotal = trips.reduce((a, t) => a + tripTotals(t.id).prev, 0);
  let h = '<div class="stats">' +
    stat("Viagens registradas", trips.length, "tri", "✈️") +
    stat("Próximas / em curso", fut.length, "bra", "→") +
    stat("Custo total planejado", money(gastoTotal), "neg", "Σ") +
    stat("Orçamento total", money(trips.reduce((a, t) => a + (+t.budget || 0), 0)), "", "◎") + "</div>";
  h += '<div class="filters"><div class="spacer"></div><button class="btn sm" data-newtype="trip">+ Nova viagem</button></div>';
  if (!trips.length) return h + '<div class="card"><div class="cb">' + empty("Nenhuma viagem ainda. Crie uma viagem e depois vincule compromissos e custos a ela.") + "</div></div>";
  const block = (title, arr) => {
    if (!arr.length) return "";
    let x = '<div class="glabel"><span>' + title + "</span><span>" + arr.length + "</span></div><div class='tripgrid'>";
    arr.forEach(t => {
      const tt = tripTotals(t.id), bud = +t.budget || 0;
      const pct = bud ? Math.min(100, (tt.prev / bud) * 100) : 0, over = bud && tt.prev > bud;
      const dias = Math.round((pd(t.end) - pd(t.start)) / 86400000) + 1;
      const ev = S.data.events.filter(e => e.tripId === t.id).length;
      const tk = S.data.tasks.filter(k => k.tripId === t.id).length;
      const lanc = S.data.finance.filter(f => f.tripId === t.id).length;
      const emCurso = t.start <= t0 && t0 <= t.end;
      x += '<div class="card" style="border-left:4px solid var(--trip)"><div class="ch"><h3>✈️ ' + esc(t.name) +
        (emCurso ? ' <span class="badge" style="color:var(--trip)">em curso</span>' : "") + '</h3><button class="mini-btn" data-open="trips:' + t.id + '">✎</button></div><div class="cb">' +
        '<div class="hint">' + esc(t.dest || "Sem destino definido") + " · " + fmtBR(t.start) + " → " + fmtBR(t.end) + " · " + dias + " dia(s)</div>" +
        '<div style="display:flex;justify-content:space-between;font-size:12.5px"><span>Custos lançados</span><b class="neg">' + money(tt.prev) + "</b></div>" +
        '<div style="display:flex;justify-content:space-between;font-size:12.5px"><span>Já pago</span><b>' + money(tt.real) + "</b></div>" +
        (bud ? '<div style="display:flex;justify-content:space-between;font-size:12.5px"><span>Orçamento</span><b>' + money(bud) + "</b></div>" +
          '<div class="bar"><i class="' + (over ? "over" : "") + '" style="width:' + (over ? 100 : pct) + '%"></i></div>' +
          '<div class="hint">' + (over ? "Estourou em " + money(tt.prev - bud) : "Resta " + money(bud - tt.prev)) + " · " + Math.round(bud ? (tt.prev / bud) * 100 : 0) + "% usado</div>" : "") +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">' +
        '<span class="badge">' + lanc + " lançamento(s)</span><span class='badge'>" + ev + " compromisso(s)</span><span class='badge'>" + tk + " tarefa(s)</span></div>" +
        '<div style="display:flex;gap:6px;margin-top:6px"><button class="btn sm ghost" data-tripfin="' + t.id + '">Ver finanças</button>' +
        '<button class="btn sm ghost" data-goday="' + t.start + '">Ir para o período</button>' +
        '<button class="btn sm ghost" data-newfintrip="' + t.id + '">+ Custo</button>' +
        '<button class="btn sm ghost" data-tripchk2="' + t.id + '">✅ Checklist</button></div>' +
        "</div></div>";
    });
    return x + "</div>";
  };
  return h + block("Próximas e em curso", fut) + block("Viagens passadas", pas);
}
