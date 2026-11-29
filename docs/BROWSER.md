# Navegador gerenciado

A primeira etapa do navegador usa Chromium visível, iniciado somente por uma chamada explícita do usuário. Nenhuma página é aberta automaticamente na inicialização do servidor.

## Instalação

Dentro da pasta `server`:

```powershell
npm install
npx playwright install chromium
```

## Origens autorizadas

Configure `ORACLE_ALLOWED_ORIGINS` em `server/.env` com as origens exatas dos ambientes de teste que você controla ou tem autorização para testar. Separe múltiplas origens por vírgula e não inclua caminhos:

```env
ORACLE_ALLOWED_ORIGINS=http://127.0.0.1:3000,https://practice.example
```

Se a variável estiver vazia, o Chromium ainda poderá iniciar em uma página em branco, mas a API não permitirá navegar para nenhum endereço.

## API local

- `GET /api/browser/status`: consulta se o Chromium está aberto e a página atual.
- `POST /api/browser/start`: inicia uma janela Chromium visível em `about:blank`.
- `POST /api/browser/navigate`: abre uma URL cuja origem esteja explicitamente autorizada. Corpo: `{"url":"http://127.0.0.1:3000"}`.
- `POST /api/browser/stop`: encerra a sessão gerenciada.

Exemplo PowerShell:

```powershell
Invoke-RestMethod -Method Post http://127.0.0.1:8787/api/browser/start
Invoke-RestMethod http://127.0.0.1:8787/api/browser/status
Invoke-RestMethod -Method Post http://127.0.0.1:8787/api/browser/navigate -ContentType "application/json" -Body '{"url":"http://127.0.0.1:3000"}'
Invoke-RestMethod -Method Post http://127.0.0.1:8787/api/browser/stop
```

O módulo nesta etapa apenas abre, consulta e encerra o navegador. Não inspeciona questões nem interage com controles da página.
