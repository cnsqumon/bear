const fs = require('fs-extra');
const path = require('path');

async function validateFilePath(filePath) {
  const exists = await fs.pathExists(filePath);
  if (!exists) {
    return { valid: false, error: '文件不存在' };
  }
  const ext = path.extname(filePath).toLowerCase();
  if (ext !== '.pdf') {
    return { valid: false, error: '仅支持 PDF 文件' };
  }
  return { valid: true };
}

async function validateDirectory(dirPath) {
  const exists = await fs.pathExists(dirPath);
  if (!exists) {
    return { valid: false, error: '目录不存在' };
  }
  const stat = await fs.stat(dirPath);
  if (!stat.isDirectory()) {
    return { valid: false, error: '路径不是目录' };
  }
  try {
    await fs.access(dirPath, fs.constants.W_OK);
  } catch {
    return { valid: false, error: '目录不可写' };
  }
  return { valid: true };
}

module.exports = { validateFilePath, validateDirectory };
