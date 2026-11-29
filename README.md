# Oracle Quiz Assistant

Aplicativo desktop em Electron para apoio aos estudos, com captura de tela controlada pelo usuário, análise multimodal via OpenRouter e API Express.

## Requisitos

- Windows 10/11 x64
- Node.js 20+ para desenvolvimento
- Uma chave da API OpenRouter com acesso a um modelo de visão

## Desenvolvimento

```powershell
npm install
npm install --prefix server
npx playwright install chromium
Copy-Item server/.env.example server/.env
npm run dev
```

Configure `OPENROUTER_API_KEY` em `server/.env`. Não compartilhe esse arquivo nem o inclua em commits.

## Aplicativo instalado

A configuração do usuário fica em `%APPDATA%/oracle-quiz-assistant/config/.env`. Na primeira inicialização, o aplicativo copia o modelo `server/.env.example` para esse local. Preencha sua chave OpenRouter nesse arquivo e reinicie o aplicativo.

O backend usa o runtime Node integrado ao Electron, sem exigir uma instalação separada do Node.js. O Chromium do Playwright ainda precisa estar instalado no cache do usuário com `npx playwright install chromium`; a distribuição automática do navegador será adicionada em uma etapa futura.

## Segurança

- O instalador exclui arquivos `.env` e segredos locais.
- A API local exige um token aleatório gerado a cada execução do desktop.
- CORS valida origens exatas; CORS não substitui a autenticação.
- O Browser Manager permite somente origens HTTP/HTTPS explicitamente listadas em `ORACLE_ALLOWED_ORIGINS`, inclusive durante redirecionamentos e navegações subsequentes.
- Use o navegador gerenciado apenas em ambientes de teste próprios ou autorizados.
- A API hospedada na Vercel não oferece navegador persistente; essa função existe somente no desktop/local.

## Testes

```powershell
npm test
```

A suíte cobre rotas do navegador e validações do backend. Testes de interface e integração real com OpenRouter exigem ambiente configurado e podem consumir créditos.
