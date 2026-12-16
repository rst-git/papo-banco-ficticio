# POC Bank

Chat de demonstração sobre finanças pessoais, em português. O visitante pergunta em linguagem natural e recebe respostas calculadas somente a partir dos dados da fonte ativa: uma conta de teste da Pluggy Sandbox, uma conta de teste da Plaid Sandbox ou, sem conexão, dados fictícios locais. Nenhum banco real é acessado.

App publicado: https://papo-banco-ficticio.lovable.app

## 1. Onde o cliente já está, o que o assistente responde e de onde vem cada dado

### Onde o cliente já está

O canal do cliente é o chat web sem login: uma página responsiva (computador e celular), aberta direto no navegador, sem cadastro, senha nem instalação. É ali que o cliente pergunta e recebe a resposta; a conexão com a conta de teste é feita na barra lateral da mesma página.

### O que o assistente responde

As respostas saem de um motor determinístico (`src/lib/bank/finance-answer.ts`), não de um modelo de IA: cada valor é lido ou somado dos dados recebidos. Ele cobre:

| Pergunta | Exemplo | Resposta |
| --- | --- | --- |
| Saldo | "Qual é o meu saldo?", "saldo da poupança" | Soma das contas de depósito, com uma linha por conta e a data da posição |
| Gastos do mês | "Quanto gastei em novembro?", "mês passado" | Total do período e o total por categoria |
| Gastos por categoria | "Quanto gastei com alimentação?" | Total da categoria e as transações que o compõem |
| Maiores gastos | "Quais foram meus maiores gastos?" | As cinco maiores saídas do período |
| Receitas | "Quanto recebi este mês?" | Total de entradas e cada entrada |
| Cartão | "Qual é a fatura do cartão?" | Fatura atual, limite total, limite disponível e vencimento, quando a fonte informa |
| Extrato | "Quais são minhas últimas transações?" | As oito transações mais recentes |
| Contas | "Quais contas eu tenho?" | Lista de contas com saldo |

Qualquer outra pergunta recebe a resposta padrão "Não encontrei essa informação nos dados…": o assistente não inventa saldos nem transações. Abaixo de cada resposta aparece a fonte usada (por exemplo, "Plaid Sandbox · First Platypus Bank").

### De onde vem cada dado

Toda pergunta passa por um único ponto no servidor, `answerFinanceQuestion` (`src/lib/answer-finance-question.functions.ts`), que lê uma fonte só: a fonte ativa escolhida na barra lateral. Saldos da Pluggy (R$) e da Plaid (US$) nunca são somados nem convertidos.

| Dado | Pluggy Sandbox | Plaid Sandbox | Sem conexão |
| --- | --- | --- | --- |
| Contas e saldos | `GET /accounts` do item conectado | `POST /accounts/get` (saldo disponível; na falta dele, o saldo atual) | Dados fictícios locais |
| Fatura, limite e vencimento do cartão | Saldo da conta de crédito, limite e data de vencimento | Saldo atual e limite; a Plaid não informa vencimento | Dados fictícios locais |
| Transações | `GET /v2/transactions`, todas as páginas | `POST /transactions/sync`, todas as páginas | Dados fictícios locais |
| Entrada ou saída | Sinal do valor (o campo `type` da Pluggy é inconsistente) | Sinal invertido (na Plaid, valor positivo é saída) | Sinal do valor |
| Categoria | Categoria da Pluggy traduzida para português | `personal_finance_category` traduzida para português | Categoria fictícia |
| Moeda | A que a fonte informa (BRL) | A que a fonte informa (USD) | BRL |
| "Hoje", "este mês", "mês passado" | Data atual em São Paulo | Data atual em São Paulo | 14/12/2026, data fixa dos dados fictícios |
| Histórico de conversas | Guardado só no navegador do visitante (localStorage) | idem | idem |

Transações pendentes ficam de fora nas duas fontes. Empréstimos e investimentos da Plaid também ficam de fora.

Arquivos: os adaptadores ficam em `src/lib/bank/pluggy.server.ts` e `plaid.server.ts`; a conversão para o modelo comum (`src/lib/bank/types.ts`) fica em `pluggy-normalize.ts` e `plaid-normalize.ts`.

### Segurança

- As chaves da Pluggy e da Plaid ficam só no servidor. O navegador recebe apenas o Connect Token (Pluggy) e o link_token (Plaid).
- O identificador da conexão Pluggy e o access_token da Plaid ficam em um cookie cifrado e httpOnly, ligado à sessão do visitante; nenhuma resposta do servidor os devolve. O projeto não tem banco de dados nem contas de usuário.
- Só conectores de teste da Pluggy são aceitos, e as chamadas à Plaid vão sempre para `sandbox.plaid.com`.
- Desconectar apaga a conexão no provedor (`DELETE /items/{id}` na Pluggy, `/item/remove` na Plaid) e limpa a sessão.

## 2. Como configurar os servidores MCP da Pluggy e da Plaid

Este app não usa servidores MCP, e não há nenhum para configurar. A integração com a Pluggy e a Plaid é feita pelo servidor do próprio app, que chama as APIs REST das duas:

- Pluggy: `src/lib/bank/pluggy-api.server.ts` chama `https://api.pluggy.ai` (autenticação, Connect Token, contas e transações).
- Plaid: `src/lib/bank/plaid-api.server.ts` chama `https://sandbox.plaid.com` (link_token, troca do public_token, contas, transações e remoção do item).

O navegador nunca fala com essas APIs: ele só recebe o token de uso único que abre a tela de conexão de cada provedor.

A configuração se resume a estas variáveis de ambiente no servidor (nunca com prefixo `VITE_`; modelo em `.env.example`):

| Variável | Uso |
| --- | --- |
| `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET` | Autenticação em `POST https://api.pluggy.ai/auth`, emissão do Connect Token e leitura dos dados |
| `PLAID_CLIENT_ID`, `PLAID_SECRET` | Chamadas à Plaid Sandbox |
| `PLAID_ENV` | Deve ser `sandbox`; qualquer outro valor é recusado |
| `SESSION_SECRET` | Cifra o cookie de sessão (32 caracteres ou mais) |
| `BANK_DATA_PROVIDER` | Fonte ativa inicial: `pluggy` ou `plaid` |

Credenciais de teste nas telas de conexão: Pluggy `user-ok` / `password-ok`; Plaid `user_good` / `pass_good`.

## 3. A especificação enviada ao Lovable e o que foi ajustado depois

### Prompt 1: esqueleto

> Objetivo: criar o esqueleto de um web app de chat demonstrativo de finanças com dados fictícios, o POC Bank.
>
> - Interface em português, responsiva, estilo chat.
> - Tela inicial com título, aviso "Ambiente de demonstração" e sugestões de perguntas.
> - Chat com mensagens do usuário e do assistente, estado de carregamento e erros amigáveis.
> - Sidebar simples com botão "Nova conversa" e lista local de conversas.
> - Criar camada `BankDataProvider` com adaptadores `Pluggy` e `Plaid`; nesta etapa, usar dados mock locais.
> - Criar função de servidor `answer-finance-question` como ponto único de entrada futuro para a IA e os provedores.
> - Responder apenas com os dados fornecidos; não inventar saldos ou transações.
> - Não implementar autenticação bancária real nem chamar APIs externas nesta etapa.
> - Nunca colocar secrets no frontend. Preparar configuração por variáveis de ambiente no servidor.
> - Entregar uma experiência funcional com dados de demonstração e estrutura pronta para integrar provedores depois.

### Prompt 2: integrar Pluggy Sandbox

> - Usar o backend já configurado no projeto.
> - Secrets: PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET; nunca expor no frontend.
> - Criar endpoint server-side para autenticar em POST https://api.pluggy.ai/auth.
> - Criar endpoint server-side para emitir Connect Token e iniciar Pluggy Connect em modo Sandbox.
> - No retorno do Connect, guardar o itemId e buscar contas/transações somente pelo servidor.
> - Normalizar resposta para: provider, account, balance, currency, date, description, amount, type.
> - Exibir carregamento, erro e sucesso no chat/UI existente.
> - Não enviar credenciais bancárias ou tokens à IA; fornecer somente dados normalizados necessários à pergunta.
> - Não implementar Plaid nem pagamentos nesta mudança.

### Prompt 3: adicionar Plaid Sandbox como fonte alternativa

> - Manter Pluggy e o chat atuais funcionando.
> - Usar secrets PLAID_CLIENT_ID, PLAID_SECRET e PLAID_ENV=sandbox somente no servidor.
> - Criar endpoint server-side para POST /link/token/create (products=["transactions"], country_codes=["US"]).
> - Adicionar botão "Conectar Plaid Sandbox"; abrir Plaid Link com o link_token.
> - No sucesso, enviar public_token ao servidor; trocar por access_token e item_id.
> - Guardar access_token somente no servidor, associado à sessão atual; nunca devolvê-lo ao cliente.
> - Buscar contas e transações da Plaid no servidor; normalizar ao mesmo formato usado pela Pluggy, com provider="plaid".
> - Permitir escolher Pluggy ou Plaid como fonte ativa; não misturar saldos sem deixar isso explícito.
> - Adicionar desconexão server-side via /item/remove e limpar os dados da sessão.
> - Usar credenciais Sandbox Plaid: user_good / pass_good.
> - Não alterar a IA além de fornecer os dados normalizados da fonte ativa.

### Ajustes feitos durante a construção

Decisões tomadas ao testar contra as APIs de teste, além do que os prompts pediam:

- Pluggy: a rota de transações em uso é `/v2/transactions`, paginada por cursor; a antiga `/transactions` não responde mais.
- Pluggy: a direção da transação vem do sinal do valor, porque o campo `type` chega trocado em compras no cartão.
- Pluggy: o saldo do cartão chega negativo e é tratado como valor da fatura; datas com hora são convertidas para o dia em São Paulo; categorias chegam em inglês e são traduzidas.
- Plaid: valor positivo significa saída, então o sinal é invertido; empréstimos e investimentos ficam de fora; logo após conectar, o servidor espera a Plaid terminar a primeira carga de transações.
- Moeda: os valores passaram a ser formatados na moeda da própria fonte, para um saldo em dólar nunca aparecer como real.
- Sessão: como o projeto não tem banco de dados, as conexões ficam em um cookie cifrado e httpOnly em vez de uma tabela no servidor.
- Só conectores de teste são aceitos, mesmo que a tela de conexão ofereça outros.
- Leituras incompletas (paginação interrompida) geram erro em vez de um total parcial.

Limitação conhecida: a tela da Pluggy Connect não pôde ser preenchida no teste automatizado, porque a Pluggy bloqueia navegadores automatizados; o restante do fluxo da Pluggy foi verificado com uma conexão de teste criada pela API. O fluxo da Plaid foi verificado de ponta a ponta.

## 4. A melhoria escolhida e o endereço do app publicado

A melhoria escolhida foi a integração com a Plaid Sandbox como segunda fonte de dados, ao lado da Pluggy (Prompt 3). O que ela acrescenta:

- Botão "Conectar Plaid Sandbox" na barra lateral, que abre o Plaid Link (credenciais de teste `user_good` / `pass_good`).
- Escolha da fonte ativa entre Pluggy e Plaid; cada resposta lê uma fonte só e mostra qual foi usada.
- Contas e transações da Plaid convertidas para o mesmo modelo da Pluggy, com valores em dólar exibidos como dólar, sem somar nem converter com os saldos em real.
- O access_token da Plaid fica só na sessão cifrada do servidor e nunca chega ao navegador.
- "Desconectar Plaid" remove a conexão na Plaid (`/item/remove`) e limpa a sessão.

Endereço do app publicado: https://papo-banco-ficticio.lovable.app

## Desenvolvimento

```sh
bun install
bun run dev
bunx vitest run
```

Feito com TanStack Start, TypeScript, React e Tailwind CSS, no [Lovable](https://lovable.dev). As regras de arquitetura estão em `AGENTS.md`.
