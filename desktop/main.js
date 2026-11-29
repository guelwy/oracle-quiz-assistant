const { app, BrowserWindow, desktopCapturer, ipcMain, session } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");

const API_URL = "http://127.0.0.1:8787";
let mainWindow;
let serverProcess;
let selectedCaptureSource = null;
let quitting = false;

function getServerDirectory() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "server")
    : path.join(__dirname, "..", "server");
}

async function serverIsReady() {
  try {
    const response = await fetch(API_URL + "/health", { signal: AbortSignal.timeout(1200) });
    return response.ok;
  } catch {
    return false;
  }
}

function startServer() {
  const serverDirectory = getServerDirectory();
  const entry = path.join(serverDirectory, "src", "index.js");
  if (!fs.existsSync(entry)) {
    mainWindow?.webContents.send("server:status", {
      ready: false,
      message: "Não encontrei o backend. Confira a pasta server."
    });
    return;
  }

  const nodeCommand = process.platform === "win32" ? "node.exe" : "node";
  serverProcess = spawn(nodeCommand, [entry], {
    cwd: serverDirectory,
    windowsHide: true,
    stdio: "ignore",
    env: { ...process.env, HOST: "127.0.0.1" }
  });

  serverProcess.on("error", () => {
    mainWindow?.webContents.send("server:status", {
      ready: false,
      message: "Não foi possível iniciar o Node.js. Instale o Node.js 20+ e as dependências do servidor."
    });
  });

  serverProcess.on("exit", (code) => {
    if (!quitting && code !== 0) {
      mainWindow?.webContents.send("server:status", {
        ready: false,
        message: "O backend foi encerrado. Verifique a configuração em server/.env."
      });
    }
  });
}

async function ensureServer() {
  if (await serverIsReady()) return true;

  // In development, the root "npm run dev" command owns the backend.
  // Wait for it instead of spawning a second server and racing for port 8787.
  if (app.isPackaged) {
    startServer();
  }

  const maxAttempts = app.isPackaged ? 24 : 60;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (await serverIsReady()) {
      mainWindow?.webContents.send("server:status", { ready: true, message: "Servidor conectado" });
      return true;
    }
  }

  mainWindow?.webContents.send("server:status", {
    ready: false,
    message: app.isPackaged
      ? "Servidor indisponível. Confira Node.js, dependências e server/.env."
      : "Servidor de desenvolvimento indisponível. Inicie o projeto com npm run dev."
  });
  return false;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 460,
    height: 780,
    minWidth: 380,
    minHeight: 580,
    show: false,
    frame: false,
    resizable: true,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    backgroundColor: "#090b10",
    title: "Oracle Quiz Assistant",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.setAlwaysOnTop(true, "floating");
  mainWindow.setContentProtection(true);
  mainWindow.loadFile(path.join(__dirname, "index.html"));
  mainWindow.once("ready-to-show", () => mainWindow.show());

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    if (!targetUrl.startsWith("file://")) event.preventDefault();
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

ipcMain.handle("capture:list-sources", async () => {
  const sources = await desktopCapturer.getSources({
    types: ["screen", "window"],
    thumbnailSize: { width: 320, height: 180 },
    fetchWindowIcons: true
  });

  return sources
    .filter((source) => !source.name.toLowerCase().includes("oracle quiz assistant"))
    .map((source) => ({
    id: source.id,
    name: source.name,
    thumbnail: source.thumbnail.toDataURL()
  }));
});

ipcMain.handle("capture:select-source", async (_event, sourceId) => {
  if (typeof sourceId !== "string" || !sourceId) {
    throw new Error("Selecione uma janela ou monitor.");
  }

  const sources = await desktopCapturer.getSources({
    types: ["screen", "window"],
    thumbnailSize: { width: 80, height: 45 }
  });
  const source = sources.find((item) => item.id === sourceId);
  if (!source) throw new Error("A fonte escolhida não está mais disponível.");

  selectedCaptureSource = source;
  return { selected: true, name: source.name };
});

ipcMain.handle("window:minimize", () => mainWindow?.minimize());
ipcMain.handle("window:close", () => mainWindow?.close());

app.whenReady().then(async () => {
  session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
    if (!selectedCaptureSource) {
      callback({});
      return;
    }
    callback({ video: selectedCaptureSource });
  });

  createWindow();
  await ensureServer();
});

app.on("before-quit", () => {
  quitting = true;
  if (serverProcess && !serverProcess.killed) serverProcess.kill();
});

app.on("window-all-closed", () => {
  app.quit();
});
