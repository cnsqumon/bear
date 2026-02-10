const path = require('path');
const { spawn } = require('child_process');
const { app } = require('electron');
const fs = require('fs');
const readline = require('readline');

const OCR_TIMEOUT_MS = 15000;

// Persistent OCR service process
let serviceProcess = null;
let serviceRL = null;
let serviceReady = false;
let pendingRequests = [];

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
    return { command: bridgePath, args: ['--service'] };
  }
  // Dev mode: prefer .venv Python if available
  const venvPython = path.join(__dirname, '..', '.venv', 'bin', 'python3');
  if (fs.existsSync(venvPython)) {
    return { command: venvPython, args: [bridgePath, '--service'] };
  }
  return { command: 'python3', args: [bridgePath, '--service'] };
}

function startService() {
  if (serviceProcess) return;

  const bridgePath = getOcrBridgePath();
  if (!fs.existsSync(bridgePath)) {
    console.error('[OCR] Bridge not found:', bridgePath);
    return;
  }

  const { command, args } = getOcrCommand();
  console.log('[OCR] Starting service:', command, args.join(' '));

  serviceProcess = spawn(command, args, {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
  });

  serviceRL = readline.createInterface({ input: serviceProcess.stdout });

  serviceRL.on('line', (line) => {
    let data;
    try {
      data = JSON.parse(line);
    } catch (e) {
      console.log('[OCR stdout]', line);
      return;
    }

    // Handle ready signal
    if (data.status === 'ready') {
      serviceReady = true;
      console.log('[OCR] Service ready');
      return;
    }

    // Resolve the oldest pending request
    if (pendingRequests.length > 0) {
      const { resolve, timer } = pendingRequests.shift();
      clearTimeout(timer);
      resolve(data);
    }
  });

  serviceProcess.stderr.on('data', (chunk) => {
    console.log('[OCR stderr]', chunk.toString().trim());
  });

  serviceProcess.on('exit', (code) => {
    console.log('[OCR] Service exited with code', code);
    serviceProcess = null;
    serviceRL = null;
    serviceReady = false;
    // Reject all pending requests
    while (pendingRequests.length > 0) {
      const { reject, timer } = pendingRequests.shift();
      clearTimeout(timer);
      reject(new Error('OCR 服务进程意外退出'));
    }
  });

  serviceProcess.on('error', (err) => {
    console.error('[OCR] Service error:', err.message);
    serviceProcess = null;
    serviceRL = null;
    serviceReady = false;
  });
}

function stopService() {
  if (serviceProcess) {
    try {
      serviceProcess.stdin.write('EXIT\n');
      serviceProcess.stdin.end();
    } catch (e) {
      // ignore
    }
    serviceProcess = null;
    serviceRL = null;
    serviceReady = false;
  }
}

function waitForReady() {
  if (serviceReady) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('OCR 服务启动超时'));
    }, OCR_TIMEOUT_MS);

    const check = setInterval(() => {
      if (serviceReady) {
        clearInterval(check);
        clearTimeout(timeout);
        resolve();
      }
      if (!serviceProcess) {
        clearInterval(check);
        clearTimeout(timeout);
        reject(new Error('OCR 服务启动失败'));
      }
    }, 50);
  });
}

async function recognize(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`文件读取失败: ${filePath}`);
  }

  // Start service if not running
  if (!serviceProcess) {
    startService();
  }

  await waitForReady();

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      // Remove from pending
      const idx = pendingRequests.findIndex((r) => r.timer === timer);
      if (idx !== -1) pendingRequests.splice(idx, 1);
      reject(new Error('OCR 识别超时'));
    }, OCR_TIMEOUT_MS);

    pendingRequests.push({
      resolve: (data) => {
        if (data.ok === false) {
          resolve({ invoiceContent: null, invoiceAmount: null });
          return;
        }
        resolve({
          invoiceContent: data.invoiceContent || null,
          invoiceAmount: data.invoiceAmount !== undefined ? data.invoiceAmount : null,
        });
      },
      reject,
      timer,
    });

    try {
      serviceProcess.stdin.write(filePath + '\n');
    } catch (e) {
      clearTimeout(timer);
      pendingRequests.pop();
      reject(new Error(`OCR 请求发送失败: ${e.message}`));
    }
  });
}

module.exports = { recognize, startService, stopService };
