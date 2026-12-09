/* Agenda+ — Ícones próprios (SVG de traço único) no lugar dos emojis
   Parte do build: src/*.js é concatenado em index.html por build.mjs.

   Como funciona: o código continua escrevendo emojis (ex.: "💳 Fatura"), e um
   observador troca cada emoji conhecido por um <svg> do conjunto abaixo assim
   que ele aparece na tela. Vantagens: um ponto único de troca, nada a reescrever
   nos módulos, e o ícone herda a cor do texto (currentColor), então segue o tema.
   Onde HTML não é permitido (<option>, <textarea>, title, placeholder) o emoji
   é só removido. */
/* ================= 2b. Ícones ================= */

const ICON_PATHS = {
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/>',
  bank: '<path d="M3 9.5 12 4l9 5.5M4.5 9.5h15M6 10v7.5M10 10v7.5M14 10v7.5M18 10v7.5M3.5 20.5h17"/>',
  landmark: '<path d="M3 9h18L12 3.5zM5.5 9v8.5M9.5 9v8.5M14.5 9v8.5M18.5 9v8.5M4 17.5h16M3 20.5h18"/>',
  plane: '<path d="M2.5 13.6 20.3 8a1.7 1.7 0 0 0-1-3.2l-5.1 1.4-6-3.5-1.9.6 3.7 4.4-4.5 1.3-2.3-1.7-1.4.5 1.4 3.5z"/><path d="M3 20.5h18"/>',
  check: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12.4 2.8 2.8L16.2 9.6"/>',
  wallet: '<path d="M18.5 7V5.6A1.6 1.6 0 0 0 16.9 4H5.2a2.2 2.2 0 0 0 0 4.4h13.8a1.5 1.5 0 0 1 1.5 1.5v8.6a1.5 1.5 0 0 1-1.5 1.5H5a2 2 0 0 1-2-2V6.2"/><circle cx="16.3" cy="14.2" r="1.1" fill="currentColor" stroke="none"/>',
  alert: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4"/><circle cx="12" cy="16.9" r=".9" fill="currentColor" stroke="none"/>',
  sliders: '<path d="M4 6.5h9M17 6.5h3M4 12h3M11 12h9M4 17.5h11M19 17.5h1"/><circle cx="15" cy="6.5" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17.5" r="2"/>',
  piggy: '<path d="M4.5 11.5a7 5.6 0 0 1 13.2-3h1.8v3.1l1.5.6v3.2h-2.1l-1.3 2.7h-2.4l-.5-1.4H9.8l-.5 1.4H6.9l-.6-2.3a5.2 5.2 0 0 1-1.8-4.3z"/><path d="M10.5 6.6h3.5"/><circle cx="15.6" cy="10.6" r=".8" fill="currentColor" stroke="none"/>',
  exchange: '<path d="M4 8h14.5M15 4.5 18.5 8 15 11.5M20 16H5.5M9 12.5 5.5 16 9 19.5"/>',
  calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><circle cx="8" cy="14" r=".9" fill="currentColor" stroke="none"/><circle cx="12" cy="14" r=".9" fill="currentColor" stroke="none"/><circle cx="16" cy="14" r=".9" fill="currentColor" stroke="none"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2.5"/>',
  unlock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 7.6-1.7M12 14.5v2.5"/>',
  trend: '<path d="m3 17 6-6 4 4 8-8M15 7h6v6"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 3.5 20 20.5"/>',
  repeat: '<path d="m17 2.5 3 3-3 3M4 11.5v-2a4 4 0 0 1 4-4h12M7 21.5l-3-3 3-3M20 12.5v2a4 4 0 0 1-4 4H4"/>',
  clip: '<path d="m20 11.5-8.2 8.2a5 5 0 0 1-7.1-7.1L13 4.3a3.3 3.3 0 0 1 4.7 4.7l-8.3 8.3a1.7 1.7 0 0 1-2.4-2.4l7.5-7.5"/>',
  tag: '<path d="M3 12.2V4.5A1.5 1.5 0 0 1 4.5 3h7.7l8.8 8.8a1.5 1.5 0 0 1 0 2.1l-7.1 7.1a1.5 1.5 0 0 1-2.1 0z"/><circle cx="7.8" cy="7.8" r="1.3"/>',
  shield: '<path d="M12 2.8 4.5 5.6v5.9c0 4.8 3.2 8.3 7.5 9.7 4.3-1.4 7.5-4.9 7.5-9.7V5.6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  save: '<path d="M5.5 3.5h10.3l4.7 4.7v10.3a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z"/><path d="M8 3.5v4.5h7V3.5M7.5 20.5v-6h9v6"/>',
  trash: '<path d="M4 6.5h16M9.5 6.5V4h5v2.5M6 6.5l1 14h10l1-14M10 10.5v6M14 10.5v6"/>',
  cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.7"/><path d="M6 12h.01M18 12h.01"/>',
  backpack: '<path d="M6 10a6 6 0 0 1 12 0v9.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5z"/><path d="M9.5 4.5V3.2h5v1.3M9 21v-5h6v5M6 13h12"/>',
  dot: '<circle cx="12" cy="12" r="6.5" fill="currentColor" stroke="none"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  file: '<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5M8.5 13h7M8.5 16.5h5"/>',
  receipt: '<path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z"/><path d="M9 8h6M9 11.5h6M9 15h3.5"/>',
  chart: '<path d="M4 3.5V20h16.5M8.5 16v-4M12.5 16V8M16.5 16v-6"/>',
  clipboard: '<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 3h6v3H9zM9 11h6M9 15h4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
  sparkle: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  bell: '<path d="M6 16.5v-5.5a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 21.2h4"/>',
  folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/>',
  blocks: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3 12h18M9.5 5v7M14.5 12v7"/>',
  pin: '<path d="M12 21.5s-6.5-6-6.5-11.5a6.5 6.5 0 0 1 13 0c0 5.5-6.5 11.5-6.5 11.5z"/><circle cx="12" cy="10" r="2.3"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M21.5 20a6.5 6.5 0 0 0-3.5-5.8"/>',
  cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.7-8.9A6 6 0 0 1 17.8 9a4.8 4.8 0 0 1-.3 9.5z"/>',
  phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  lifebuoy: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="m5.6 5.6 3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6"/>',
  printer: '<path d="M7 8V3h10v5M7 17H4.5A1.5 1.5 0 0 1 3 15.5v-6A1.5 1.5 0 0 1 4.5 8h15A1.5 1.5 0 0 1 21 9.5v6a1.5 1.5 0 0 1-1.5 1.5H17"/><path d="M7 14h10v7H7z"/>',
  clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M10 2.5h4"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  key: '<circle cx="8" cy="15" r="4.5"/><path d="m11.2 11.8 8.3-8.3M16.5 6.5l2.5 2.5M14 9l2 2"/>',
  cart: '<path d="M3 4h2.5l2.2 11h10.8l2-8H6.4"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/>'
};

/* emoji → ícone. Setas e sinais tipográficos (✕ ✓ → ↑ ↓ ⇄ ↻ ↳ ★) ficam como
   texto: já são monocromáticos e combinam com a fonte. */
const EMOJI_ICON = {
  "💳": "card", "💜": "card", "💛": "card", "⬛": "card",
  "🏦": "bank", "🏛": "landmark", "✈": "plane",
  "✅": "check", "☑": "check",
  "💰": "wallet", "👛": "wallet",
  "⚠": "alert", "⚙": "sliders", "🐷": "piggy", "💱": "exchange",
  "📅": "calendar", "🗓": "calendar",
  "🔒": "lock", "🔐": "lock", "🔓": "unlock",
  "📈": "trend", "👁": "eye", "🙈": "eyeoff",
  "🔁": "repeat", "🔄": "repeat", "📎": "clip", "🏷": "tag", "🛡": "shield",
  "💾": "save", "🗑": "trash", "💵": "cash", "💸": "cash", "🎒": "backpack",
  "🟠": "dot", "🔷": "dot", "🟣": "dot",
  "🌐": "globe", "📜": "file", "📄": "file", "🧾": "receipt",
  "📊": "chart", "📋": "clipboard", "🎯": "target", "🔮": "sparkle", "✨": "sparkle",
  "🔍": "search", "🔎": "search", "🔔": "bell", "📁": "folder", "📂": "folder",
  "🧱": "blocks", "📌": "pin", "📍": "pin", "🪙": "coin", "🔜": "arrow",
  "🤝": "users", "☁": "cloud", "📲": "phone", "🛟": "lifebuoy", "🖨": "printer",
  "⏱": "clock", "✎": "pencil", "🛒": "cart", "🔑": "key"
};
const EMOJI_RE = new RegExp("(" + Object.keys(EMOJI_ICON).sort((a, b) => b.length - a.length).join("|") + ")\\uFE0F?", "gu");
const SVGNS = "http://www.w3.org/2000/svg";

/* Para quem quiser usar direto em HTML: _I("card") */
const _I = (nome, cls) => '<svg class="ico' + (cls ? " " + cls : "") + '" aria-hidden="true" focusable="false"><use href="#i-' + nome + '"/></svg>';

function iconSprite() {
  if (document.getElementById("iconsprite")) return;
  const box = document.createElement("div");
  box.id = "iconsprite";
  box.style.display = "none";
  box.innerHTML = '<svg xmlns="' + SVGNS + '"><defs>' +
    Object.entries(ICON_PATHS).map(([k, v]) => '<symbol id="i-' + k + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + v + "</symbol>").join("") +
    "</defs></svg>";
  document.body.prepend(box);
}

const temEmoji = (t) => { EMOJI_RE.lastIndex = 0; return EMOJI_RE.test(t); };
const tiraEmoji = (t) => t.replace(EMOJI_RE, "").replace(/^\s+/, "");
const SEM_HTML = "option,select,textarea,title,script,style,[contenteditable]";

function iconNode(nome) {
  const s = document.createElementNS(SVGNS, "svg");
  s.setAttribute("class", "ico");
  s.setAttribute("aria-hidden", "true");
  s.setAttribute("focusable", "false");
  const u = document.createElementNS(SVGNS, "use");
  u.setAttribute("href", "#i-" + nome);
  s.appendChild(u);
  return s;
}

function iconizaTexto(n) {
  const v = n.nodeValue, p = n.parentNode;
  if (!p || !v || !temEmoji(v)) return;
  if (p.nodeType !== 1 || p.closest(SEM_HTML) || p.namespaceURI === SVGNS) { n.nodeValue = tiraEmoji(v); return; }
  const frag = document.createDocumentFragment();
  let ult = 0;
  EMOJI_RE.lastIndex = 0;
  for (const m of v.matchAll(EMOJI_RE)) {
    if (m.index > ult) frag.appendChild(document.createTextNode(v.slice(ult, m.index)));
    frag.appendChild(iconNode(EMOJI_ICON[m[1]]));
    ult = m.index + m[0].length;
  }
  if (ult < v.length) frag.appendChild(document.createTextNode(v.slice(ult)));
  p.replaceChild(frag, n);
}

function iconiza(raiz) {
  if (!raiz) return;
  if (raiz.nodeType === 3) return iconizaTexto(raiz);
  if (raiz.nodeType !== 1 && raiz.nodeType !== 11) return;
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  const lista = [];
  while (w.nextNode()) if (temEmoji(w.currentNode.nodeValue)) lista.push(w.currentNode);
  lista.forEach(iconizaTexto);
  const els = raiz.querySelectorAll ? raiz.querySelectorAll("[title],[placeholder],[aria-label]") : [];
  [raiz.nodeType === 1 ? raiz : null, ...els].forEach((el) => {
    if (!el || !el.getAttribute) return;
    ["title", "placeholder", "aria-label"].forEach((a) => {
      const t = el.getAttribute(a);
      if (t && temEmoji(t)) el.setAttribute(a, tiraEmoji(t));
    });
  });
}

function iniciaIcones() {
  iconSprite();
  iconiza(document.body);
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === "characterData") iconizaTexto(m.target);
      else m.addedNodes.forEach(iconiza);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
if (document.body) iniciaIcones(); else document.addEventListener("DOMContentLoaded", iniciaIcones);
