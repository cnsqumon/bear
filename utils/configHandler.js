const path = require('path');
const fse = require('fs-extra');
const { app } = require('electron');

const CONFIG_FILENAME = 'user.config.json';

const ALL_REIMBURSEMENT_TYPES = [
  '采购费', '通讯费', '团建费', '交通费', '差旅费',
  '招待费', '快递费', '服务费', '推广费', '其他',
];

const DEFAULT_CONFIG = {
  provider: 'tencent',
  secretId: '',
  secretKey: '',
  autoOcr: false,
  name: '',
  reimbursementTypes: [...ALL_REIMBURSEMENT_TYPES],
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

module.exports = { loadConfig, saveConfig, isConfigured, DEFAULT_CONFIG, ALL_REIMBURSEMENT_TYPES };
