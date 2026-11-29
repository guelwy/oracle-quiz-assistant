# Oracle Quiz Assistant

**Versão:** 0.2.0  
**Plataforma desktop:** Windows 10/11  
**Tecnologias:** Electron, Node.js, Express, Playwright e OpenRouter

O Oracle Quiz Assistant é um aplicativo desktop de apoio aos estudos. Ele permite selecionar uma janela ou monitor, acompanhar mudanças visuais e enviar uma captura para análise por modelos multimodais configurados no OpenRouter.

> **Uso responsável:** utilize o Oracle em exercícios próprios, simulados de prática e materiais de revisão. Não use durante provas, avaliações em andamento ou atividades que proíbam assistência externa. A captura é iniciada pelo usuário e a análise automática é opcional e vem desativada.

## Funcionalidades

- Interface desktop compacta, redimensionável e sempre no topo.
- Seleção explícita da janela ou monitor que será capturado.
- Captura local com prévia e detecção de mudanças visuais.
- Análise manual ou análise automática opcional após confirmação de uso em estudo/prática.
- Consulta a modelos com visão pelo OpenRouter, com tentativa sequencial de modelos alternativos quando um falha.
- Modo de comparação de até quatro modelos compatíveis.
- Histórico local das últimas análises.
- Chave da API mantida no backend, fora do frontend.
- Chromium visível gerenciado pelo Playwright para ambientes de teste autorizados.
- API Express que pode rodar localmente ou como função serverless na Vercel.

A captura contínua não significa envio contínuo. Por padrão, as imagens permanecem no dispositivo até o usuário solicitar uma análise. O envio automático só acontece se essa opção for ativada explicitamente.

## Arquitetura

| Diretório | Responsabilidade |
| --- | --- |
| `desktop/` | Aplicativo Electron e interface desktop |
| `server/` | API Express, integração OpenRouter e Browser Manager |
| `extension/` | Extensão Chromium legada |
| `docs/` | Documentação de privacidade e navegador |

A Vercel hospeda somente a API HTTP. A interface Electron e a sessão persistente do Chromium são executadas no computador do usuário. O Browser Manager não inicia Chromium no ambiente serverless da Vercel.

## Requisitos

- Windows 10 ou Windows 11 para executar o aplicativo desktop.
- Node.js 20 ou superior para desenvolvimento. O instalador inclui o runtime do Electron.
- Uma chave OpenRouter com acesso e créditos para os modelos escolhidos.
- Chromium instalado pelo Playwright durante o desenvolvimento. O instalador inclui o Chromium usado pelo Browser Manager.

## Instalação e execução local

Clone o repositório:

```bash
git clone https://github.com/guelwy/oracle-quiz-assistant.git
cd oracle-quiz-assistant
```

Instale as dependências:

```bash
npm install
npm install --prefix server
npx --prefix server playwright install chromium
```

Crie o arquivo de ambiente a partir do exemplo.

PowerShell:

```powershell
Copy-Item .\server\.env.example .\server\.env
```

Edite `server/.env` e informe sua chave:

```env
OPENROUTER_API_KEY=sua_chave_aqui
```

Depois, inicie o aplicativo desktop. Ele inicia o backend local automaticamente:

```bash
npm run dev
```

A API local fica disponível em `http://127.0.0.1:8787`.

**Nunca** coloque sua chave real no README, no frontend, em commits ou em capturas de tela públicas. O arquivo `server/.env` é local e não deve ser enviado ao Git.

## Configuração dos modelos

As opções ficam em `server/.env`. O arquivo `server/.env.example` contém valores iniciais:

```env
OPENROUTER_MODELS=google/gemma-4-26b-a4b-it:free,openrouter/free,google/gemini-3.1-flash-lite
OPENROUTER_VISION_MODELS=google/gemma-4-26b-a4b-it:free,openrouter/free,google/gemini-3.1-flash-lite
OPENROUTER_MAX_TOKENS=512
DEFAULT_MODEL=google/gemma-4-26b-a4b-it:free
```

Use identificadores de modelos que estejam disponíveis na sua conta. Para analisar imagens, o modelo precisa aceitar entrada visual e estar listado em `OPENROUTER_VISION_MODELS`. O modo de comparação precisa de pelo menos dois modelos compatíveis. Disponibilidade, limites gratuitos e créditos dependem do provedor e podem mudar.

## Navegador gerenciado

O Browser Manager inicia uma janela Chromium visível somente após uma solicitação explícita. Para navegar, configure `ORACLE_ALLOWED_ORIGINS` em `server/.env` com as origens exatas dos ambientes que você controla ou tem autorização para testar:

```env
ORACLE_ALLOWED_ORIGINS=http://127.0.0.1:3000,https://seu-ambiente-de-testes.example
```

Informe apenas origens, sem caminhos. Se a variável estiver vazia, a navegação fica bloqueada.

Nesta versão, o Browser Manager inicia, consulta, navega para origens permitidas e encerra o Chromium. Ele **não** lê questões da página, seleciona respostas nem clica ou envia formulários. O Chromium persistente funciona apenas no desktop/local, não na Vercel.

Consulte [docs/BROWSER.md](docs/BROWSER.md) para os endpoints e exemplos PowerShell.

## API HTTP

A API local e a função serverless da Vercel expõem:

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/` | Página simples indicando que a API está ativa |
| `GET` | `/health` | Estado do servidor |
| `GET` | `/api/analyze/models` | Modelos de texto e modelos com visão configurados |
| `POST` | `/api/analyze` | Análise de texto ou de uma captura |
| `GET` | `/api/browser/status` | Estado do Chromium gerenciado |
| `POST` | `/api/browser/start` | Inicia o Chromium local |
| `POST` | `/api/browser/navigate` | Navega para uma origem autorizada |
| `POST` | `/api/browser/stop` | Encerra o Chromium |

Para análise por imagem, a API exige `practiceModeConfirmed: true`, aceita no máximo uma imagem JPEG, PNG ou WEBP e limita o arquivo a 3 MB. O servidor valida os modelos de visão separadamente.

No ambiente serverless da Vercel, `/api/browser/status` informa que não há navegador ativo e a tentativa de iniciar o Chromium retorna HTTP 501. Isso é intencional: funções serverless não mantêm a sessão persistente usada pelo aplicativo desktop.

## API hospedada na Vercel

A API de produção está disponível em:

**[oracle-quiz-assistant.vercel.app](https://oracle-quiz-assistant.vercel.app)**

Endpoints úteis:

- [Status](https://oracle-quiz-assistant.vercel.app/health)

Para habilitar análises pela API hospedada, configure as variáveis de ambiente no projeto Vercel: `OPENROUTER_API_KEY`, `OPENROUTER_MODELS`, `OPENROUTER_VISION_MODELS`, `DEFAULT_MODEL` e `ORACLE_LOCAL_API_TOKEN`. Configure `ORACLE_LOCAL_API_TOKEN` como variável **Sensitive**, com um segredo aleatório forte e exclusivo deste projeto. Todas as rotas `/api/*`, inclusive `/api/analyze/models`, exigem o cabeçalho `X-Oracle-API-Token`. Sem o token, a API responde HTTP 503 e não aceita chamadas anônimas. A rota `/health` permanece pública. Não é necessário configurar essas variáveis na Vercel para executar a aplicação desktop com o servidor local.

A hospedagem da API não publica nem substitui o aplicativo Electron para Windows.

## Gerar instalador do Windows

Em um ambiente Windows com as dependências instaladas:

```bash
npm run build:win
```

O instalador NSIS é gerado em `release/`. O empacotamento deve ser validado em Windows antes de distribuir o instalador. Cada usuário deve configurar sua própria chave OpenRouter em `%APPDATA%/oracle-quiz-assistant/config/.env` após a primeira execução. O instalador exclui arquivos `.env` locais.

## Aplicativo instalado

O instalador NSIS inclui o runtime Node integrado ao Electron e o Chromium do Playwright. Não é necessário instalar Node.js ou baixar o Chromium separadamente. Na primeira execução, o aplicativo cria `%APPDATA%/oracle-quiz-assistant/config/.env` a partir do exemplo. Informe `OPENROUTER_API_KEY` nesse arquivo e reinicie o Oracle.

O comando `npm run dev` inicia o Electron, que inicia o backend local com o runtime integrado. Para executar somente a API em desenvolvimento, defina `ORACLE_LOCAL_API_TOKEN` no ambiente e use `npm run server:dev`; todas as rotas `/api/*` exigem esse token.

## Testes

Execute a suíte automatizada do servidor:

```bash
npm test
```

## Privacidade e segurança

- A captura começa somente após uma ação explícita do usuário.
- O usuário escolhe a janela ou monitor e pode pausar ou encerrar a captura.
- As imagens são processadas localmente até uma análise ser solicitada.
- A análise automática vem desativada.
- O histórico é armazenado localmente no perfil do aplicativo.
- A chave OpenRouter fica no backend, fora do frontend. No desenvolvimento, use `server/.env`; no aplicativo instalado, use `%APPDATA%/oracle-quiz-assistant/config/.env`.
- O token local é gerado no processo principal do Electron e nunca é entregue ao renderer. O renderer solicita apenas operações de API explicitamente permitidas por IPC.
- A navegação do Chromium exige origens exatas autorizadas, valida cada navegação/redirecionamento e filtra destinos privados/reservados para reduzir riscos de SSRF e DNS rebinding.
- Todas as rotas `/api/*` exigem token. Na Vercel, a ausência de `ORACLE_LOCAL_API_TOKEN` bloqueia as rotas com HTTP 503. CORS valida origens exatas e responde HTTP 403 para origens não autorizadas.
- A API usa Helmet, limite de requisições e comparação de token em tempo constante. A origem `null` do Electron é aceita somente junto da autenticação.
- Arquivos de ambiente e diretórios de dependências/build não devem ser versionados.

Leia [docs/PRIVACY.md](docs/PRIVACY.md) para mais detalhes.

## Licença

Este repositório ainda não declara uma licença de distribuição. Até que uma licença seja adicionada, não presuma permissões de redistribuição ou uso do código.
