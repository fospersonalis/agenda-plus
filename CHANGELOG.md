# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [6.7.0] — Onda 1, bloco D: recorrências e meio de pagamento

### Adicionado
- **Feriados bancários nacionais** (fixos + Carnaval, Sexta-feira Santa e
  Corpus Christi pela Páscoa) entram no cálculo de dia útil e aparecem no
  calendário do mês.
- **N-ésimo dia útil** nas recorrências (1º ao 10º, ou último) — ex.: salário
  no 5º dia útil.
- **"Se cair em fim de semana ou feriado"**: manter, antecipar ou adiar
  (dia fixo, último dia e dia da semana).
- **Relatório "Saídas por meio de pagamento"** (Pix, débito, crédito…).

### Já existia
- Orçamento pelo histórico: Finanças → Orçamento → "Preencher pela média de 3 meses".

## [6.6.0] — Onda 1, bloco C: painel do dia e agenda do celular

### Adicionado
- **Card "Livre para gastar hoje"** no Meu dia: com orçamento, (orçado nas
  categorias variáveis − já gasto) ÷ dias que faltam, menos o gasto de hoje;
  barra de ritmo (% do orçamento usado × % do mês) e aviso acima/abaixo do ritmo.
  Sem orçamento, usa a sobra prevista do caixa no fim do mês.
- **Frases sobre o gasto**: até duas categorias que estão bem acima do ritmo dos
  últimos 3 meses aparecem no card.
- **Vencimentos para a agenda do celular** (Configurações → Dados, ou na busca):
  gera um .ics com todas as contas a pagar/receber e faturas dos próximos 12
  meses, cada uma com alarme na véspera e no dia, e envia pelo Compartilhar para
  o app de agenda (Samsung Calendar/Google Agenda).

## [6.5.0] — Onda 1, bloco B: entrada rápida

### Adicionado
- **Colar do banco** (`src/15b-bank-capture.js`): cole a notificação, o SMS ou
  o comprovante e o app separa valor, loja/pessoa, data, meio de pagamento e
  conta (cartão quando é crédito). Dá para "Lançar" ou "Lançar e revisar depois".
- **Fila "Para revisar"** no Meu dia: lançamentos que chegam pelo banco, por
  link ou pela importação de extrato; ajuste a categoria e confirme um a um ou
  todos de uma vez.
- **Links que abrem o app já no ponto certo** (para atalhos e Tasker/MacroDroid):
  `?banco=<texto>`, `?add=<texto>` (entrada rápida), `?novo=despesa|receita|tarefa|compromisso`
  e `#dia`, `#financeiro`, `#investimentos`, `#config`…
- **Atalhos do ícone** (toque longo): Nova despesa, Colar do banco, Meu dia.
- **Compartilhar → Agenda+**: texto compartilhado de outro app abre o "Colar do banco".
- **Meio de pagamento** no lançamento (Pix, débito, crédito, dinheiro, boleto,
  transferência, vale).

## [6.4.0] — Onda 1, bloco A: proteção dos dados

### Adicionado
- **Armazenamento permanente**: ao abrir, o app pede ao navegador para não
  apagar os dados quando faltar espaço; o status aparece em Configurações → Dados.
- **Trava ao sair do app**: com PIN, o app tranca de novo quando volta do
  segundo plano depois do tempo escolhido (ao sair, 1, 5 ou 15 min, ou nunca).
- **Código de recuperação do PIN** (16 caracteres, mostrado uma vez) e botão
  "Esqueci o PIN" na tela de bloqueio.
- **Backup pelo Compartilhar do Android** (Google Drive, WhatsApp, e-mail).
- Status dos dados em Configurações: armazenamento, dias desde o último backup
  e aviso de que a sincronização por pasta só existe no Chrome do computador.

### Mudou
- **PIN mais forte**: sal aleatório + PBKDF2 (200 mil voltas) no lugar de
  SHA-256 com texto fixo; o PIN antigo é convertido no primeiro acesso. Depois
  de 5 erros o app espera 30 s, dobrando a cada erro (até 15 min).

## [6.3.2] — Ícone novo chega ao app instalado

### Corrigido
- O manifest passa a apontar para os arquivos `icons/*.png?v=2` em vez de
  ícones embutidos (data:). Desde o Chrome 144 o ícone de um app instalado só é
  trocado quando o endereço do ícone muda; a troca de endereço faz o Android
  oferecer a atualização do ícone (azul → Green Tea).

## [6.3.1] — Cabeçalho no celular e barra de baixo

### Mudou
- **Celular em pé**: o título do período (ex.: "Sábado, 12 de dezembro de
  2026") fica na primeira linha; navegação, busca e "+" vão para a linha de
  baixo, com a busca ocupando o espaço livre. Deitado, continua tudo numa linha.
- **Barra de baixo**: o item ativo ganha uma pílula preenchida em Green Tea com
  o ícone claro e o texto em negrito.

## [6.3.0] — Investimentos e Patrimônio

### Adicionado
- **Finanças → Investimentos** (`src/11c-investments.js`): ações, FIIs, BDRs e
  ETFs da B3, ações/ETFs no exterior, criptomoedas, fundos, renda fixa e outros.
  Operações de compra, venda, proventos e ajuste; o app calcula quantidade,
  preço médio, resultado (aberto e realizado), proventos dos últimos 12 meses,
  variação do dia e a alocação por classe.
- **Cotações automáticas sem servidor**: CoinGecko (cripto, sem chave), brapi
  (B3, token grátis) e Finnhub (exterior, chave grátis), com preço manual de
  reserva. Chaves ficam só no aparelho ("Fontes de cotação").
- **$ticker**: na busca ("$hglg") e no "+" ("$petr4 100 32,50",
  "$petr4 venda 50 40", "$hglg11 provento 85,20") — abre a operação preenchida.
- Uma operação pode **movimentar uma conta** (sai/entra dinheiro), sem virar
  despesa ou receita nos relatórios.
- **Card Patrimônio líquido** (caixa + fora do caixa + investimentos − faturas
  em aberto), com a composição ao tocar.

### Mudou
- **Saldo em caixa** agora soma só o dinheiro do dia a dia. Reserva física,
  dinheiro em espécie, papel-moeda, investimentos e contas em moeda estrangeira
  ficam fora do caixa (e entram no Patrimônio). Cada conta pode forçar
  "Entra no saldo em caixa?". A projeção de caixa segue a mesma regra.
- Contas e cartões separa "Contas no caixa" de "Fora do caixa".
- Banco local versão 6 (stores `assets` e `invops`, com lixeira).

### Corrigido
- `build.mjs` usava `replace()` com texto: código contendo `$'` era corrompido
  ao montar o index.html.
- Elementos com `hidden` dentro de grades agora somem de fato; paleta de
  comandos quebra linha no celular.

## [6.2.0] — Paleta nova, ícones próprios e imagem nas contas

### Adicionado
- **Imagem própria para contas e cartões**: no formulário da conta, "Usar
  imagem própria" abre a galeria; a imagem é recortada num quadrado (160 px,
  WebP), aparece no card, no detalhe e nas listas, e é salva no aparelho junto
  com os dados (entra no backup). "Remover imagem" volta ao ícone.
- **Ícones próprios** (SVG de traço único, `src/02b-icons.js`) no lugar dos
  emojis coloridos em todo o app. O ícone herda a cor do texto, então segue o
  tema e a cor da conta. Dentro de listas de seleção o emoji é apenas removido.

### Mudou
- **Paleta Miosotis** (Latte, Green Tea, Fresh Water, Berry, Smoothie, Caramel,
  Pistachio, Ground Coffee) nos temas claro e escuro, com tons ajustados para
  contraste de leitura ≥ 4,5:1. Novo ícone do app (A+ em Green Tea e Latte).
- Título dos formulários concorda em gênero ("Nova conta", "Nova viagem").

## [6.1.1] — Finanças cabendo na tela do celular

### Corrigido
- **Aba Finanças → Lançamentos estourava a largura no celular**: a fileira de
  botões (Fechar mês, Selecionar, Importar extrato, CSV, + Lançamento) não
  quebrava linha e obrigava a arrastar a tela para o lado (o conteúdo chegava a
  503 px numa tela de 360 px). Agora os botões quebram linha e os filtros se
  ajustam em duas colunas.
- Mesma proteção nas fileiras de botões do detalhe do cartão/conta e das metas.
- Fluxo de publicação passa a ser direto no repositório GitHub (commit + push),
  sem script local.

## [6.1.0] — Atualizar subindo um arquivo só

### Mudou
- **Service worker com estratégia por tipo de arquivo.** A página e o manifest
  passaram a usar *rede primeiro*, com o cache como rede de segurança; o resto
  continua *cache primeiro*. Consequência prática: para publicar uma versão nova
  basta subir o `index.html` — não é mais preciso mexer no `sw.js` nem na linha
  `VERSION`. A requisição é condicional (ETag), então quando nada mudou o
  servidor responde **304** e o app abre sem baixar nada (medido: 0 byte).
- Offline continua idêntico: sem rede, tudo vem do cache.

## [6.0.0] — Contas, cartões e o app no celular

### Adicionado
- **Publicação como app de Android**: `manifest.webmanifest` e os ícones PNG
  (192, 512, maskable e apple-touch) passaram a existir de verdade — antes o
  `sw.js` tentava cachear arquivos que não estavam no projeto e a instalação do
  service worker falhava inteira. Novo `PUBLICAR.md` com o passo a passo do
  GitHub Pages e da instalação no celular, e `.nojekyll`.
- **Atualização automática**: quando uma versão nova termina de baixar, o app
  mostra a barra “↻ Nova versão pronta — toque para atualizar”. Ele procura
  atualização ao abrir, ao voltar ao primeiro plano e de hora em hora; e há
  **⚙️ Configurações → Procurar atualização agora**.
- **Tela de Configurações** (⚙️ na navegação, atalho `C`), com cinco abas:
  Contas, Cartões, Categorias, Moedas e App e dados.
- **Contas e cartões reconstruídos em cards**:
  - conta com ícone, cor, saldo atual, **a sair ainda neste mês**, **a entrar
    ainda neste mês** e atalhos de transferir, extrato e lançar;
  - cartão com limite disponível, fatura atual, vencimento e fechamento, barra de
    uso do limite e **detalhe** com fatura anterior, fatura atual, próxima
    fatura, total dos lançamentos futuros, limite e limite usado.
- **Olhinho por item**: cada conta e cada cartão escondem os próprios valores;
  um botão esconde tudo. A escolha fica no aparelho (`localStorage`).
- **Modelos prontos de conta e de cartão** — Banco Inter, Itaú, Nubank, Wise,
  Carteira, BOB, FGTS e Currency —, cada um com ícone, cor, tipo e moeda.
- **Novos tipos de conta**: reserva física (mochila, cofre), papel-moeda
  estrangeiro e fundo bloqueado (FGTS).
- **Moeda por conta e cotação do dia**: o saldo aparece na moeda da conta e o
  equivalente em reais vem da cotação baixada (AwesomeAPI, com ExchangeRate-API
  de reserva), guardada no store `meta` e usada offline. É possível fixar uma
  taxa manual por conta.
- **Transferência entre contas** com formulário próprio, inclusive entre moedas
  diferentes: o campo `toAmount` registra quanto de fato entrou no destino.
- **Extrato da conta**: movimentos de 60 dias para trás e para frente, separando
  realizado de previsto.
- Sete testes novos de ponta a ponta (42 no total) cobrindo cotação, olhinho,
  detalhe do cartão, card da conta, Configurações e transferência.

### Corrigido
- **O botão “criar tarefa de pagamento” e o campo de anexos do lançamento
  estavam no formulário de conta** — resquício do mesmo `replace` defeituoso da
  Onda 2. Voltaram para o formulário de lançamento, onde funcionam.
- **Saldo total misturava moedas**: contas em moeda estrangeira somavam o número
  cru no total em reais. Agora passam pela cotação, e sem cotação ficam de fora,
  com aviso.
- O service worker usava `skipWaiting` na instalação e podia trocar o app no meio
  do uso; agora espera e deixa o aviso aparecer.
- Dois testes de ponta a ponta tinham datas de setembro/2026 escritas à mão e
  quebravam com a virada do mês; passaram a calcular a data esperada.

### Mudou
- Barra de baixo com sete seções (entrou ⚙️ Configurações).
- `balanceAt`, `projection` e `dayBalance` convertem para reais pela cotação da
  conta em vez de somar números de moedas diferentes.

## [5.0.0] — Onda 5

### Corrigido
- **Blocos de formulário duplicados dentro de `saveForm` e `doDelete`** (defeito
  introduzido na Onda 2 e presente na 4.0.0): salvar ou excluir **recorrente,
  meta ou categoria** pelo formulário lançava `ReferenceError` e não fazia nada.
  Encontrado pelo lint recém-adicionado, corrigido e coberto por teste.
- `doDelete` voltou a limpar corretamente os vínculos ao excluir recorrente,
  categoria e meta.
- **Arrastar no mês não funcionava**: a célula aceitava o solta, mas nenhum item
  era arrastável.
- **Compromissos simultâneos ficavam empilhados** e ilegíveis na semana.
- Setas do teclado disputavam com a navegação da grade do mês.
- O gesto de deslizar acumulava um listener a cada render e pulava dois meses.
- BOM literal e escapes desnecessários em expressões regulares.

### Adicionado
- **Lixeira**: excluir passou a ser reversível em todos os dados do usuário,
  com restauração item a item e limpeza automática após 30 dias.
- **Desfazer persistente**: a pilha (últimas 40 ações) vive no banco e sobrevive
  ao recarregar.
- **Histórico de alterações** (auditoria local, até 2.000 registros, com CSV).
- **Carimbo `updatedAt`** em toda escrita — base para a sincronização.
- **Anexos em compromisso e tarefa** (antes só em lançamento), com prévia inline,
  visualizador, limite de 40 MB e limpeza de órfãos.
- **Conciliação mais esperta**: tolerância de 2% ou R$ 5 vira ajuste de
  juros/desconto; extrato menor que o previsto vira baixa parcial com saldo
  remanescente.
- **Regras de categorização por faixa de valor, conta, tipo e expressão
  regular**, com desempate pela regra mais específica e um botão para testá-las.
- **Parcelamento de fatura** de cartão, com entrada, juros e parcelas caindo nas
  faturas seguintes.
- **Compra internacional** com moeda, taxa e IOF, dentro ou fora de viagem.
- **Contas sazonais**: valor estimado pelo mesmo mês do ano anterior.
- **Simulador "e se…"**: gastos hipotéticos desenham uma segunda curva na
  projeção, sem gravar nada.
- **Recorrência avançada**: mensal, quinzenal, semanal ou anual; a cada N meses;
  dia fixo, último dia, primeiro/último dia útil e "última sexta".
- **Subtarefas** (checklist dentro da tarefa) com progresso nas listas.
- **Arrastar tarefas e lançamentos** entre dias, e **redimensionar** a duração de
  um compromisso pela alça.
- **Fuso horário no `.ics`** (`VTIMEZONE` + `TZID`), no lugar do horário flutuante.
- **Relatório de fechamento do mês** desenhado para impressão, com `@media print`
  em todo o app.
- **Acessibilidade**: rótulos em todos os botões de ícone, foco visível, *focus
  trap* no modal, `role="dialog"`, regiões `aria-live`, link para pular ao
  conteúdo e navegação da grade do mês por teclado.
- **Gestos**: deslizar troca de período, botão flutuante e vibração no celular.
- **Cofre**: banco cifrado em repouso (PBKDF2 + AES-256-GCM). Sem a senha, os
  dados não são legíveis nem por você — só liga com backup recente e confirmação.
- **Sincronização por pasta**: o app grava `agenda-sync.json` numa pasta que você
  escolhe (File System Access API). Com a pasta no OneDrive/Drive/Dropbox, os
  dispositivos convergem **sem servidor e sem conta**; a mesclagem é por
  registro, pelo `updatedAt`, e exclusões viajam junto pela lixeira.

### Alterado
- `20-forms.js` (676 linhas) virou cinco módulos menores.
- Listas longas passaram a renderizar 150 itens por vez, com "mostrar mais".
- Banco na versão 5 (novos stores `undo`, `audit`, `meta`), com migração automática.

### Infraestrutura
- **ESLint** configurado, analisando o arquivo concatenado — foi ele que achou o
  código duplicado acima. `npm run lint` sai limpo.
- **Testes unitários** sem browser (`npm run test:unit`), em milissegundos.
- Suíte de ponta a ponta passou de 20 para **35 testes** (~13 s).
- **CI no GitHub Actions**: build em dia, lint, unitários e ponta a ponta.

## [4.0.0] — Onda 4

### Adicionado
- **Desfazer (`Ctrl+Z`)** para qualquer alteração: toda escrita passa por um
  journal, então exclusão em lote, baixa, edição e restauração de backup voltam
  atrás em um passo.
- **Seleção múltipla** no financeiro: categorizar, vincular viagem, dar baixa ou
  excluir vários lançamentos de uma vez.
- **Duplicar** qualquer registro a partir do formulário.
- **Entrada rápida em linguagem natural**: interpreta valor, data ("dia 12",
  "amanhã", "sexta", "12/09"), hora ("14h", "14:30"), conta ("no cartão") e
  infere a categoria por regra ou por nome.
- **Paleta de comandos (`Ctrl+K`)** unificando criar, navegar e buscar.
- **Semana com grade de horas**, linha do agora, blocos por duração e
  **arrastar para mover** entre dias e horários (encaixe de 15 min).
- **Aviso de conflito** entre compromissos sobrepostos.
- **Lembretes** por compromisso (5 min a 1 dia antes), com o app aberto.
- **Importar e exportar `.ics`**, incluindo escape correto de `;` e `,` e
  compromissos de dia inteiro.
- **Backup com senha**: PBKDF2 (250k, SHA-256) + AES-256-GCM.
- **Validação do backup na restauração**, com prévia do que será importado e
  aviso de registros inválidos.
- **Aviso de backup atrasado** (mais de 7 dias) nas telas principais.
- **PIN de acesso** opcional com tela de bloqueio.
- Tratamento explícito de `QuotaExceededError`.
- **Integração entre módulos**: tarefa vinculada a lançamento (concluir dá
  baixa e vice-versa), compromisso que vira despesa, lançamento que vira tarefa
  de pagamento e **checklist automático de viagem**.

### Alterado
- **Código modularizado**: `src/` com 23 módulos + `styles.css`, concatenados em
  `index.html` por `build.mjs`. O entregável continua sendo um arquivo único.
- Visão de semana passou de lista para grade de horas.
- Export e import de backup agora passam pelos fluxos com validação e senha.

### Testes
- Suíte de ponta a ponta versionada em `tests/run.mjs`: 20 testes em Chromium
  cobrindo migrações, fatura de cartão, caixa, projeção, orçamento,
  recorrências, importação, conciliação, fechamento, desfazer, entrada rápida,
  agenda, ICS, integrações, criptografia, PIN, offline e fallback.

## [3.0.0] — Onda 3

### Adicionado
- **Transferências entre contas**: movem saldo sem virar receita ou despesa.
- **Importação de extrato OFX e CSV** com deduplicação por FITID ou hash,
  conciliação automática contra lançamentos em aberto (valor exato, ±7 dias) e
  tela de revisão linha a linha.
- **Regras de categorização** por texto, criadas automaticamente a partir das
  escolhas feitas na importação e gerenciáveis à parte.
- **Fechamento de mês**: trava criação, edição, baixa e exclusão no período.
- **Anexos** de comprovante (imagem ou PDF, até 3 MB) por lançamento.
- **Notificações de vencimento** e barra de alerta no app.
- **Multimoeda em viagens**: valor na moeda local convertido pela taxa da viagem.
- **Reserva de emergência em meses**, e variação por categoria contra a média de
  3 meses nos relatórios.
- Aporte de meta pode gerar a transferência real entre contas.
- PWA de verdade: `manifest.webmanifest`, `sw.js` com cache do shell e ícones.

### Alterado
- Estrutura de projeto: de arquivo único para pasta versionável.
- Banco migrado para a versão 4 (novos stores `rules`, `closes`, `files`,
  `imports`). Migração automática, sem perda.

## [2.0.0] — Onda 2

### Adicionado
- Financeiro reorganizado em abas: Lançamentos, Orçamento, Recorrentes, Metas,
  Contas e cartões.
- Orçado × realizado por categoria, com farol, desvio, ritmo do mês e acumulado
  do ano; copiar do mês anterior e preencher pela média de 3 meses.
- Categorias hierárquicas (52 pré-cadastradas) com natureza fixo, variável ou
  investimento.
- Recorrências como modelo, com valor fixo ou estimado pela média das 3 últimas
  baixas, gerando os próximos 3 meses automaticamente.
- Metas e reservas com aporte mensal necessário, vinculáveis a viagens.
- Despesa compartilhada com geração do reembolso a receber e card "Quem me deve".
- Relatório de estrutura do gasto, custo fixo sobre a renda e taxa de poupança.

## [1.1.0] — Onda 1

### Adicionado
- Contas com saldo inicial e saldo calculado.
- Cartão de crédito com fechamento, vencimento, limite e fatura como saída única
  de caixa; detalhe da fatura e pagamento parcial.
- Projeção diária de saldo com alerta de caixa negativo.
- Previsto × pago com juros, multa e desconto, e indicador de custo do atraso.

## [1.0.0] — Primeira versão

### Adicionado
- Calendário mês, semana e dia com visão diária unificada.
- Tarefas com prioridade, categoria e repetição.
- Financeiro com a pagar, a receber, realizado, parcelamento e categorias.
- Viagens com orçamento e custos vinculados.
- Busca global, relatórios, tema claro/escuro e backup JSON.
