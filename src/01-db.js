/* Agenda+ — Banco local: IndexedDB com fallback para localStorage, journal e desfazer
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
/* =========================================================================
   Agenda+ — calendário + tarefas + gestão financeira pessoal
   Armazenamento 100% local (IndexedDB). Pronto para PWA / Capacitor.
   ========================================================================= */
"use strict";

/* ------------------------------ 1. Banco ------------------------------ */
const DB_NAME = "agendaplus", DB_VER = 6;
const STORES = ["events", "tasks", "finance", "trips", "accounts", "invoices", "cats", "budgets", "recur", "goals", "rules", "closes", "files", "imports", "undo", "audit", "meta", "assets", "invops"];
/* Stores em que excluir é reversível: o registro ganha deletedAt e vai para a
   lixeira em vez de sumir. Os demais são técnicos e apagam de vez. */
const SOFT = ["events", "tasks", "finance", "trips", "accounts", "cats", "recur", "goals", "budgets", "rules", "files", "assets", "invops"];
let _db = null;

function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = (e) => {
      const db = e.target.result;
      STORES.forEach(name => {
        if (!db.objectStoreNames.contains(name)) {
          const st = db.createObjectStore(name, { keyPath: "id" });
          if (name === "finance") { st.createIndex("due", "due"); st.createIndex("tripId", "tripId"); }
          else if (name === "trips") { st.createIndex("start", "start"); }
          else if (["accounts", "invoices", "cats", "budgets", "recur", "goals", "rules", "closes", "files", "imports", "undo", "audit", "meta", "assets", "invops"].includes(name)) { /* chave simples */ }
          else { st.createIndex("date", "date"); st.createIndex("tripId", "tripId"); }
        }
      });
    };
    r.onsuccess = () => { _db = r.result; res(_db); };
    r.onerror = () => rej(r.error);
  });
}
function tx(store, mode = "readonly") { return _db.transaction(store, mode).objectStore(store); }

/* Fallback: alguns navegadores bloqueiam IndexedDB quando o arquivo é aberto
   direto do disco (file://). Nesse caso usamos localStorage automaticamente. */
let BACKEND = "idb";
const LS_KEY = "agendaplus-data";
let LS = {}; STORES.forEach(k => { LS[k] = []; });
function lsLoad() { try { const j = JSON.parse(localStorage.getItem(LS_KEY)); if (j) LS = Object.assign(LS, j); } catch (e) { } }
function lsSave() { try { localStorage.setItem(LS_KEY, JSON.stringify(LS)); } catch (e) { toast("Armazenamento local cheio — exporte um backup."); } }

async function dbAll(store) {
  const bruto = BACKEND === "ls" ? (LS[store] || []).slice()
    : await new Promise((res, rej) => { const r = tx(store).getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => rej(r.error); });
  if (store === "meta" || !bruto.some(r => r && r.__enc)) return bruto;
  const out = [];
  for (const r of bruto) { const d = await vaultDecifrar(r); if (d) out.push(d); }
  return out;
}
/* Journal: toda escrita passa por aqui, então o desfazer é automático.
   A pilha é persistida no store "undo", então sobrevive ao recarregar. */
const UNDO_MAX = 40, UNDO_BYTES = 400 * 1024;
let UNDO = [];
let TXN = null, TXN_OFF = false, SEM_CARIMBO = false;

function txnBegin(label) { if (TXN_OFF) return; TXN = { id: uid(), label: label, changes: [], at: new Date().toISOString() }; }
async function txnEnd() {
  if (TXN_OFF || !TXN) { TXN = null; return; }
  const t = TXN; TXN = null;
  if (!t.changes.length) return;
  UNDO.push(t);
  while (UNDO.length > UNDO_MAX) UNDO.shift();
  const antes = TXN_OFF, antesC = SEM_CARIMBO;
  TXN_OFF = true; SEM_CARIMBO = true;
  try {
    if (JSON.stringify(t).length <= UNDO_BYTES) await dbPut("undo", t);
    else t.semPersistir = true;
    for (const c of t.changes) {
      const tipo = !c.before ? "criou" : (c.after && c.after.deletedAt ? "excluiu" : (!c.after ? "apagou" : "alterou"));
      await dbPut("audit", {
        id: uid(), at: t.at, label: t.label, store: c.store, recId: c.id, kind: tipo,
        desc: rotulo(c.after || c.before)
      });
    }
    const velhos = (await dbAll("undo")).sort((a, b) => String(a.at).localeCompare(b.at));
    for (const v of velhos.slice(0, Math.max(0, velhos.length - UNDO_MAX))) await dbDelHard("undo", v.id);
    const aud = await dbAll("audit");
    if (aud.length > 2000) {
      const ord = aud.sort((a, b) => String(a.at).localeCompare(b.at));
      for (const v of ord.slice(0, aud.length - 2000)) await dbDelHard("audit", v.id);
    }
  } catch (e) { /* journal é best-effort */ }
  TXN_OFF = antes; SEM_CARIMBO = antesC;
}
const rotulo = r => (r && (r.title || r.desc || r.name || r.cat)) || "";
function txnRec(store, id, before, after) {
  if (TXN_OFF || !TXN) return;
  if (store === "undo" || store === "audit") return;
  TXN.changes.push({ store: store, id: id, before: before ? JSON.parse(JSON.stringify(before)) : null, after: after ? JSON.parse(JSON.stringify(after)) : null });
}
const snapshot = (store, id) => (S.data[store] || []).find(x => x.id === id) || (S.trash && S.trash[store] || []).find(x => x.id === id) || null;

async function undoLast() {
  if (!UNDO.length) return toast("Nada para desfazer.");
  const t = UNDO.pop();
  TXN_OFF = true; SEM_CARIMBO = true;
  try {
    for (let i = t.changes.length - 1; i >= 0; i--) {
      const c = t.changes[i];
      if (c.before === null) await dbDelHard(c.store, c.id);
      else await dbPut(c.store, c.before);
    }
    await dbDelHard("undo", t.id);
  } finally { TXN_OFF = false; SEM_CARIMBO = false; }
  await loadAll(); render();
  toast("Desfeito: " + t.label);
}
async function loadUndo() {
  try {
    UNDO = (await dbAll("undo")).sort((a, b) => String(a.at).localeCompare(b.at)).slice(-UNDO_MAX);
  } catch (e) { UNDO = []; }
}
/* Envolve uma ação do usuário: tudo que ela gravar vira um passo de desfazer. */
async function act(label, fn) {
  txnBegin(label);
  try { await fn(); } finally { await txnEnd(); }
}

async function dbPut(store, obj) {
  if (!SEM_CARIMBO) {
    if (!obj.createdAt) obj.createdAt = new Date().toISOString();
    obj.updatedAt = new Date().toISOString();
    if (obj.deletedAt === undefined) obj.deletedAt = "";
  }
  txnRec(store, obj.id, snapshot(store, obj.id), obj);
  if (VAULT_KEY && store !== "meta") obj = await vaultCifrar(obj);
  if (BACKEND === "ls") { const a = LS[store] = LS[store] || []; const i = a.findIndex(x => x.id === obj.id); if (i >= 0) a[i] = obj; else a.push(obj); lsSave(); return Promise.resolve(obj); }
  return new Promise((res, rej) => {
    const r = tx(store, "readwrite").put(obj);
    r.onsuccess = () => res(obj);
    r.onerror = () => {
      const e = r.error;
      if (e && (e.name === "QuotaExceededError" || /quota/i.test(e.name || ""))) {
        toast("Armazenamento cheio — exporte um backup e apague anexos antigos.");
      }
      rej(e);
    };
  });
}
/* Exclusão reversível: manda para a lixeira nos stores de dados do usuário. */
async function dbDel(store, id) {
  if (SOFT.includes(store) && !SEM_CARIMBO) {
    const atual = snapshot(store, id) || (S.trash[store] || []).find(x => x.id === id);
    if (atual) return dbPut(store, Object.assign({}, atual, { deletedAt: new Date().toISOString() }));
  }
  return dbDelHard(store, id);
}
function dbDelHard(store, id) {
  txnRec(store, id, snapshot(store, id), null);
  if (BACKEND === "ls") { LS[store] = (LS[store] || []).filter(x => x.id !== id); lsSave(); return Promise.resolve(); }
  return new Promise((res, rej) => { const r = tx(store, "readwrite").delete(id); r.onsuccess = () => res(); r.onerror = () => rej(r.error); });
}
function dbClear(store) {
  if (BACKEND === "ls") { LS[store] = []; lsSave(); return Promise.resolve(); }
  return new Promise((res, rej) => { const r = tx(store, "readwrite").clear(); r.onsuccess = () => res(); r.onerror = () => rej(r.error); });
}

/* ------------------------------ 2. Utilidades ------------------------------ */
