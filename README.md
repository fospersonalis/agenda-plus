# Agenda+

Calendário, lista de tarefas e gestão financeira pessoal em um app só. Funciona
100% offline, sem servidor e sem conta: todos os dados ficam no **IndexedDB** do
próprio dispositivo.

> Feito para uso pessoal. Nenhum dado sai da máquina — não há telemetria,
> analytics nem chamada de rede em tempo de execução.

---

## Como rodar

**Modo mais simples:** abra `index.html` com dois cliques. Funciona, mas alguns
navegadores bloqueiam o IndexedDB em `file://` — nesse caso o app cai
automaticamente para `localStorage` e avisa na barra lateral. Criptografia de
backup e PIN também exigem contexto seguro, então ficam indisponíveis por ali.

**Modo completo (recomendado)** — habilita PWA, service worker, instalação,
backup com senha e PIN:

```bash
npm run dev          # compila e sobe em http://localhost:5173
```

Qualquer servidor estático serve. Alternativas:

```bash
npx serve . -l 5173
python -m http.server 5173
```

## Publicar e instalar no celular

O app foi feito para rodar como **aplicativo de Android**, instalado a partir de
uma página do GitHub Pages: o que você atualiza no repositório chega sozinho no
celular. As mudanças são publicadas direto neste repositório (commit + push na
`main`); o GitHub Pages republica em ~1 minuto e o app no celular se atualiza.

Resumo: repositório público → **Settings → Pages → Deploy from a branch → main /
(root)** → abrir `https://SEU-USUARIO.github.io/agenda-plus/` no Chrome do
Android → **⋮ → Instalar aplicativo**. Depois disso o app avisa sozinho quando
sai versão nova, e **⚙️ Configurações → App e dados → Procurar atualização
agora** força a busca.

---

## Desenvolvimento

O código-fonte vive em `src/`. O `index.html` da raiz é **gerado** — não edite
ele à mão.

```bash
npm run build        # src/ → index.html
npm run check        # falha se o index.html estiver desatualizado
npm run lint         # ESLint sobre o app concatenado (dist/app.js) e os fontes
npm run test:unit    # testes unitários das funções puras, sem browser
npm test             # ponta a ponta em Chromium (35 testes, ~13 s)
npm run test:all     # lint + unitários + ponta a ponta
npm run test:setup   # instala dependências e o Chromium do Playwright
```

O lint analisa o **arquivo concatenado**, não módulo a módulo: como o build junta
tudo num escopo só, é assim que ele enxerga colisões de nome e código morto entre
módulos — foi exatamente o que revelou um bloco duplicado que quebrava o salvamento
de recorrentes, metas e categorias na 4.0.0.

O build é uma concatenação: sem bundler, sem transpile, sem dependência em
tempo de execução. O resultado continua sendo um arquivo único que abre com
dois cliques.

Com o app aberto no Chrome/Edge, use **Instalar aplicativo** na barra de
endereço para rodar em janela própria, com ícone e atalhos.

---

## Estrutura

```
Agenda+/
├── index.html              # GERADO por build.mjs — não editar à mão
├── build.mjs               # concatena src/ em index.html
├── src/
│   ├── index.template.html # casca do HTML com os marcadores @CSS e @JS
│   ├── styles.css
│   ├── 01-db.js            # IndexedDB, fallback localStorage, journal/desfazer
│   ├── 02-utils.js         # datas, moeda, constantes de domínio
│   ├── 03-state.js         # estado e acessores
│   ├── 04-accounts-cash.js # contas, cartões, faturas, movimentos de caixa
│   ├── 04b-accounts-meta.js# ícones, moeda da conta, cotação, olhinho
│   ├── 05..11              # renderização das telas
│   ├── 11b-account-detail.js # detalhe do cartão, extrato, transferência, Configurações
│   ├── 12-budget-recur-goals.js
│   ├── 13-close-files-alerts.js
│   ├── 14-import-reconcile.js
│   ├── 15-quickadd-palette.js
│   ├── 16-calendar-ics.js
│   ├── 17-backup-crypto-pin.js
├── tests/
│   ├── run.mjs             # ponta a ponta (Playwright): 42 testes
│   └── unit.mjs            # unitários das funções puras (node:vm, sem browser)
├── eslint.config.js
├── .github/workflows/ci.yml
├── sw.js                   # service worker: cache do shell, offline real
├── manifest.webmanifest    # metadados do PWA
├── icons/                  # ícones 192 e 512 (any + maskable) + apple-touch
├── .nojekyll               # GitHub Pages serve os arquivos como estão
├── package.json
├── capacitor.config.json
├── CHANGELOG.md
└── README.md
```

Os módulos são scripts simples concatenados em ordem alfabética — sem `import`
nem `export`, para que o arquivo final rode sem bundler e sem servidor de
módulos. Isso mantém o app auditável, offline por natureza e fácil de empacotar.

---

## Funcionalidades

### Calendário
- Visões de **mês**, **semana** e **dia**; no celular a grade do mês vira pontos
  coloridos por tipo e o toque abre o dia.
- **Semana com grade de horas** (06h–23h), linha do agora e blocos posicionados
  pela duração.
- **Arrastar para mover** entre dias e horários, com encaixe de 15 minutos.
- **Aviso de conflito**: compromissos sobrepostos ficam marcados em vermelho e
  **dividem a largura da coluna**, em vez de ficarem um sobre o outro.
- **Arrastar** compromissos, tarefas e lançamentos entre dias — no mês e na
  semana — e **redimensionar** a duração pela alça inferior do bloco.
- **Lembretes** por compromisso (5 min a 1 dia antes) — disparam com o app
  aberto, já que não existe servidor de push.
- **Importar e exportar `.ics`** com fuso horário declarado (`VTIMEZONE`/`TZID`),
  que é como levar a agenda para o Google Calendar sem backend nenhum.
- A **visão de dia** reúne compromissos, tarefas e financeiro do dia, com saldo
  em caixa, entradas, saídas e pendências no topo.

### Tarefas
- Prioridade, categoria, data, repetição e filtros (abertas, hoje, atrasadas,
  concluídas).
- **Vínculo com lançamento**: concluir a tarefa dá baixa na conta, e dar baixa
  na conta conclui a tarefa.
- **Subtarefas**: checklist dentro da tarefa, com progresso visível nas listas.

### Financeiro
Organizado em cinco abas:

| Aba | O que faz |
|---|---|
| **Lançamentos** | A pagar / a receber / realizado, parcelamento, filtros, projeção de caixa, importação de extrato, fechamento de mês |
| **Orçamento** | Orçado × realizado por categoria, farol, desvio, ritmo do mês, acumulado do ano |
| **Recorrentes** | Modelos de conta fixa e estimada que geram os próximos meses sozinhos |
| **Metas** | Reservas (sinking funds) com aporte mensal necessário e transferência real |
| **Contas e cartões** | Um card por conta e por cartão, com ícone, olhinho, transferência e detalhe |

**Contas e cartões**, em detalhe:

- **Card da conta**: ícone e cor próprios, saldo atual, **o que ainda sai neste
  mês** (faturas de cartão que debitam nela + despesas lançadas) e **o que ainda
  entra**, com atalhos de transferir, ver extrato e lançar.
- **Card do cartão**: limite disponível, valor da fatura atual, quando vence e
  quando fecha, barra de uso do limite. Clicar abre o detalhe com **fatura
  anterior, fatura atual, próxima fatura, total dos lançamentos futuros, limite,
  limite usado e limite disponível**.
- **Olhinho por item**: cada conta e cada cartão escondem os próprios valores, e
  há um botão para esconder tudo de uma vez. A escolha fica só naquele aparelho.
- **Modelos prontos** de conta — Banco Inter, Itaú, Nubank, Wise, Carteira, BOB
  (reserva na mochila de emergência), FGTS e Currency (papel-moeda estrangeiro) —
  e de cartão, cada um já com ícone, cor, tipo e moeda.
- **Conta em moeda estrangeira**: o saldo aparece na moeda da conta e, logo
  abaixo, o equivalente em reais pela **cotação do dia**, baixada automaticamente
  e guardada no aparelho (offline usa a última; dá para fixar uma taxa manual).
  Sem cotação, a conta fica **de fora** do total em reais em vez de entrar errada.
- **Transferência entre contas** com formulário próprio, inclusive entre moedas
  diferentes: você informa quanto saiu e quanto de fato entrou no destino.

Detalhes que importam:

- **Cartão de crédito é fatura, não lançamento solto.** Compras entram na
  competência certa (fechamento/vencimento) e a fatura vira **uma única saída de
  caixa**. Pagamento parcial suportado.
- **Projeção diária de saldo** de 30 a 365 dias, marcando o dia exato em que o
  caixa fica negativo.
- **Previsto × pago**, com juros/multa e desconto — e o indicador de quanto o
  atraso custou no período.
- **Transferências entre contas** não contaminam receita nem despesa.
- **Despesa compartilhada**: o caixa registra o valor cheio, relatórios e
  orçamento contam só a sua parte, e a diferença vira um "a receber" no card
  *Quem me deve*.
- **Importação de extrato** OFX e CSV, com deduplicação (FITID ou hash) e
  conciliação automática contra o previsto. Diferença de até 2% ou R$ 5 vira
  ajuste de juros/desconto; extrato menor que o previsto vira **baixa parcial**
  com saldo remanescente.
- **Regras de categorização** por texto ou expressão regular, podendo exigir
  faixa de valor, conta e tipo — a mais específica vence.
- **Parcelamento de fatura** de cartão com entrada e juros.
- **Compra internacional** com moeda, taxa e IOF, dentro ou fora de viagem.
- **Contas sazonais**: a estimativa usa o mesmo mês do ano anterior.
- **Simulador "e se…"**: gastos hipotéticos desenham uma segunda curva na
  projeção de caixa, sem gravar nada.
- **Fechamento de mês** trava o período conciliado contra edição acidental.
- **Anexos**: comprovante em imagem ou PDF por lançamento (até 3 MB).

### Configurações
Tela própria (⚙️ na barra lateral e na barra de baixo), em cinco abas:

| Aba | O que faz |
|---|---|
| **Contas** | Criar e editar contas, com modelos prontos, ícone, cor, moeda e saldo inicial |
| **Cartões** | Criar e editar cartões: fechamento, vencimento, limite e conta que paga a fatura |
| **Categorias** | Árvore de saídas e entradas, com natureza (fixo, variável, investimento) |
| **Moedas** | Cotação guardada por moeda, fonte, data e botão de atualizar |
| **App e dados** | Tema, PIN, cofre, backup, sincronização, lixeira, histórico e busca por atualização |

### Viagens
- Período com orçamento, custos vinculados, orçado × realizado e **multimoeda**
  (você digita na moeda local e o app converte pela taxa da viagem).
- **Checklist automático**: documentos, seguro, câmbio, check-in e malas, com
  datas contadas a partir do embarque.

### Relatórios
- Fluxo de caixa mensal, saídas e entradas por categoria, estrutura do gasto
  (fixo / variável / investimento), custo fixo sobre a renda, taxa de poupança,
  **reserva de emergência em meses**, variação por categoria contra a média de 3
  meses, custo por viagem e maiores saídas.

### Produtividade
- **Entrada rápida em linguagem natural**: `luz 246,90 dia 12 no cartão` cria o
  lançamento já categorizado e na conta certa. `reunião amanhã 14h` vira
  compromisso; `tarefa: revisar orçamento sexta` vira tarefa.
- **Paleta de comandos (`Ctrl+K`)**: cria, navega e busca no mesmo campo.
- **Desfazer (`Ctrl+Z`)** para qualquer alteração — inclusive exclusão em lote e
  restauração de backup.
- **Seleção múltipla** no financeiro: categorizar, vincular viagem, baixar ou
  excluir vários de uma vez. **Duplicar** qualquer registro.

### Proteção dos dados
- **Lixeira**: excluir é reversível — o item fica 30 dias e pode voltar.
- **Desfazer (`Ctrl+Z`)** com pilha guardada no banco: sobrevive ao recarregar.
- **Histórico de alterações** local, exportável em CSV.
- **Cofre**: banco cifrado em repouso (PBKDF2 250k + AES-256-GCM). Diferente do
  PIN, aqui **sem a senha os dados não são legíveis por ninguém — inclusive por
  você**. Só liga com backup recente e confirmação explícita.
- Aviso quando o último backup passa de 7 dias.
- **Backup com senha** (PBKDF2 250k + AES-256-GCM) — sem a senha, o arquivo não
  abre.
- **Validação do arquivo na restauração**: mostra o que será importado, aponta
  registros inválidos e faz merge por `id` sem apagar nada.
- **PIN de acesso** opcional. Ele tranca a tela; não criptografa o banco — para
  proteger o que sai do app, use o backup com senha.
- Tratamento de armazenamento cheio com aviso claro.

### Sincronizar sem servidor
- O app grava `agenda-sync.json` numa pasta que você escolhe (File System Access
  API, Chrome/Edge no computador). Se essa pasta estiver no OneDrive, Google Drive
  ou Dropbox, **os seus dispositivos convergem sem backend e sem conta**.
- A mesclagem é **por registro**, pelo carimbo `updatedAt`: vence a alteração mais
  recente. Exclusões viajam junto porque o item fica na lixeira com data.
- No celular, onde o navegador não expõe pastas, continua valendo export/import.

### Geral
- Busca global em todo o histórico (compromissos, tarefas, lançamentos, viagens).
- Tema claro/escuro, export do financeiro em CSV pronto para Excel,
  notificações de vencimento.

---

## Atalhos de teclado

| Tecla | Ação |
|---|---|
| `N` | Novo item |
| `T` | Ir para hoje |
| `M` / `S` / `D` | Mês / semana / dia |
| `F` | Financeiro |
| `Ctrl+K` | Paleta de comandos e entrada rápida |
| `Ctrl+Z` | Desfazer |
| `/` | Buscar |
| `←` `→` | Período anterior / seguinte |
| `Esc` | Fechar modal |

---

## Backup

Os dados vivem só neste dispositivo. **Exporte com frequência** em
`⋯ → Exportar backup (JSON)`. O import é aditivo e faz *merge* por `id`, então
restaurar um backup por cima do estado atual não duplica registros.

Ao abrir uma versão mais nova, as migrações de banco rodam sozinhas
(v1 → contas, v2 → categorias e orçamento, v3 → regras, fechamento e anexos).

---

## Empacotar para Android e iOS

O app já é PWA instalável. Para publicar nas lojas, use Capacitor — o código não
muda:

```bash
npm install
npx cap init "Agenda+" br.dev.agendaplus --web-dir=.
npm run cap:android     # requer Android Studio
npm run cap:ios         # requer macOS + Xcode
npx cap open android
```

`webDir` é a própria raiz do projeto, já que não há etapa de build.

---

## Modelo de dados

IndexedDB `agendaplus`, versão 5. Cada store usa `id` como chave.

| Store | Guarda |
|---|---|
| `events` | Compromissos |
| `tasks` | Tarefas |
| `finance` | Lançamentos: receita, despesa e transferência |
| `trips` | Viagens (com moeda e taxa) |
| `accounts` | Contas e cartões (fechamento, vencimento, limite) |
| `invoices` | Pagamentos de fatura de cartão |
| `cats` | Categorias hierárquicas com natureza fixo/variável/investimento |
| `budgets` | Orçamento por categoria e mês |
| `recur` | Modelos de lançamento recorrente |
| `goals` | Metas e reservas |
| `rules` | Regras de categorização automática |
| `closes` | Meses fechados |
| `files` | Comprovantes anexados |
| `imports` | Impressões digitais de transações já importadas |
| `undo` | Pilha de desfazer (últimas 40 ações) |
| `audit` | Histórico de alterações |
| `meta` | Preferências internas (ex.: pasta de sincronização) |

Todo registro carrega `createdAt`, `updatedAt` e `deletedAt`. Exclusão é lógica
(lixeira) nos dados do usuário; `S.data` já vem filtrado, então nenhuma tela
precisa saber disso.

Preferências locais (tema, PIN, data do último backup) ficam em `localStorage`,
fora do banco — assim não entram no backup nem viajam entre dispositivos.

As faturas de cartão são **derivadas** dos lançamentos (não armazenadas), então
nunca ficam fora de sincronia. Só o pagamento da fatura é persistido.

---

## Testes

São três camadas:

- `npm run lint` — ESLint sobre o app concatenado e os fontes. Zero erros e zero
  avisos é o estado esperado.
- `npm run test:unit` — funções puras (datas, moeda, regras de recorrência,
  parsers de OFX e CSV) num sandbox `node:vm`. Roda em milissegundos.
- `npm test` — 35 testes de ponta a ponta em Chromium (~13 s), cobrindo:
  migrações do banco, competência e parcelamento da fatura de cartão, saldo,
  projeção e simulador, neutralidade da transferência, orçamento pai/filho,
  recorrência avançada (quinzenal, última sexta, a cada N meses), previsto × pago
  com juros, OFX e CSV, conciliação com ajuste e baixa parcial, regras por valor e
  conta, fechamento de mês, desfazer e lixeira, entrada rápida, conflito de
  agenda, `.ics`, integração tarefa ↔ lançamento, checklist de viagem, anexos,
  cofre cifrado, mesclagem de sincronização, listas longas, impressão,
  acessibilidade, PIN, offline e fallback para `localStorage`.

## Limitações conhecidas

- **Lembretes só disparam com o app aberto.** Sem servidor não há push; ao
  empacotar com Capacitor, a notificação local nativa resolve.
- **O PIN tranca a tela, não cifra o banco** — para isso existe o cofre.
- **A sincronização por pasta exige Chrome ou Edge no computador**; no celular,
  use export/import.
- **Perder a senha do cofre é perder os dados** — não há recuperação.

## Roadmap

- [ ] Notificação local nativa via Capacitor (resolve o lembrete com o app fechado)
- [ ] Conciliação em lote com aprendizado automático das regras
- [ ] Anexos em armazenamento separado, para não competir com a cota do banco
- [ ] Modo somente leitura para consulta rápida no celular
