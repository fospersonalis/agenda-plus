/* Agenda+ — configuração do ESLint (flat config).
   O app é analisado no arquivo concatenado (dist/app.js), não módulo a módulo:
   como o build junta tudo num escopo só, é assim que o lint enxerga colisões de
   nome e variáveis realmente não usadas. */
import js from "@eslint/js";

const globaisNavegador = {
  window: "readonly", document: "readonly", navigator: "readonly", location: "readonly",
  localStorage: "readonly", sessionStorage: "readonly", indexedDB: "readonly", crypto: "readonly",
  console: "readonly", setTimeout: "readonly", clearTimeout: "readonly", setInterval: "readonly",
  clearInterval: "readonly", fetch: "readonly", alert: "readonly", confirm: "readonly",
  Blob: "readonly", history: "readonly", Image: "readonly", NodeFilter: "readonly", MutationObserver: "readonly", File: "readonly", FileReader: "readonly", FormData: "readonly", URL: "readonly",
  Notification: "readonly", Intl: "readonly", TextEncoder: "readonly", TextDecoder: "readonly",
  btoa: "readonly", atob: "readonly", matchMedia: "readonly", Touch: "readonly",
  KeyboardEvent: "readonly", Event: "readonly", TouchEvent: "readonly", caches: "readonly", self: "readonly",
};

export default [
  { ignores: ["index.html", "node_modules/**", "android/**", "ios/**"] },
  {
    files: ["dist/app.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "script", globals: globaisNavegador },
    rules: {
      ...js.configs.recommended.rules,
      "no-unused-vars": ["warn", { args: "none", caughtErrors: "none", varsIgnorePattern: "^_" }],
      "no-redeclare": "error",
      "no-undef": "error",
      "no-var": "error",
      "no-console": ["warn", { allow: ["warn", "error"] }],
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-prototype-builtins": "off",
    },
  },
  {
    files: ["src/**/*.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "script", globals: globaisNavegador },
    rules: { "no-var": "error", "no-debugger": "error", "no-dupe-keys": "error", "no-unreachable": "error", "no-irregular-whitespace": "error" },
  },
  {
    files: ["sw.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "script", globals: { ...globaisNavegador, location: "readonly", Request: "readonly" } },
    rules: { ...js.configs.recommended.rules, "no-console": "off" },
  },
  {
    files: ["build.mjs", "tests/**/*.mjs"],
    languageOptions: { ecmaVersion: 2022, sourceType: "module", globals: { process: "readonly", console: "readonly", Buffer: "readonly", URL: "readonly" } },
    rules: {
      ...js.configs.recommended.rules,
      "no-empty": ["error", { allowEmptyCatch: true }],
      /* os callbacks de page.evaluate rodam no navegador, com os globais do app */
      "no-undef": "off",
    },
  },
];
