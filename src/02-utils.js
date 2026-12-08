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
const ehDiaUtil = s => { const d = pd(s).getDay(); return d >= 1 && d <= 5; };
function proximoDiaUtil(s, tras) { let d = s, i = 0; while (!ehDiaUtil(d) && i++ < 7) d = addDays(d, tras ? -1 : 1); return d; }
function dataPorRegra(mes, regra) {
  const y = +mes.slice(0, 4), m = +mes.slice(5, 7) - 1;
  const ultimo = new Date(y, m + 1, 0).getDate();
  const r = regra || { tipo: "dia", dia: 1 };
  if (r.tipo === "ultimo") return iso(new Date(y, m, ultimo));
  if (r.tipo === "diautil") return proximoDiaUtil(r.pos === "ultimo" ? iso(new Date(y, m, ultimo)) : iso(new Date(y, m, 1)), r.pos === "ultimo");
  if (r.tipo === "semana") {
    const wd = +r.wd || 0;
    if (+r.n === -1) { let d = new Date(y, m, ultimo); while (d.getDay() !== wd) d.setDate(d.getDate() - 1); return iso(d); }
    let d = new Date(y, m, 1);
    while (d.getDay() !== wd) d.setDate(d.getDate() + 1);
    d.setDate(d.getDate() + (Math.max(1, +r.n || 1) - 1) * 7);
    return iso(d.getMonth() === m ? d : new Date(y, m, ultimo));
  }
  return iso(new Date(y, m, Math.min(Math.max(1, +r.dia || 1), ultimo)));
}
const regraTexto = r => !r ? "" :
  r.tipo === "ultimo" ? "último dia do mês" :
  r.tipo === "diautil" ? (r.pos === "ultimo" ? "último dia útil" : "primeiro dia útil") :
  r.tipo === "semana" ? ((+r.n === -1 ? "última " : ["1ª", "2ª", "3ª", "4ª", "5ª"][(+r.n || 1) - 1] + " ") + WD3[+r.wd || 0].toLowerCase()) :
  "dia " + (r.dia || 1);
