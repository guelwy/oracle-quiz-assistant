const { app, BrowserWindow, desktopCapturer, ipcMain, session } = require("electron");
const { spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs");

const API_URL = "http://127.0.0.1:8787";
const RENDERER_URL = pathToFileURL(path.join(__dirname, "index.html")).href;
let mainWindow;
let serverProcess;
let selectedCaptureSource = null;
let quitting = false;
const apiToken = randomBytes(32).toString("hex");

function getServerDirectory() {
  return app.isPackaged ? path.join(process.resourcesPath, "server") : path.join(__dirname, "..", "server");
}

function getConfigPath() {
  return path.join(app.getPath("userData"), "config", ".env");
}

function prepareUserConfig() {
  if (!app.isPackaged) {
    const developmentConfig = path.join(getServerDirectory(), ".env");
    if (fs.existsSync(developmentConfig)) return developmentConfig;
  }
  const configPath = getConfigPath();
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  if (!fs.existsSync(configPath)) {
    const template = path.join(getServerDirectory(), ".env.example");
    if (fs.existsSync(template)) fs.copyFileSync(template, configPath);
  }
  return configPath;
}

async function serverIsReady() {
  try {
    const response = await fetch(API_URL + "/api/browser/status", {
      headers: { "X-Oracle-API-Token": apiToken },
      signal: AbortSignal.timeout(1200)
    });
    return response.ok;
  } catch { return false; }
}

function startServer() {
  const serverDirectory = getServerDirectory();
  const entry = path.join(serverDirectory, "src", "index.js");
  if (!fs.existsSync(entry)) {
    mainWindow?.webContents.send("server:status", { ready: false, message: "Não encontrei o backend. Confira a pasta server." });
    return;
  }
  const configPath = prepareUserConfig();
  serverProcess = spawn(process.execPath, [entry], {
    cwd: serverDirectory,
    windowsHide: true,
    stdio: "ignore",
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      DOTENV_CONFIG_PATH: configPath,
      PLAYWRIGHT_BROWSERS_PATH: path.join(serverDirectory, ".playwright-browsers"),
      ORACLE_LOCAL_API_TOKEN: apiToken,
      HOST: "127.0.0.1"
    }
  });
  serverProcess.on("error", () => mainWindow?.webContents.send("server:status", {
    ready: false, message: "Não foi possível iniciar o backend integrado."
  }));
  serverProcess.on("exit", (code) => {
    if (!quitting && code !== 0) mainWindow?.webContents.send("server:status", {
      ready: false, message: "O backend foi encerrado. Confira a configuração em Dados do aplicativo."
    });
  });
}

async function ensureServer() {
  if (await serverIsReady()) return true;
  startServer();
  const maxAttempts = 24;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (await serverIsReady()) {
      mainWindow?.webContents.send("server:status", { ready: true, message: "Servidor conectado" });
      return true;
    }
  }
  mainWindow?.webContents.send("server:status", {
    ready: false,
    message: app.isPackaged ? "Servidor indisponível. Confira o arquivo de configuração em Dados do aplicativo." : "Servidor local indisponível. Confira as dependências e server/.env."
  });
  return false;
}

function assertTrustedRenderer(event) {
  if (!mainWindow || event.sender !== mainWindow.webContents
    || event.senderFrame?.url !== mainWindow.webContents.getURL()) {
    throw new Error("Origem IPC não autorizada.");
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 460, height: 780, minWidth: 380, minHeight: 580, show: false,
    frame: false, resizable: true, alwaysOnTop: true, autoHideMenuBar: true,
    backgroundColor: "#090b10", title: "Oracle Quiz Assistant",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      webSecurity: true, allowRunningInsecureContent: false, webviewTag: false
    }
  });
  mainWindow.setAlwaysOnTop(true, "floating");
  mainWindow.setContentProtection(true);
  mainWindow.loadFile(path.join(__dirname, "index.html"));
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    if (targetUrl !== RENDERER_URL) event.preventDefault();
  });
  mainWindow.on("closed", () => { mainWindow = null; });
}

ipcMain.handle("api:request", async (event, request = {}) => {
  assertTrustedRenderer(event);
  const { path: apiPath, method = "GET", body } = request;
  if (!["/api/analyze/models", "/api/analyze"].includes(apiPath)
    || !["GET", "POST"].includes(method)
    || (apiPath === "/api/analyze/models" && method !== "GET")
    || (apiPath === "/api/analyze" && method !== "POST")) {
    throw new Error("Operação de API não autorizada.");
  }
  const serializedBody = body === undefined ? undefined : JSON.stringify(body);
  if (serializedBody !== undefined && Buffer.byteLength(serializedBody) > 5 * 1024 * 1024) {
    throw new Error("O corpo da solicitação excede o limite permitido.");
  }
  const response = await fetch(new URL(apiPath, API_URL), {
    method,
    headers: {
      "X-Oracle-API-Token": apiToken,
      ...(body === undefined ? {} : { "Content-Type": "application/json" })
    },
    ...(serializedBody === undefined ? {} : { body: serializedBody }),
    signal: AbortSignal.timeout(65_000)
  });
  const data = await response.json().catch(() => ({ error: "Resposta inválida do servidor." }));
  return { ok: response.ok, status: response.status, data };
});

ipcMain.handle("capture:list-sources", async (event) => {
  assertTrustedRenderer(event);
  const sources = await desktopCapturer.getSources({
    types: ["screen", "window"], thumbnailSize: { width: 320, height: 180 }, fetchWindowIcons: true
  });
  return sources.filter((source) => !source.name.toLowerCase().includes("oracle quiz assistant"))
    .map((source) => ({ id: source.id, name: source.name, thumbnail: source.thumbnail.toDataURL() }));
});
ipcMain.handle("capture:select-source", async (event, sourceId) => {
  assertTrustedRenderer(event);
  if (typeof sourceId !== "string" || !sourceId) throw new Error("Selecione uma janela ou monitor.");
  const sources = await desktopCapturer.getSources({ types: ["screen", "window"], thumbnailSize: { width: 80, height: 45 } });
  const source = sources.find((item) => item.id === sourceId);
  if (!source) throw new Error("A fonte escolhida não está mais disponível.");
  selectedCaptureSource = source;
  return { selected: true, name: source.name };
});
ipcMain.handle("window:minimize", (event) => { assertTrustedRenderer(event); mainWindow?.minimize(); });
ipcMain.handle("window:close", (event) => { assertTrustedRenderer(event); mainWindow?.close(); });

app.whenReady().then(async () => {
  session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
    if (!selectedCaptureSource) return callback({});
    callback({ video: selectedCaptureSource });
  });
  createWindow();
  await ensureServer();
});
app.on("before-quit", () => {
  quitting = true;
  if (serverProcess && !serverProcess.killed) serverProcess.kill();
});
app.on("window-all-closed", () => app.quit());
