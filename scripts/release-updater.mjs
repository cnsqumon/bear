import { readFileSync, statSync, writeFileSync } from 'node:fs';

function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

const tag = requireEnv('GITHUB_REF_NAME');
if (!/^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(tag)) {
  throw new Error(`Expected a stable release tag (vX.Y.Z), got ${tag}`);
}
const version = tag.slice(1);
const releases = `${requireEnv('GITHUB_SERVER_URL')}/${requireEnv('GITHUB_REPOSITORY')}/releases`;
const pubkey = requireEnv('TAURI_UPDATER_PUBLIC_KEY');

// Tauri wraps the minisign text (comment, signature/key, signed comment) in base64.
const minisignLines = (text) => Buffer.from(text, 'base64').toString('utf8').split(/\r?\n/);
const keyId = (line) => Buffer.from(line ?? '', 'base64').subarray(2, 10);
const publicKeyId = keyId(minisignLines(pubkey)[1]);
if (publicKeyId.length !== 8) throw new Error('Invalid TAURI_UPDATER_PUBLIC_KEY');

if (process.argv[2] === 'configure') {
  const path = 'src-tauri/tauri.conf.json';
  const config = JSON.parse(readFileSync(path, 'utf8'));
  if (config.version !== version) throw new Error('Tauri version does not match the release tag');
  config.bundle.createUpdaterArtifacts = true;
  config.plugins.updater = {
    pubkey,
    endpoints: [`${releases}/latest/download/latest.json`],
    requireSignedVersion: true,
  };
  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`);
} else if (process.argv[2] === 'manifest') {
  const packages = [
    ['darwin-aarch64', 'bear-mac', `Bear_${version}_aarch64.app.tar.gz`],
    ['darwin-x86_64', 'bear-mac-intel', `Bear_${version}_x64.app.tar.gz`],
    ['windows-x86_64', 'bear-windows', `Bear_${version}_x64-setup.exe`],
  ];
  const platforms = Object.fromEntries(packages.map(([target, directory, asset]) => {
    const path = `artifacts/${directory}/${asset}`;
    if (!statSync(path).size) throw new Error(`Empty update package: ${path}`);
    const signature = readFileSync(`${path}.sig`, 'utf8').trim();
    const [, signatureLine, comment] = minisignLines(signature);
    if (!keyId(signatureLine).equals(publicKeyId) || !comment?.split('\t').includes(`version:${version}`)) {
      throw new Error(`Updater signature key or version mismatch: ${path}.sig`);
    }
    return [target, { signature, url: `${releases}/download/${tag}/${asset}` }];
  }));
  writeFileSync('artifacts/latest.json', `${JSON.stringify({ version, platforms }, null, 2)}\n`);
} else {
  throw new Error('Usage: node scripts/release-updater.mjs <configure|manifest>');
}
