/* Agenda+ — Cofre (banco cifrado em repouso) e sincronização por pasta
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
/* ================= 10i. Cofre e sincronização sem servidor ================= */

/* ---------------- COFRE: cifra cada registro antes de gravar ----------------
   Muda a premissa "sem senha": com o cofre ligado, sem a senha não há dados.
   Por isso só liga com backup recente e confirmação explícita.              */
let VAULT_KEY = null;
const vaultLigado = () => !!LS_GET("ap-vault-salt");
async function vaultDerivar(senha) {
  const salt = deb64(LS_GET("ap-vault-salt"));
  return derivaChave(senha, salt);
}
async function vaultAbrir(senha) {
  const k = await vaultDerivar(senha);
  /* valida contra o carimbo gravado na ativação */
  try {
    const carimbo = JSON.parse(LS_GET("ap-vault-check"));
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64(carimbo.iv) }, k, deb64(carimbo.ct));
    if (new TextDecoder().decode(pt) !== "agendaplus") return false;
  } catch (e) { return false; }
  VAULT_KEY = k;
  return true;
}
async function vaultCifrar(obj) {
  if (!VAULT_KEY) return obj;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, VAULT_KEY, new TextEncoder().encode(JSON.stringify(obj)));
  /* id e deletedAt ficam em claro: são necessários para localizar e filtrar */
  return { id: obj.id, __enc: 1, iv: b64(iv), ct: b64(ct), deletedAt: obj.deletedAt || "" };
}
async function vaultDecifrar(r) {
  if (!r || !r.__enc) return r;
  if (!VAULT_KEY) return null;
  try {
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64(r.iv) }, VAULT_KEY, deb64(r.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  } catch (e) { return null; }
}
/* Liga ou desliga o cofre reescrevendo todos os registros. */
async function vaultAplicar(ligar, senha) {
  const antes = TXN_OFF; TXN_OFF = true;
  try {
    const tudo = {};
    for (const st of STORES) tudo[st] = await dbAll(st);      /* já decifrado se estava ligado */
    if (ligar) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      LS_SET("ap-vault-salt", b64(salt));
      VAULT_KEY = await derivaChave(senha, salt);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, VAULT_KEY, new TextEncoder().encode("agendaplus"));
      LS_SET("ap-vault-check", JSON.stringify({ iv: b64(iv), ct: b64(ct) }));
    } else {
      VAULT_KEY = null;
      try { localStorage.removeItem("ap-vault-salt"); localStorage.removeItem("ap-vault-check"); } catch (e) { }
    }
    for (const st of STORES) for (const r of tudo[st]) if (r) await dbPut(st, r);
  } finally { TXN_OFF = antes; }
  await loadAll();
}
function configCofre() {
  if (!temCrypto()) return toast("O cofre precisa de https ou localhost.");
  const on = vaultLigado(), d = diasDesdeBackup();
  showModal('<div class="mh"><h3>🛡️ Cofre — banco cifrado</h3><button class="ic" data-close aria-label="Fechar">✕</button></div>' +
    '<form id="frmcv"><div class="mb">' +
    '<div class="hint">Com o cofre ligado, cada registro é gravado cifrado (AES-256-GCM) neste dispositivo. ' +
    'Diferente do PIN, que só tranca a tela, aqui <b>sem a senha os dados não podem ser lidos por ninguém — inclusive por você</b>.</div>' +
    (on ? '<div class="hint pos">✓ Cofre ativo.</div>' + fld("Senha atual", '<input type="password" name="atual" required>')
      : (d === null || d > 2 ? '<div class="alertbar" style="margin:0">⚠️ Exporte um backup antes de ativar. ' + (d === null ? "Nenhum backup registrado." : "Último há " + d + " dia(s).") + "</div>" : "") +
      fld("Senha do cofre (mínimo 8)", '<input type="password" name="nova" minlength="8">') +
      fld("Repita a senha", '<input type="password" name="nova2" minlength="8">') +
      '<label class="switch"><input type="checkbox" name="ciente" required> Entendi que perder a senha significa perder os dados</label>') +
    '</div><div class="mf"><button type="button" class="btn ghost" data-close>Cancelar</button>' +
    '<button type="submit" class="btn ' + (on ? "danger" : "") + '">' + (on ? "Desligar cofre" : "Ligar cofre") + "</button></div></form>");
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#frmcv").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    if (on) {
      if (!(await vaultAbrir(String(fd.get("atual") || "")))) return toast("Senha incorreta.");
      await vaultAplicar(false); closeModal(); render(); return toast("Cofre desligado — dados gravados em claro.");
    }
    const s1 = String(fd.get("nova") || ""), s2 = String(fd.get("nova2") || "");
    if (s1.length < 8) return toast("Use pelo menos 8 caracteres.");
    if (s1 !== s2) return toast("As senhas não conferem.");
    toast("Cifrando o banco…");
    await vaultAplicar(true, s1);
    closeModal(); render(); toast("Cofre ativo. Guarde a senha em um gerenciador.");
  };
}
/* Tela de abertura do cofre (substitui o PIN quando ele está ligado). */
function telaCofre() {
  const ov = document.createElement("div");
  ov.id = "lockscreen";
  ov.innerHTML = '<div class="lockbox"><div class="locklogo">🛡️</div><h2>Agenda+</h2>' +
    '<div class="hint">Cofre ativo — informe a senha para abrir o banco.</div>' +
    '<form id="frmvk"><input type="password" name="s" placeholder="Senha" autocomplete="current-password" autofocus>' +
    '<button class="btn" type="submit">Abrir</button></form><div class="hint" id="vkerr"></div></div>';
  document.body.appendChild(ov);
  return new Promise(res => {
    ov.querySelector("#frmvk").onsubmit = async (e) => {
      e.preventDefault();
      const ok = await vaultAbrir(String(new FormData(e.target).get("s") || ""));
      if (!ok) { ov.querySelector("#vkerr").textContent = "Senha incorreta."; e.target.reset(); e.target.s.focus(); return; }
      ov.remove(); res(true);
    };
  });
}

/* ---------------- SINCRONIZAÇÃO POR PASTA ----------------
   Sem servidor e sem conta: o app grava um arquivo numa pasta que você escolhe.
   Se essa pasta estiver no OneDrive/Drive/Dropbox, os dispositivos convergem.
   Mescla registro a registro pelo carimbo updatedAt (o mais novo vence).     */
const SYNC_ARQ = "agenda-sync.json";
let SYNC_DIR = null;
const syncDisponivel = () => typeof window !== "undefined" && !!window.showDirectoryPicker;
async function syncGuardarHandle(h) { await dbPut("meta", { id: "syncdir", handle: h, at: new Date().toISOString() }); }
async function syncCarregarHandle() {
  const m = (await dbAll("meta")).find(x => x.id === "syncdir");
  return m ? m.handle : null;
}
async function syncPermissao(h, escrever) {
  if (!h || !h.queryPermission) return false;
  const opt = { mode: escrever ? "readwrite" : "read" };
  if ((await h.queryPermission(opt)) === "granted") return true;
  return (await h.requestPermission(opt)) === "granted";
}
async function syncEscolherPasta() {
  if (!syncDisponivel()) return toast("Seu navegador não expõe pastas locais (use Chrome ou Edge no computador).");
  try {
    const h = await window.showDirectoryPicker({ id: "agendaplus", mode: "readwrite" });
    SYNC_DIR = h;
    await syncGuardarHandle(h);
    await loadAll();
    toast("Pasta escolhida. Sincronizando…");
    await syncAgora(true);
  } catch (e) { /* usuário cancelou */ }
}
async function syncLerArquivo(dir) {
  try {
    const fh = await dir.getFileHandle(SYNC_ARQ, { create: false });
    const txt = await (await fh.getFile()).text();
    return JSON.parse(txt);
  } catch (e) { return null; }
}
async function syncEscreverArquivo(dir, dados) {
  const fh = await dir.getFileHandle(SYNC_ARQ, { create: true });
  const w = await fh.createWritable();
  await w.write(JSON.stringify({ app: "agendaplus", version: DB_VER, at: new Date().toISOString(), data: dados }, null, 1));
  await w.close();
}
/* Mescla por registro: vence quem tem updatedAt maior. */
function syncMesclar(local, remoto) {
  const out = {}, resumo = { entrando: 0, saindo: 0, iguais: 0 };
  STORES.filter(s => s !== "meta" && s !== "undo").forEach(st => {
    const mapa = {};
    (local[st] || []).forEach(r => { if (r && r.id) mapa[r.id] = r; });
    (remoto[st] || []).forEach(r => {
      if (!r || !r.id) return;
      const l = mapa[r.id];
      if (!l) { mapa[r.id] = r; resumo.entrando++; return; }
      const tl = l.updatedAt || l.createdAt || "", tr = r.updatedAt || r.createdAt || "";
      if (tr > tl) { mapa[r.id] = r; resumo.entrando++; }
      else if (tl > tr) resumo.saindo++;
      else resumo.iguais++;
    });
    out[st] = Object.values(mapa);
  });
  return { dados: out, resumo: resumo };
}
async function syncAgora(silencioso) {
  if (!SYNC_DIR) SYNC_DIR = await syncCarregarHandle();
  if (!SYNC_DIR) { if (!silencioso) toast("Nenhuma pasta de sincronização escolhida."); return null; }
  if (!(await syncPermissao(SYNC_DIR, true))) { if (!silencioso) toast("Permissão da pasta negada."); return null; }
  const remoto = await syncLerArquivo(SYNC_DIR);
  const local = {};
  for (const st of STORES) if (st !== "meta" && st !== "undo") local[st] = await dbAll(st);
  let resumo = { entrando: 0, saindo: 0, iguais: 0 };
  if (remoto && remoto.data) {
    const m = syncMesclar(local, remoto.data);
    resumo = m.resumo;
    if (resumo.entrando) {
      const antes = TXN_OFF; TXN_OFF = true;
      try { for (const st of Object.keys(m.dados)) for (const r of m.dados[st]) await dbPut(st, r); }
      finally { TXN_OFF = antes; }
      await loadAll();
    }
    await syncEscreverArquivo(SYNC_DIR, m.dados);
  } else {
    await syncEscreverArquivo(SYNC_DIR, local);
  }
  LS_SET("ap-lastsync", new Date().toISOString());
  if (!silencioso) toast("Sincronizado: " + resumo.entrando + " entrando, " + resumo.saindo + " enviando.");
  render();
  return resumo;
}
function configSync() {
  const ult = LS_GET("ap-lastsync");
  showModal('<div class="mh"><h3>🔄 Sincronizar por pasta</h3><button class="ic" data-close aria-label="Fechar">✕</button></div><div class="mb">' +
    '<div class="hint">O app grava <b>' + SYNC_ARQ + '</b> numa pasta que você escolhe. Se essa pasta for sincronizada por OneDrive, Google Drive ou Dropbox, ' +
    'os seus dispositivos convergem sem servidor e sem conta. A mesclagem é por registro: vence a alteração mais recente.</div>' +
    (syncDisponivel() ? "" : '<div class="alertbar" style="margin:0">Este navegador não permite escolher pastas. Funciona no Chrome ou Edge do computador; no celular, use export/import de backup.</div>') +
    '<div class="stats" style="margin:0">' + stat("Pasta", SYNC_DIR ? "escolhida" : "não escolhida", SYNC_DIR ? "pos" : "", "📁") +
    stat("Última sincronização", ult ? fmtBR(ult.slice(0, 10)) + " " + ult.slice(11, 16) : "nunca", "", "⏱") + "</div>" +
    '<button class="btn ghost" id="syncpick">📁 Escolher pasta</button>' +
    '<button class="btn ghost" id="syncnow">🔄 Sincronizar agora</button>' +
    '<div class="hint">Dica: exclusões viajam junto porque o app guarda o item na lixeira com data — por isso apagar num aparelho apaga no outro.</div>' +
    '</div><div class="mf"><span></span><button class="btn" data-close>Fechar</button></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#syncpick").onclick = syncEscolherPasta;
  MD().querySelector("#syncnow").onclick = () => syncAgora(false);
}
