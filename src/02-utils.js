/* Agenda+ — Utilidades: datas, moeda, escape e constantes de domínio
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
const APP_VER = "6.0.0";
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const pad = n => String(n).padStart(2, "0");
const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const pd = s => { const p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };
const TODAY = () => iso(new Date());
const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); };
const addMonths = (s, n) => {
  const d = pd(s), day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return iso(d);
};
const startOfWeek = s => addDays(s, -pd(s).getDay());
const monthKey = s => String(s).slice(0, 7);
const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const money = n => BRL.format(Number(n) || 0);
const moneyShort = n => {
  const v = Number(n) || 0, a = Math.abs(v);
  if (a >= 1000000) return (v / 1000000).toFixed(1).replace(".", ",") + "M";
  if (a >= 1000) return (v / 1000).toFixed(1).replace(".", ",") + "k";
  return v.toFixed(0);
};
const WD = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const WD3 = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const fmtBR = s => { const d = pd(s); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear(); };
const fmtLong = s => { const d = pd(s); return WD3[d.getDay()] + ", " + d.getDate() + " de " + MES[d.getMonth()].toLowerCase() + " de " + d.getFullYear(); };
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const $ = s => document.querySelector(s);

const CAT_OUT = ["Moradia", "Alimentação", "Transporte", "Saúde", "Educação", "Lazer", "Assinaturas", "Cartão de crédito", "Impostos e taxas", "Viagem", "Família", "Outros"];
const CAT_IN = ["Salário", "Freelance / PJ", "Reembolso", "Investimentos", "Vendas", "Aluguel recebido", "Outros"];
const CAT_EV = ["Trabalho", "Pessoal", "Família", "Saúde", "Estudo", "Viagem", "Financeiro", "Outro"];
const PRIO = { 3: { l: "Alta", c: "var(--out)" }, 2: { l: "Média", c: "var(--warn)" }, 1: { l: "Baixa", c: "var(--soft)" } };

/* ------------------------------ 3. Estado ------------------------------ */

/* ---- regras de recorrência de data ----
   {tipo:"dia", dia:5} · {tipo:"ultimo"} · {tipo:"diautil", pos:"primeiro"|"ultimo"}
   {tipo:"semana", n:1..5 ou -1 (última), wd:0..6}                                */
/* Feriados bancários nacionais: fixos + móveis pela Páscoa (Carnaval seg/ter,
   Sexta-feira Santa, Corpus Christi). Feriados estaduais/municipais não entram. */
function pascoa(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return new Date(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}
const FERIADOS_CACHE = {};
function feriadosAno(y) {
  if (FERIADOS_CACHE[y]) return FERIADOS_CACHE[y];
  const p = pascoa(y), rel = n => { const d = new Date(p); d.setDate(d.getDate() + n); return iso(d); };
  const fixos = [["01-01", "Confraternização Universal"], ["04-21", "Tiradentes"], ["05-01", "Dia do Trabalho"], ["09-07", "Independência"],
    ["10-12", "Nossa Senhora Aparecida"], ["11-02", "Finados"], ["11-15", "Proclamação da República"], ["11-20", "Consciência Negra"], ["12-25", "Natal"]];
  const out = {};
  fixos.forEach(f => { out[y + "-" + f[0]] = f[1]; });
  out[rel(-48)] = "Carnaval"; out[rel(-47)] = "Carnaval"; out[rel(-2)] = "Sexta-feira Santa"; out[rel(60)] = "Corpus Christi";
  return (FERIADOS_CACHE[y] = out);
}
const feriado = s => feriadosAno(+String(s).slice(0, 4))[s] || "";
const ehDiaUtil = s => { const d = pd(s).getDay(); return d >= 1 && d <= 5 && !feriado(s); };
function proximoDiaUtil(s, tras) { let d = s, i = 0; while (!ehDiaUtil(d) && i++ < 10) d = addDays(d, tras ? -1 : 1); return d; }
function nesimoDiaUtil(y, m, n) { let d = proximoDiaUtil(iso(new Date(y, m, 1))); for (let k = 1; k < n; k++) d = proximoDiaUtil(addDays(d, 1)); return d; }
/* "se cair em fim de semana ou feriado": antes = antecipa, depois = adia */
const ajustaUtil = (s, aj) => aj === "antes" ? proximoDiaUtil(s, true) : aj === "depois" ? proximoDiaUtil(s) : s;
function dataPorRegra(mes, regra) {
  const y = +mes.slice(0, 4), m = +mes.slice(5, 7) - 1;
  const ultimo = new Date(y, m + 1, 0).getDate();
  const r = regra || { tipo: "dia", dia: 1 };
  if (r.tipo === "diautil") {
    if (r.pos === "ultimo") return proximoDiaUtil(iso(new Date(y, m, ultimo)), true);
    const n = r.pos === "primeiro" || !r.pos ? 1 : Math.max(1, Math.min(22, +r.pos || 1));
    return nesimoDiaUtil(y, m, n);
  }
  let out;
  if (r.tipo === "ultimo") out = iso(new Date(y, m, ultimo));
  else if (r.tipo === "semana") {
    const wd = +r.wd || 0;
    if (+r.n === -1) { const d = new Date(y, m, ultimo); while (d.getDay() !== wd) d.setDate(d.getDate() - 1); out = iso(d); }
    else {
      const d = new Date(y, m, 1);
      while (d.getDay() !== wd) d.setDate(d.getDate() + 1);
      d.setDate(d.getDate() + (Math.max(1, +r.n || 1) - 1) * 7);
      out = iso(d.getMonth() === m ? d : new Date(y, m, ultimo));
    }
  } else out = iso(new Date(y, m, Math.min(Math.max(1, +r.dia || 1), ultimo)));
  return ajustaUtil(out, r.ajuste);
}
const regraTexto = r => !r ? "" : (r.tipo === "ultimo" ? "último dia do mês" :
  r.tipo === "diautil" ? (r.pos === "ultimo" ? "último dia útil" : (!r.pos || r.pos === "primeiro" || +r.pos === 1) ? "primeiro dia útil" : (+r.pos) + "º dia útil") :
  r.tipo === "semana" ? ((+r.n === -1 ? "última " : ["1ª", "2ª", "3ª", "4ª", "5ª"][(+r.n || 1) - 1] + " ") + WD3[+r.wd || 0].toLowerCase()) :
  "dia " + (r.dia || 1)) + (r.ajuste === "antes" ? " (antecipa se não for dia útil)" : r.ajuste === "depois" ? " (adia se não for dia útil)" : "");
