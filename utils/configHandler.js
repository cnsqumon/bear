const path = require('path');
const fse = require('fs-extra');
const { app } = require('electron');

const CONFIG_FILENAME = 'user.config.json';

const DEFAULT_CONFIG = {
  provider: 'tencent',
  secretId: '',
  secretKey: '',
  autoOcr: false,
};

function getConfigPath() {
  return path.join(app.getPath('userData'), CONFIG_FILENAME);
}

async function loadConfig() {
  const configPath = getConfigPath();
  try {
    const exists = await fse.pathExists(configPath);
    if (!exists) {
      return { ...DEFAULT_CONFIG };
    }
    const config = await fse.readJson(configPath);
    return { ...DEFAULT_CONFIG, ...config };
  } catch (error) {
    return { ...DEFAULT_CONFIG };
  }
}

async function saveConfig(config) {
  const configPath = getConfigPath();
  await fse.ensureDir(path.dirname(configPath));
  await fse.writeJson(configPath, config, { spaces: 2 });
}

function isConfigured(config) {
  return config.secretId && config.secretId.trim() !== '' &&
         config.secretKey && config.secretKey.trim() !== '';
}

module.exports = { loadConfig, saveConfig, isConfigured, DEFAULT_CONFIG };
