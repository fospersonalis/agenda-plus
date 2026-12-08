/* Agenda+ — Backup, criptografia do arquivo e PIN de tela
   Parte do build: src/*.js é concatenado em index.html por build.mjs. */
/* ================= 10h. Proteção dos dados: backup, criptografia e PIN ================= */
const LS_GET = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const LS_SET = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
const temCrypto = () => !!(window.crypto && window.crypto.subtle);
const diasDesdeBackup = () => { const d = LS_GET("ap-lastbackup"); return d ? Math.floor((pd(TODAY()) - pd(d)) / 86400000) : null; };
const avisoBackupDias = () => +(LS_GET("ap-backup-dias") || 7);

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
    download(nome, conteudo);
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

/* ---- PIN de tela ---- */
function telaBloqueio() {
  const ov = document.createElement("div");
  ov.id = "lockscreen";
  ov.innerHTML = '<div class="lockbox"><div class="locklogo">A</div><h2>Agenda+</h2>' +
    '<form id="frmpin"><input type="password" inputmode="numeric" name="pin" placeholder="PIN" autocomplete="off" autofocus>' +
    '<button class="btn" type="submit">Entrar</button></form><div class="hint" id="pinerr"></div></div>';
  document.body.appendChild(ov);
  ov.querySelector("#frmpin").onsubmit = async (e) => {
    e.preventDefault();
    const v = String(new FormData(e.target).get("pin") || "");
    if ((await sha256(v + "|agendaplus")) === LS_GET("ap-pin")) { ov.remove(); scheduleReminders(); }
    else { ov.querySelector("#pinerr").textContent = "PIN incorreto."; e.target.reset(); e.target.pin.focus(); }
  };
}
function configPin() {
  const tem = !!LS_GET("ap-pin");
  if (!temCrypto()) return toast("O PIN precisa de https ou localhost.");
  showModal('<div class="mh"><h3>🔒 PIN de acesso</h3><button class="ic" data-close>✕</button></div>' +
    '<form id="frmcp"><div class="mb">' +
    '<div class="hint">O PIN <b>tranca a tela</b> ao abrir o app. Ele não criptografa o banco: quem tiver acesso ao navegador do dispositivo ainda alcança os dados. Para proteger o arquivo que sai daqui, use a exportação com senha.</div>' +
    (tem ? fld("PIN atual", '<input type="password" name="atual" inputmode="numeric" required>') : "") +
    fld(tem ? "Novo PIN (vazio para remover)" : "Novo PIN (4 a 8 dígitos)", '<input type="password" name="novo" inputmode="numeric" maxlength="8">') +
    '</div><div class="mf"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="submit" class="btn">Salvar</button></div></form>');
  MD().querySelectorAll("[data-close]").forEach(b => b.onclick = closeModal);
  MD().querySelector("#frmcp").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), novo = String(fd.get("novo") || "");
    if (tem && (await sha256(String(fd.get("atual") || "") + "|agendaplus")) !== LS_GET("ap-pin")) return toast("PIN atual incorreto.");
    if (!novo) { try { localStorage.removeItem("ap-pin"); } catch (x) { } closeModal(); return toast("PIN removido."); }
    if (novo.length < 4) return toast("Use pelo menos 4 dígitos.");
    LS_SET("ap-pin", await sha256(novo + "|agendaplus"));
    closeModal(); toast("PIN definido.");
  };
}

/* ------------------------------ 11. Relatórios ------------------------------ */
