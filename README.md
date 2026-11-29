# Oracle Quiz Assistant

**Versão:** 0.2.0  
**Plataforma principal:** Windows 10/11  
**Objetivo:** companheiro flutuante de estudos que observa, sob comando explícito, uma janela ou tela escolhida pelo usuário e transforma materiais de prática em explicações didáticas usando modelos multimodais do OpenRouter.

> **Uso responsável:** o Oracle foi projetado para estudar materiais próprios, exercícios de prática e conteúdos de revisão. Não o utilize durante provas, avaliações em andamento, ambientes monitorados ou atividades nas quais assistência externa não seja permitida. A captura fica visível, pode ser pausada imediatamente e nenhuma imagem é enviada por padrão: o modo automático exige ativação explícita pelo usuário.

## Funcionalidades

- Janela desktop compacta, redimensionável e sempre no topo.
- Seleção explícita de uma janela ou monitor para captura.
- Captura local contínua em intervalo configurável.
- Indicador visual de captura ativa, com controles de pausar, retomar e encerrar.
- Detecção local de mudanças na imagem para evitar atualizações desnecessárias.
- Prévia da captura antes de qualquer envio.
- Confirmação de material de estudo antes de iniciar a captura e analisar imagens.
- Análise manual ou automática opcional quando uma mudança visual relevante é detectada, sempre com confirmação prévia de uso em estudo/prática.
- Envio de uma captura por vez para modelos com suporte a visão.
- Análise individual ou comparação paralela de até quatro modelos.
- Histórico local das últimas 30 análises.
- Chave OpenRouter mantida exclusivamente no backend Node.js.
- Chromium gerenciado pelo Playwright, iniciado manualmente e com navegação limitada a origens de teste autorizadas.

A captura contínua não envia imagens por padrão. O envio ocorre ao clicar em **Analisar captura** ou, se você ativar explicitamente a opção, quando uma mudança visual relevante for detectada durante uma sessão de estudo/prática.

## Arquitetura

```text
desktop/       Aplicativo Electron para Windows
server/        API Node.js, integração OpenRouter e Browser Manager
extension/     Extensão Chromium antiga, mantida como alternativa legada
docs/          Privacidade, navegador e funcionamento da captura
```

O aplicativo desktop é a experiência principal. A extensão em `extension/` permanece no repositório para quem já a utiliza.

## Requisitos

- Windows 10 ou Windows 11.
- Node.js 20 ou superior.
- Chave de API do OpenRouter e créditos disponíveis na conta.
- Permissão do Windows para compartilhar a janela ou tela escolhida.

## Instalação e execução em desenvolvimento

1. Clone o repositório e abra a pasta do projeto no terminal.
2. Instale as dependências do aplicativo e do servidor:

```bash
npm install
npm install --prefix server
```

3. Instale o Chromium usado pelo Playwright:

```bash
npx --prefix server playwright install chromium
```

4. Crie `server/.env` a partir de `server/.env.example`.
5. Preencha `OPENROUTER_API_KEY` com sua chave privada e configure `ORACLE_ALLOWED_ORIGINS` com as origens exatas dos seus ambientes de teste.
6. Inicie o backend e a janela desktop:

```bash
npm run dev
```

O backend fica disponível em `http://127.0.0.1:8787`. A janela Electron inicia junto com o comando de desenvolvimento.

### Configuração dos modelos

No arquivo local `server/.env`:

```env
OPENROUTER_MODELS=openai/gpt-4o-mini,google/gemini-2.0-flash-001,deepseek/deepseek-v3.2
OPENROUTER_VISION_MODELS=openai/gpt-4o-mini,google/gemini-2.0-flash-001
DEFAULT_MODEL=openai/gpt-4o-mini
```

Use IDs de modelos que estejam disponíveis na sua conta e aceitem o formato de entrada desejado. Os modelos de visão precisam estar listados em `OPENROUTER_VISION_MODELS`. Para comparação, configure ao menos dois modelos compatíveis. A chave nunca é enviada ao aplicativo desktop.

## Navegador gerenciado

O Browser Manager inicia uma janela Chromium visível somente após uma chamada explícita a `POST /api/browser/start`. O servidor não abre páginas automaticamente. Para navegar, configure primeiro `ORACLE_ALLOWED_ORIGINS` com origens exatas autorizadas. Com a variável vazia, o navegador pode iniciar em branco, mas nenhuma navegação é permitida.

Consulte [docs/BROWSER.md](docs/BROWSER.md) para endpoints, configuração e exemplos PowerShell. Nesta etapa, o navegador ainda não lê questões nem interage com elementos da página.

## Criar instalador do Windows

Depois de instalar as dependências e configurar `server/.env`, execute:

```bash
npm run build:win
```

O instalador NSIS será gerado em `release/`. O processo de build inclui a pasta do servidor e suas dependências locais. Não publique instaladores que contenham uma chave pessoal. Para distribuir o aplicativo, cada pessoa deve configurar sua própria chave no arquivo de ambiente do servidor.

## Como usar

1. Abra o Oracle Quiz Assistant.
2. Marque a confirmação de que o conteúdo é material de estudo ou prática.
3. Escolha a janela ou o monitor que deseja acompanhar.
4. Defina o intervalo de captura e clique em **Iniciar captura**.
5. A prévia será atualizada quando houver mudanças visuais relevantes.
6. Por padrão, revise a imagem e clique em **Analisar captura**. Se quiser, ative **Analisar automaticamente quando detectar uma mudança relevante** para enviar novas capturas alteradas sem clicar a cada vez.
7. Para interromper a observação, clique em **Parar**. **Pausar** interrompe as novas capturas sem encerrar a sessão.

O aplicativo não digita, não clica em respostas e não envia formulários. A análise exige a confirmação de material de estudo/prática. A análise automática é opcional e vem desativada.

## API

- `GET /health`: estado do servidor.
- `GET /api/analyze/models`: modelos de texto e modelos com visão permitidos.
- `POST /api/analyze`: análise de texto ou de uma imagem de estudo.
- `GET /api/browser/status`: estado do Chromium gerenciado.
- `POST /api/browser/start`: inicia Chromium visível.
- `POST /api/browser/navigate`: navega para uma origem autorizada.
- `POST /api/browser/stop`: encerra o Chromium.

Para análise com imagem, a API exige `practiceModeConfirmed: true`, aceita no máximo uma imagem JPEG, PNG ou WEBP e limita o tamanho do arquivo. O servidor valida os modelos de visão separadamente.

## Testes

```bash
npm test --prefix server
```

## Privacidade e segurança

- A captura de tela é iniciada somente depois de uma ação do usuário e usa o seletor de fontes do aplicativo.
- O indicador de captura permanece visível enquanto a sessão estiver ativa.
- Capturas são processadas localmente até você solicitar uma análise.
- O histórico é armazenado localmente no perfil do aplicativo.
- A chave OpenRouter fica em `server/.env`, nunca no frontend, no repositório ou em commits.
- A navegação do Chromium é bloqueada por padrão e exige uma lista explícita de origens autorizadas.
- `.env`, `node_modules`, `dist` e `release` são ignorados pelo Git.
- Consulte [docs/PRIVACY.md](docs/PRIVACY.md) para detalhes.

## Licença

Ainda não foi definida uma licença de distribuição. Até que isso seja feito, não presuma permissões de redistribuição do código.
