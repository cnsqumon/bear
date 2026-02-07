const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const { allocate } = require('../utils/allocationHandler');
const { createZipExport } = require('../utils/zipHandler');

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

  const isDev = process.env.NODE_ENV === 'development';
  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'out', 'index.html'));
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
