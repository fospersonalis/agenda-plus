#!/usr/bin/env node
/* Agenda+ — build
   Concatena src/styles.css e src/NN-*.js dentro de src/index.template.html
   e escreve index.html na raiz. Sem dependências, sem bundler, sem transpile:
   o resultado continua sendo um único arquivo que abre com dois cliques.

   Uso:  node build.mjs            (build)
         node build.mjs --check    (falha se index.html estiver desatualizado) */

import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const raiz = dirname(fileURLToPath(import.meta.url));
const src = join(raiz, "src");
const saida = join(raiz, "index.html");

const modulos = readdirSync(src).filter((f) => /^\d\d[a-z]?-.*\.js$/.test(f)).sort();
if (!modulos.length) {
  console.error("Nenhum módulo encontrado em src/.");
  process.exit(1);
}

const css = readFileSync(join(src, "styles.css"), "utf8").trimEnd();

/* Um módulo que só tem comentário é ignorado: assim um arquivo aposentado que
   ficou para trás na pasta não muda o resultado do build. */
const semCodigo = (txt) => !txt.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").trim();
const usados = [], ignorados = [];
const js = modulos
  .map((f) => ({ f, txt: readFileSync(join(src, f), "utf8").trimEnd() }))
  .filter(({ f, txt }) => (semCodigo(txt) ? (ignorados.push(f), false) : (usados.push(f), true)))
  .map(({ txt }) => txt)
  .join("\n\n");

const tpl = readFileSync(join(src, "index.template.html"), "utf8");
if (!tpl.includes("/* @CSS */") || !tpl.includes("/* @JS */")) {
  console.error("Template sem os marcadores /* @CSS */ e /* @JS */.");
  process.exit(1);
}

/* função como substituto: o código pode conter "$'" e "$&", que replace() com texto interpretaria */
const html = tpl.replace("/* @CSS */", () => css).replace("/* @JS */", () => js);

/* --js: escreve também dist/app.js — é esse arquivo, com todos os módulos já
   concatenados, que o lint analisa (assim ele enxerga colisões entre módulos). */
if (process.argv.includes("--js")) {
  mkdirSync(join(raiz, "dist"), { recursive: true });
  writeFileSync(join(raiz, "dist", "app.js"), js + "\n");
  console.log("dist/app.js gerado para o lint.");
}

if (process.argv.includes("--check")) {
  const atual = existsSync(saida) ? readFileSync(saida, "utf8") : "";
  if (atual !== html) {
    console.error("index.html está desatualizado. Rode: npm run build");
    process.exit(1);
  }
  console.log("index.html está em dia.");
  process.exit(0);
}

writeFileSync(saida, html);
const kb = (Buffer.byteLength(html) / 1024).toFixed(0);
console.log(`index.html gerado — ${usados.length} módulos, ${kb} KB`);
console.log(usados.map((m) => "  · " + m).join("\n"));
if (ignorados.length) console.log("ignorados (só comentário): " + ignorados.join(", "));
