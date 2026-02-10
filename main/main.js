const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const { allocate } = require('../utils/allocationHandler');
const { createZipExport } = require('../utils/zipHandler');
const { loadConfig, saveConfig } = require('../utils/configHandler');
const { recognize, startService, stopService } = require('../utils/ocrHandler');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: path.join(__dirname, '..', 'asserts', 'icons', 'bear-icon.ico'),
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
  startService();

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

app.on('will-quit', () => {
  stopService();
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

ipcMain.handle('export-zip', async (_event, { outputDir, invoices, totalInvoiceAmount, totalReimbursement, name, reimbursementType }) => {
  try {
    const result = await createZipExport({
      outputDir,
      invoices,
      totalInvoiceAmount,
      totalReimbursement,
      name,
      reimbursementType,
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
    await saveConfig(config);
    return { success: true };
  } catch (error) {
    return { success: false, error: '保存配置失败' };
  }
});

ipcMain.handle('ocr-recognize', async (_event, filePath) => {
  try {
    const result = await recognize(filePath);
    return { success: true, data: result };
  } catch (error) {
    return { success: false, error: error.message };
  }
});
