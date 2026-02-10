const path = require('path');
const { execFile } = require('child_process');
const { app } = require('electron');
const fs = require('fs');

const OCR_TIMEOUT_MS = 30000;

function getOcrBridgePath() {
  const isPackaged = app.isPackaged;
  if (isPackaged) {
    const exeName = process.platform === 'win32' ? 'ocr_bridge.exe' : 'ocr_bridge';
    return path.join(process.resourcesPath, exeName);
  }
  return path.join(__dirname, '..', 'scripts', 'ocr_bridge.py');
}

function getOcrCommand() {
  const bridgePath = getOcrBridgePath();
  if (app.isPackaged) {
    return { command: bridgePath, args: [] };
  }
  // Dev mode: prefer .venv Python if available
  const venvPython = path.join(__dirname, '..', '.venv', 'bin', 'python3');
  if (fs.existsSync(venvPython)) {
    return { command: venvPython, args: [bridgePath] };
  }
  return { command: 'python3', args: [bridgePath] };
}

async function recognize(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`文件读取失败: ${filePath}`);
  }

  const { command, args } = getOcrCommand();
  const fullArgs = [...args, filePath];

  if (!app.isPackaged) {
    // Dev mode: check bridge script exists
    const bridgePath = getOcrBridgePath();
    if (!fs.existsSync(bridgePath)) {
      throw new Error('OCR 引擎不可用：bridge 脚本缺失');
    }
  } else {
    // Prod mode: check executable exists
    const bridgePath = getOcrBridgePath();
    if (!fs.existsSync(bridgePath)) {
      throw new Error('OCR 引擎不可用：可执行文件缺失');
    }
  }

  return new Promise((resolve, reject) => {
    execFile(command, fullArgs, { timeout: OCR_TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024, encoding: 'utf-8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }, (error, stdout, stderr) => {
      if (stderr) {
        console.log('[OCR stderr]', stderr);
      }

      if (error) {
        if (error.killed) {
          reject(new Error('OCR 识别超时'));
          return;
        }
        reject(new Error(`OCR 识别失败: ${error.message}`));
        return;
      }

      try {
        const result = JSON.parse(stdout.trim());
        resolve({
          invoiceContent: result.invoiceContent || null,
          invoiceAmount: result.invoiceAmount !== undefined ? result.invoiceAmount : null,
        });
      } catch (parseErr) {
        console.log('[OCR stdout]', stdout);
        resolve({ invoiceContent: null, invoiceAmount: null });
      }
    });
  });
}

module.exports = { recognize };
