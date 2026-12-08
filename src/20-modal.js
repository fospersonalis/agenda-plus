/* Agenda+ — Modal, foco, toast e opções compartilhadas dos formulários
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
const OV = () => $("#ov"), MD = () => $("#modal");
let FOCO_ANTERIOR = null;
function closeModal() {
  OV().classList.remove("on"); MD().innerHTML = "";
  document.removeEventListener("keydown", trapFoco, true);
  if (FOCO_ANTERIOR && document.contains(FOCO_ANTERIOR)) { try { FOCO_ANTERIOR.focus(); } catch (e) { } }
  FOCO_ANTERIOR = null;
}
const FOCAVEIS = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
/* Mantém o Tab dentro do modal: sem isso o teclado escapa para a página atrás. */
function trapFoco(e) {
  if (e.key !== "Tab" || !OV().classList.contains("on")) return;
  const its = Array.from(MD().querySelectorAll(FOCAVEIS)).filter(el => el.offsetParent !== null);
  if (!its.length) return;
  const primeiro = its[0], ultimo = its[its.length - 1];
  if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
  else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
}
function showModal(html, wide) {
  if (!OV().classList.contains("on")) FOCO_ANTERIOR = document.activeElement;
  MD().className = "modal" + (wide ? " wide" : "");
  MD().innerHTML = html;
  OV().classList.add("on");
  const t = MD().querySelector(".mh h3");
  if (t) { t.id = t.id || "mdtit"; MD().setAttribute("aria-labelledby", t.id); }
  document.addEventListener("keydown", trapFoco, true);
  const f = MD().querySelector("input:not([type=hidden]),select,textarea,button");
  if (f) setTimeout(() => { try { f.focus(); } catch (e) { } }, 40);
}
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("on"), 2200); }

const TYPES = { event: ["📅", "Compromisso", "events"], task: ["✅", "Tarefa", "tasks"], fin: ["💰", "Lançamento", "finance"], trip: ["✈️", "Viagem", "trips"], acc: ["🏦", "Conta", "accounts"], rec: ["🔁", "Recorrente", "recur"], goal: ["🐷", "Meta", "goals"], cat: ["🏷️", "Categoria", "cats"] };
const TABS = ["event", "task", "fin", "trip"];
const STORE2TYPE = { events: "event", tasks: "task", finance: "fin", trips: "trip", accounts: "acc", recur: "rec", goals: "goal", cats: "cat" };

function tripOptions(v) {
  return '<select name="tripId"><option value="">— sem viagem —</option>' +
    S.data.trips.slice().sort((a, b) => b.start.localeCompare(a.start)).map(t => '<option value="' + t.id + '"' + (t.id === v ? " selected" : "") + ">✈️ " + esc(t.name) + " (" + fmtBR(t.start) + ")</option>").join("") + "</select>";
}
function accountOptions(v, name) {
  const sel = v || (cashAccounts()[0] || {}).id || "";
  const grp = (lb, arr) => arr.length ? '<optgroup label="' + lb + '">' + arr.map(a => '<option value="' + a.id + '"' + (a.id === sel ? " selected" : "") + ">" + esc(a.name) + "</option>").join("") + "</optgroup>" : "";
  return '<select name="' + (name || "accountId") + '">' + grp("Contas", cashAccounts()) + grp("Cartões de crédito", cards()) + "</select>";
}
function optList(arr, v) { return arr.map(c => '<option value="' + esc(c) + '"' + (c === v ? " selected" : "") + ">" + esc(c) + "</option>").join(""); }
