const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  selectFiles: () => ipcRenderer.invoke('select-files'),
  selectDirectory: () => ipcRenderer.invoke('select-directory'),
  openFile: (filePath) => ipcRenderer.invoke('open-file', filePath),
  allocate: (params) => ipcRenderer.invoke('allocate', params),
  exportZip: (params) => ipcRenderer.invoke('export-zip', params),
  ocrRecognize: (filePath) => ipcRenderer.invoke('ocr-recognize', filePath),
  loadOcrConfig: () => ipcRenderer.invoke('ocr-config-load'),
  saveOcrConfig: (config) => ipcRenderer.invoke('ocr-config-save', config),
});
