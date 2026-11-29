const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("oracleDesktop", {
  listCaptureSources: () => ipcRenderer.invoke("capture:list-sources"),
  selectCaptureSource: (sourceId) => ipcRenderer.invoke("capture:select-source", sourceId),
  apiRequest: (request) => ipcRenderer.invoke("api:request", request),
  minimize: () => ipcRenderer.invoke("window:minimize"),
  close: () => ipcRenderer.invoke("window:close"),
  onServerStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on("server:status", listener);
    return () => ipcRenderer.removeListener("server:status", listener);
  }
});
