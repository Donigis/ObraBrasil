const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('obraMasterDesktop', {
  isElectron: true,
  platform: process.platform,
  exportPdf: () => ipcRenderer.invoke('export-pdf')
});