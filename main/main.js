const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const { allocate } = require('../utils/allocationHandler');
const { createZipExport } = require('../utils/zipHandler');
const { loadConfig, saveConfig, isConfigured } = require('../utils/configHandler');
const { recognize } = require('../utils/ocrHandler');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  const isDev = !app.isPackaged;
  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(app.getAppPath(), 'out', 'index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('select-files', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'PDF 文件', extensions: ['pdf'] }],
  });
  if (result.canceled) {
    return [];
  }
  return result.filePaths;
});

ipcMain.handle('select-directory', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
  });
  if (result.canceled) {
    return null;
  }
  return result.filePaths[0];
});

ipcMain.handle('open-file', async (_event, filePath) => {
  await shell.openPath(filePath);
});

ipcMain.handle('allocate', async (_event, { targetAmount, invoices }) => {
  try {
    const result = allocate(targetAmount, invoices);
    return { success: true, data: result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('export-zip', async (_event, { outputDir, invoices, totalInvoiceAmount, totalReimbursement }) => {
  try {
    const result = await createZipExport({
      outputDir,
      invoices,
      totalInvoiceAmount,
      totalReimbursement,
    });
    return { success: true, data: result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('ocr-config-load', async () => {
  try {
    const config = await loadConfig();
    return { success: true, data: config };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('ocr-config-save', async (_event, config) => {
  try {
    if (!config.secretId || config.secretId.trim() === '' ||
        !config.secretKey || config.secretKey.trim() === '') {
      return { success: false, error: '请填写完整的密钥信息' };
    }
    await saveConfig(config);
    return { success: true };
  } catch (error) {
    return { success: false, error: '保存配置失败' };
  }
});

ipcMain.handle('ocr-recognize', async (_event, filePath) => {
  try {
    const config = await loadConfig();
    if (!isConfigured(config)) {
      return { success: false, error: 'OCR 服务未配置，请先前往设置页面配置' };
    }
    const result = await recognize(filePath, config.secretId, config.secretKey);
    return { success: true, data: result };
  } catch (error) {
    if (error.code && error.code.includes('AuthFailure')) {
      return { success: false, error: 'OCR 服务认证失败，请检查密钥配置' };
    }
    return { success: false, error: 'OCR 识别失败: ' + error.message };
  }
});
