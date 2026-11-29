# Navegador gerenciado

O Browser Manager inicia um Chromium visível somente após uma chamada explícita. Ele não navega automaticamente na inicialização.

## Instalação local

Dentro da pasta `server`:

```powershell
npm install
npx playwright install chromium
```

## Origens autorizadas e proteção de rede

Configure `ORACLE_ALLOWED_ORIGINS` em `server/.env` com as origens exatas dos ambientes que você controla ou tem autorização para testar. Separe múltiplas origens por vírgula e não inclua caminhos:

```env
ORACLE_ALLOWED_ORIGINS=http://127.0.0.1:3000,https://practice.example
```

Se a variável estiver vazia, o Chromium poderá iniciar em `about:blank`, mas nenhuma navegação será permitida.

A validação acontece na URL inicial, em cada navegação/redirecionamento e em cada requisição de rede do navegador. Destinos privados ou reservados são bloqueados, exceto endereços IP literais explicitamente autorizados na allowlist e `localhost` explicitamente autorizado. Domínios autorizados que resolvam para endereços privados são bloqueados para reduzir risco de DNS rebinding. Para ambientes locais, prefira autorizar um IP literal, por exemplo `http://127.0.0.1:3000`.

## Autenticação da API

Todas as rotas `/api/*` exigem o cabeçalho `X-Oracle-API-Token`. O aplicativo Electron gera um token aleatório por execução, mantém-no no processo principal e encaminha somente as operações de análise permitidas por IPC. O token não é exposto ao renderer.

Para executar a API isoladamente em desenvolvimento, defina um token forte no ambiente antes de iniciar o servidor:

```powershell
$env:ORACLE_LOCAL_API_TOKEN = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
npm run server:dev
$headers = @{ "X-Oracle-API-Token" = $env:ORACLE_LOCAL_API_TOKEN }
Invoke-RestMethod -Headers $headers http://127.0.0.1:8787/api/browser/status
```

Na Vercel, configure `ORACLE_LOCAL_API_TOKEN` como variável **Sensitive** e use um segredo aleatório forte. Sem essa variável, as rotas `/api/*` retornam HTTP 503 e não aceitam chamadas anônimas. Não use o mesmo segredo em outros projetos.

## Endpoints

- `GET /api/browser/status`: consulta o estado do Chromium.
- `POST /api/browser/start`: inicia uma janela Chromium visível.
- `POST /api/browser/navigate`: navega para uma URL autorizada. Corpo: `{"url":"http://127.0.0.1:3000"}`.
- `POST /api/browser/stop`: encerra a sessão gerenciada.

Exemplo PowerShell, quando a API foi iniciada isoladamente conforme a seção anterior:

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/api/browser/start -Headers $headers
Invoke-RestMethod -Uri http://127.0.0.1:8787/api/browser/status -Headers $headers
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/api/browser/navigate -Headers $headers -ContentType "application/json" -Body '{"url":"http://127.0.0.1:3000"}'
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/api/browser/stop -Headers $headers
```

O Browser Manager apenas abre, consulta, navega e encerra o navegador. Ele não inspeciona questões nem interage com controles da página. No ambiente serverless da Vercel, a inicialização persistente do Chromium retorna HTTP 501.
