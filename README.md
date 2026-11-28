# Oracle Quiz Assistant

**Versão:** 0.1.0  
**Objetivo:** extensão de navegador para apoiar os estudos com explicações de questões e modelos de IA via OpenRouter.

## O que já existe

- Painel lateral com interface própria em tema escuro.
- Campo para enunciado e até oito alternativas.
- Seleção de modelos configurados no backend.
- Comparação paralela de até quatro modelos em uma única análise.
- Análise didática com justificativas e indicação de confiança.
- Histórico local das últimas 30 análises.
- Backend Node.js com chave de API protegida no arquivo `.env`.

> O projeto é uma ferramenta de aprendizagem. Ele explica conceitos e raciocínios, mas não automatiza o preenchimento nem o envio de avaliações.

## Estrutura

```text
extension/   Extensão Manifest V3 para navegadores Chromium
server/      API Node.js e integração OpenRouter
```

## Requisitos

- Node.js 20 ou superior.
- Opera GX atualizado (ou navegador Chromium compatível com Manifest V3 e Side Panel).
- Chave de API do OpenRouter.

## Configurar o servidor

No terminal, entre na pasta `server`:

```bash
cd server
npm install
```

Crie um arquivo chamado `.env` copiando o conteúdo de `.env.example` e preencha `OPENROUTER_API_KEY`. Você também pode ajustar `OPENROUTER_MODELS` com os IDs dos modelos disponíveis na sua conta OpenRouter.

Inicie a API:

```bash
npm run dev
```

Acesse `http://localhost:8787/health`. A resposta esperada é:

```json
{"status":"ok","version":"0.1.0"}
```

## Instalar a extensão no Opera GX

1. Abra `opera://extensions`.
2. Ative o **Modo de desenvolvedor**.
3. Clique em **Carregar extensão descompactada**.
4. Selecione a pasta `extension`.
5. Clique no ícone da extensão para abrir o painel.

Mantenha o servidor rodando enquanto usar a extensão.

## Configuração dos modelos

No arquivo `server/.env`:

```env
OPENROUTER_MODELS=openai/gpt-4o-mini,google/gemini-2.0-flash-001
DEFAULT_MODEL=openai/gpt-4o-mini
```

Use IDs de modelos que estejam disponíveis no catálogo do OpenRouter. A extensão consulta a lista permitida no backend, portanto a chave nunca é enviada ao navegador. Para comparar modelos, configure pelo menos dois IDs separados por vírgula e marque **Comparar até 4 modelos em paralelo**.

## API

- `GET /health`: estado do servidor.
- `GET /api/analyze/models`: modelos liberados na configuração.
- `POST /api/analyze`: analisa uma questão.

Exemplo de corpo:

```json
{
  "question": "Enunciado da questão...",
  "alternatives": ["Primeira opção", "Segunda opção"],
  "model": "openai/gpt-4o-mini"
}
```

## Próximas etapas

- Comparação paralela entre dois ou mais modelos.
- Captura de texto selecionado na página, sempre com ação explícita do usuário.
- Suporte a imagens de enunciados.
- Histórico com busca, filtros e exportação.
- Testes automatizados e validação de compatibilidade no Opera GX.

## Segurança

- Nunca coloque a chave OpenRouter em arquivos da extensão.
- Não envie sua chave em conversas, prints ou commits.
- O arquivo `.env` está ignorado pelo Git.
- Em produção, configure uma origem CORS específica e proteja a API com autenticação.
