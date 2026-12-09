/* Agenda+ — Backup, criptografia do arquivo e PIN de tela
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
/* ================= 10h. Proteção dos dados: backup, criptografia e PIN ================= */
const LS_GET = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const LS_SET = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
const temCrypto = () => !!(window.crypto && window.crypto.subtle);
const diasDesdeBackup = () => { const d = LS_GET("ap-lastbackup"); return d ? Math.floor((pd(TODAY()) - pd(d)) / 86400000) : null; };
const avisoBackupDias = () => +(LS_GET("ap-backup-dias") || 7);

/* Pede ao navegador para não apagar os dados quando faltar espaço.
   No Android o Chrome concede sozinho para apps instalados/usados com frequência. */
let PERSISTE = null;
async function pedePersistencia() {
  try {
    if (!navigator.storage || !navigator.storage.persist) return;
    PERSISTE = await navigator.storage.persisted();
    if (!PERSISTE) PERSISTE = await navigator.storage.persist();
  } catch (e) { }
}
function statusDadosHTML() {
  const d = diasDesdeBackup();
  const item = (ok, txt) => '<div class="stline"><span class="' + (ok ? "pos" : "neg") + '">' + (ok ? "✓" : "!") + "</span> " + txt + "</div>";
  return '<div class="ststatus">' +
    (PERSISTE === null ? item(false, "Não consegui confirmar se o armazenamento é permanente neste navegador.")
      : item(PERSISTE, PERSISTE ? "Armazenamento permanente: o Android não apaga os dados para liberar espaço."
        : "Armazenamento comum: se o celular ficar sem espaço, o navegador pode apagar os dados. Instale o app e use-o com frequência; o pedido é refeito a cada abertura.")) +
    item(d !== null && d < avisoBackupDias(), d === null ? "Nenhum backup feito ainda." : "Último backup há " + d + " dia(s).") +
    (typeof window.showDirectoryPicker === "function" ? "" : item(false, "A sincronização por pasta só funciona no Chrome do computador. No celular, use o backup pelo Compartilhar (Google Drive).")) +
    "</div>";
}
function backupBar() {
  const d = diasDesdeBackup(), lim = avisoBackupDias();
  const total = S.data.finance.length + S.data.events.length + S.data.tasks.length;
  if (!total) return "";
  if (d === null) return '<div class="alertbar" style="background:var(--brand-soft);border-color:var(--brand);color:var(--brand)">💾 Você ainda não fez nenhum backup. Os dados existem só neste dispositivo.<button class="btn sm ghost" id="bkpnow">Exportar agora</button></div>';
  if (d >= lim) return '<div class="alertbar">💾 Último backup há <b>' + d + " dia(s)</b>. " + total + ' registros em risco.<button class="btn sm ghost" id="bkpnow">Exportar agora</button></div>';
  return "";
}

/* ---- criptografia do backup (PBKDF2 + AES-GCM) ---- */
const b64 = buf => btoa(String.fromCharCode.apply(null, new Uint8Array(buf)));
const deb64 = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));
async function derivaChave(senha, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(senha), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt, iterations: 250000, hash: "SHA-256" }, base,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function cifra(texto, senha) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await derivaChave(senha, salt);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, new TextEncoder().encode(texto));
  return { app: "agendaplus", enc: "AES-GCM-PBKDF2", v: 1, salt: b64(salt), iv: b64(iv), data: b64(ct) };
}
async function decifra(obj, senha) {
  const key = await derivaChave(senha, deb64(obj.salt));
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64(obj.iv) }, key, deb64(obj.data));
  return new TextDecoder().decode(pt);
}
const sha256 = async (txt) => b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt)));

/* ---- validação do backup na importação ---- */
function validaBackup(j) {
  const d = (j && j.data) ? j.data : j;
  if (!d || typeof d !== "object") return { ok: false, erro: "Arquivo não é um backup do Agenda+." };
  const resumo = {}, problemas = [];
  let total = 0;
  STORES.forEach(st => {
    const arr = d[st];
    if (arr === undefined) { resumo[st] = 0; return; }
    if (!Array.isArray(arr)) { problemas.push('"' + st + '" não é uma lista — ignorado.'); resumo[st] = 0; return; }
    const validos = arr.filter(r => r && typeof r === "object" && typeof r.id === "string" && r.id);
    if (validos.length !== arr.length) problemas.push((arr.length - validos.length) + " registro(s) sem id em " + st + " — ignorados.");
    resumo[st] = validos.length; total += validos.length;
  });
  const desconhecidas = Object.keys(d).filter(k => !STORES.includes(k));
  if (desconhecidas.length) problemas.push("Chaves ignoradas: " + desconhecidas.join(", ") + ".");
  if (!total) return { ok: false, erro: "O arquivo não tem nenhum registro válido." };
  return { ok: true, resumo: resumo, problemas: problemas, total: total, dados: d };
}

/* ---- exportar com ou sem senha ---- */
function exportarBackup() {
  const podeCifrar = temCrypto();
  showModal('<div class="mh"><h3>💾 Exportar backup</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    '<div class="hint">Gera um arquivo .json com tudo: lançamentos, contas, categorias, orçamento, agenda, tarefas, viagens, regras e comprovantes.</div>' +
    '<label class="switch"><input type="checkbox" id="cifrar"' + (podeCifrar ? "" : " disabled") + "> Proteger com senha (AES-256)</label>" +
    (podeCifrar ? '<div id="senhabox" style="display:none">' + fld("Senha", '<input type="password" id="bksenha" placeholder="mínimo 8 caracteres">') +
      '<div class="hint">Sem a senha o arquivo não pode ser recuperado — nem por mim, nem por você. Guarde-a em um gerenciador de senhas.</div></div>'
      : '<div class="hint">A criptografia precisa de contexto seguro (https ou localhost). Abrindo o arquivo direto do disco, só o backup simples está disponível.</div>') +
    (navigator.canShare ? '<label class="switch"><input type="checkbox" id="bkshare" checked> Enviar pelo Compartilhar do Android (Google Drive, WhatsApp, e-mail…) em vez de só baixar</label>' : "") +
    '</div><div class="mf"><button class="btn ghost" data-close>Cancelar</button><button class="btn" id="okbk">Exportar</button></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  const cb = MD().querySelector("#cifrar");
  if (cb) cb.onchange = () => { const sb = MD().querySelector("#senhabox"); if (sb) sb.style.display = cb.checked ? "" : "none"; };
  MD().querySelector("#okbk").onclick = async () => {
    const payload = { app: "agendaplus", version: DB_VER, exportedAt: new Date().toISOString(), data: S.data };
    let conteudo, nome = "agenda-backup-" + TODAY() + ".json";
    if (cb && cb.checked) {
      const senha = MD().querySelector("#bksenha").value;
      if (!senha || senha.length < 8) return toast("Escolha uma senha de pelo menos 8 caracteres.");
      conteudo = JSON.stringify(await cifra(JSON.stringify(payload), senha), null, 2);
      nome = "agenda-backup-" + TODAY() + ".cifrado.json";
    } else conteudo = JSON.stringify(payload, null, 2);
    const arq = typeof File === "function" ? new File([conteudo], nome, { type: "application/json" }) : null;
    if (MD().querySelector("#bkshare") && MD().querySelector("#bkshare").checked && arq && navigator.canShare && navigator.canShare({ files: [arq] })) {
      try { await navigator.share({ files: [arq], title: "Backup do Agenda+", text: "Backup do Agenda+ de " + fmtBR(TODAY()) }); }
      catch (e) { if (e && e.name === "AbortError") return toast("Compartilhamento cancelado; o backup não foi salvo."); download(nome, conteudo); }
    } else download(nome, conteudo);
    LS_SET("ap-lastbackup", TODAY());
    closeModal(); render(); toast("Backup exportado.");
  };
}

/* ---- importar com validação e senha ---- */
function importarBackup() {
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = ".json,application/json";
  inp.onchange = async () => {
    const file = inp.files[0]; if (!file) return;
    let txt;
    try { txt = await file.text(); } catch (e) { return toast("Não consegui ler o arquivo."); }
    let j;
    try { j = JSON.parse(txt); } catch (e) { return toast("Arquivo não é um JSON válido."); }
    if (j && j.enc) {
      if (!temCrypto()) return toast("Backup cifrado exige https ou localhost para ser aberto.");
      return pedeSenha(j, file.name);
    }
    confirmaImport(validaBackup(j), file.name);
  };
  inp.click();
}
function pedeSenha(j, nome) {
  showModal('<div class="mh"><h3>🔐 Backup protegido</h3><button class="ic" data-close>✕</button></div>' +
    '<form id="frmsen"><div class="mb">' + fld("Senha do arquivo " + esc(nome), '<input type="password" name="s" required autofocus>') +
    '<div class="hint">Três tentativas erradas não bloqueiam nada — só não abre.</div></div>' +
    '<div class="mf"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="submit" class="btn">Abrir</button></div></form>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#frmsen").onsubmit = async (e) => {
    e.preventDefault();
    try {
      const txt = await decifra(j, String(new FormData(e.target).get("s")));
      confirmaImport(validaBackup(JSON.parse(txt)), nome);
    } catch (err) { toast("Senha incorreta ou arquivo corrompido."); }
  };
}
function confirmaImport(v, nome) {
  if (!v.ok) return toast(v.erro);
  const linhas = STORES.filter(st => v.resumo[st]).map(st => '<div style="display:flex;justify-content:space-between;font-size:12.5px"><span>' + st + "</span><b>" + v.resumo[st] + "</b></div>").join("");
  showModal('<div class="mh"><h3>⤒ Restaurar — ' + esc(nome) + '</h3><button class="ic" data-close>✕</button></div><div class="mb">' +
    '<div class="stats" style="margin:0">' + stat("Registros válidos", v.total, "bra", "#") + stat("Avisos", v.problemas.length, v.problemas.length ? "wrn" : "", "!") + "</div>" +
    '<div class="glabel"><span>Conteúdo</span></div>' + linhas +
    (v.problemas.length ? '<div class="glabel"><span>Avisos</span></div><div class="hint">' + v.problemas.map(esc).join("<br>") + "</div>" : "") +
    '<div class="hint">A restauração faz <b>merge por id</b>: registros com o mesmo id são substituídos, os demais são somados. Nada é apagado.</div>' +
    '</div><div class="mf"><button class="btn ghost" data-close>Cancelar</button><button class="btn" id="okrest">Restaurar</button></div>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#okrest").onclick = async () => {
    let n = 0;
    await act("restaurar backup", async () => {
      for (const st of STORES) for (const r of (v.dados[st] || [])) {
        if (!r || typeof r !== "object" || !r.id) continue;
        await dbPut(st, r); n++;
      }
    });
    await loadAll(); closeModal(); render(); toast(n + " registros restaurados. Ctrl+Z desfaz.");
  };
}

/* ---- PIN de tela ----
   v2: sal aleatório + PBKDF2 (200 mil voltas), espera crescente depois de 5 erros,
   código de recuperação (guardado só como hash) e trava automática quando o app
   fica em segundo plano. Continua sendo uma TRANCA DE TELA: não cifra o banco. */
const PIN_ITER = 200000;
async function pbkdf2B64(texto, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(texto), "PBKDF2", false, ["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: salt, iterations: PIN_ITER, hash: "SHA-256" }, base, 256));
}
async function hashNovo(texto) { const salt = crypto.getRandomValues(new Uint8Array(16)); return { salt: b64(salt), hash: await pbkdf2B64(texto, salt) }; }
const pinCfg = () => { try { return JSON.parse(LS_GET("ap-pin2") || "null"); } catch (e) { return null; } };
const pinDefinido = () => !!(pinCfg() || LS_GET("ap-pin"));
async function pinConfere(v) {
  const c = pinCfg();
  if (c) return (await pbkdf2B64(v, deb64(c.salt))) === c.hash;
  const velho = LS_GET("ap-pin");
  if (velho && (await sha256(v + "|agendaplus")) === velho) {   /* migra o PIN antigo para o formato novo */
    LS_SET("ap-pin2", JSON.stringify(Object.assign({ v: 2 }, await hashNovo(v))));
    try { localStorage.removeItem("ap-pin"); } catch (e) { }
    return true;
  }
  return false;
}
const pinFalhas = () => { try { return JSON.parse(LS_GET("ap-pin-falhas") || '{"n":0,"ate":0}'); } catch (e) { return { n: 0, ate: 0 }; } };
function registraFalha() {
  const f = pinFalhas(); f.n++;
  if (f.n >= 5) f.ate = Date.now() + Math.min(15 * 60, 30 * Math.pow(2, f.n - 5)) * 1000;
  LS_SET("ap-pin-falhas", JSON.stringify(f)); return f;
}
const gerarCodigoRec = () => {
  const alfa = "ABCDEFGHJKMNPQRSTVWXYZ23456789", r = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(r, x => alfa[x % alfa.length]).join("").replace(/(.{4})(?=.)/g, "$1-");
};
const normCodigo = t => String(t || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
/* minutos em segundo plano antes de trancar: 0 = ao sair, -1 = nunca */
const pinTravaMin = () => { const v = LS_GET("ap-pin-trava"); return v === null ? 1 : +v; };
let TRANCADO = false, SAIU_EM = 0;
function telaBloqueio() {
  if (TRANCADO || document.getElementById("lockscreen")) return;
  TRANCADO = true;
  const ov = document.createElement("div");
  ov.id = "lockscreen";
  ov.innerHTML = '<div class="lockbox"><div class="locklogo">A</div><h2>Agenda+</h2>' +
    '<form id="frmpin"><input type="password" inputmode="numeric" name="pin" placeholder="PIN" autocomplete="off" autofocus>' +
    '<button class="btn" type="submit">Entrar</button></form><div class="hint" id="pinerr" aria-live="polite"></div>' +
    '<button type="button" class="btn sm ghost" id="pinesq">Esqueci o PIN</button></div>';
  document.body.appendChild(ov);
  const err = ov.querySelector("#pinerr"), frm = ov.querySelector("#frmpin");
  const espera = () => { const f = pinFalhas(), s = Math.ceil((f.ate - Date.now()) / 1000); return s > 0 ? s : 0; };
  const mostraEspera = () => { const s = espera(); if (s) err.textContent = "Muitas tentativas. Tente de novo em " + (s >= 60 ? Math.ceil(s / 60) + " min" : s + " s") + "."; return s; };
  mostraEspera();
  frm.onsubmit = async (e) => {
    e.preventDefault();
    if (mostraEspera()) return;
    const v = String(new FormData(frm).get("pin") || "");
    if (await pinConfere(v)) {
      LS_SET("ap-pin-falhas", '{"n":0,"ate":0}');
      ov.remove(); TRANCADO = false; scheduleReminders();
    } else {
      const f = registraFalha();
      if (!mostraEspera()) err.textContent = "PIN incorreto." + (f.n >= 3 && f.n < 5 ? " Depois de 5 erros o app espera um pouco." : "");
      frm.reset(); frm.pin.focus();
    }
  };
  ov.querySelector("#pinesq").onclick = () => {
    const c = pinCfg();
    if (!c || !c.rec) { err.innerHTML = "Este PIN não tem código de recuperação. Sem ele, o único jeito é apagar os dados do app nas configurações do Android (e restaurar um backup)."; return; }
    frm.innerHTML = '<input name="rec" placeholder="Código de recuperação" autocomplete="off" style="width:230px;letter-spacing:1px;text-transform:uppercase"><button class="btn" type="submit">Usar</button>';
    err.textContent = "Digite o código que você guardou ao criar o PIN.";
    frm.onsubmit = async (e) => {
      e.preventDefault();
      if (mostraEspera()) return;
      const t = normCodigo(new FormData(frm).get("rec"));
      if (t && (await pbkdf2B64(t, deb64(c.rec.salt))) === c.rec.hash) {
        try { localStorage.removeItem("ap-pin2"); localStorage.removeItem("ap-pin"); } catch (x) { }
        LS_SET("ap-pin-falhas", '{"n":0,"ate":0}');
        ov.remove(); TRANCADO = false; scheduleReminders();
        toast("PIN removido. Crie um novo em Configurações → PIN de acesso.");
      } else { registraFalha(); if (!mostraEspera()) err.textContent = "Código incorreto."; }
    };
  };
}
/* trava ao voltar depois de X minutos em segundo plano */
document.addEventListener("visibilitychange", () => {
  if (!pinDefinido() || (typeof vaultLigado === "function" && vaultLigado())) return;
  if (document.visibilityState === "hidden") { SAIU_EM = Date.now(); if (pinTravaMin() === 0) telaBloqueio(); return; }
  const m = pinTravaMin();
  if (m > 0 && SAIU_EM && Date.now() - SAIU_EM >= m * 60000) telaBloqueio();
});
function mostraCodigoRec(cod) {
  showModal('<div class="mh"><h3>🔑 Código de recuperação</h3></div><div class="mb">' +
    '<div class="hint">Se você esquecer o PIN, este código destrava o app. Ele aparece <b>só agora</b>: guarde no Gerenciador de Senhas do Google, numa nota segura ou anotado em papel.</div>' +
    '<div class="reccode" id="reccode">' + esc(cod) + "</div>" +
    '</div><div class="mf"><button class="btn ghost" id="reccopy">Copiar</button><button class="btn" data-close>Já guardei</button></div>');
  MD().querySelector("[data-close]").onclick = closeModal;
  MD().querySelector("#reccopy").onclick = async () => { try { await navigator.clipboard.writeText(cod); toast("Código copiado."); } catch (e) { toast("Não consegui copiar; anote o código."); } };
}
function configPin() {
  const tem = pinDefinido(), trava = pinTravaMin();
  if (!temCrypto()) return toast("O PIN precisa de https ou localhost.");
  showModal('<div class="mh"><h3>🔒 PIN de acesso</h3><button class="ic" data-close>✕</button></div>' +
    '<form id="frmcp"><div class="mb">' +
    '<div class="hint">O PIN <b>tranca a tela</b> ao abrir o app e quando ele volta do segundo plano. Ele não criptografa o banco: para isso existe o Cofre cifrado. Depois de 5 erros o app passa a esperar antes de aceitar novas tentativas.</div>' +
    (tem ? fld("PIN atual", '<input type="password" name="atual" inputmode="numeric" required>') : "") +
    fld(tem ? "Novo PIN (vazio para manter; ou marque remover)" : "Novo PIN (4 a 8 dígitos)", '<input type="password" name="novo" inputmode="numeric" maxlength="8">') +
    fld("Trancar quando o app ficar em segundo plano por", '<select name="trava">' + [[0, "Qualquer tempo (tranca ao sair)"], [1, "1 minuto"], [5, "5 minutos"], [15, "15 minutos"], [-1, "Nunca (só ao abrir)"]]
      .map(x => '<option value="' + x[0] + '"' + (x[0] === trava ? " selected" : "") + ">" + x[1] + "</option>").join("") + "</select>") +
    (tem ? '<label class="switch"><input type="checkbox" name="remover"> Remover o PIN</label>' : "") +
    '</div><div class="mf"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="submit" class="btn">Salvar</button></div></form>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#frmcp").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), novo = String(fd.get("novo") || "");
    if (tem) {
      const f = pinFalhas();
      if (f.ate > Date.now()) return toast("Muitas tentativas. Espere um pouco.");
      if (!(await pinConfere(String(fd.get("atual") || "")))) { registraFalha(); return toast("PIN atual incorreto."); }
      LS_SET("ap-pin-falhas", '{"n":0,"ate":0}');
    }
    LS_SET("ap-pin-trava", String(fd.get("trava")));
    if (tem && fd.get("remover")) { try { localStorage.removeItem("ap-pin2"); localStorage.removeItem("ap-pin"); } catch (x) { } closeModal(); return toast("PIN removido."); }
    if (!novo) { closeModal(); return toast(tem ? "Ajuste salvo." : "Informe um PIN."); }
    if (!/^\d{4,8}$/.test(novo)) return toast("Use de 4 a 8 dígitos.");
    const cod = gerarCodigoRec();
    LS_SET("ap-pin2", JSON.stringify(Object.assign({ v: 2 }, await hashNovo(novo), { rec: await hashNovo(normCodigo(cod)) })));
    try { localStorage.removeItem("ap-pin"); } catch (x) { }
    closeModal(); toast("PIN definido."); mostraCodigoRec(cod);
  };
}

/* ------------------------------ 11. Relatórios ------------------------------ */
