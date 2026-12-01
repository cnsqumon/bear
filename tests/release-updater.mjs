import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cwd = mkdtempSync(join(realpathSync(tmpdir()), 'bear-updater-test-'));
const script = fileURLToPath(new URL('../scripts/release-updater.mjs', import.meta.url));
const encode = (text) => Buffer.from(text).toString('base64');
const key = Buffer.alloc(42, 1).toString('base64');
const signature = (version, line = key) => encode(`untrusted comment: fixture\n${line}\ntrusted comment: timestamp:1\tversion:${version}\n`);
const pubkey = encode(`untrusted comment: fixture\n${key}\n`);
const env = {
  ...process.env,
  GITHUB_REF_NAME: 'v2.5.0',
  GITHUB_SERVER_URL: 'https://github.com',
  GITHUB_REPOSITORY: 'owner/bear',
  TAURI_UPDATER_PUBLIC_KEY: pubkey,
};
const run = (mode) => spawnSync(process.execPath, [script, mode], { cwd, env, encoding: 'utf8' });
const file = (path) => join(cwd, path);

try {
  mkdirSync(file('src-tauri'));
  writeFileSync(file('src-tauri/tauri.conf.json'), JSON.stringify({ version: '2.5.0', bundle: {}, plugins: {} }));
  const configured = run('configure');
  assert.equal(configured.status, 0, configured.stderr);
  const config = JSON.parse(readFileSync(file('src-tauri/tauri.conf.json')));
  assert.equal(config.bundle.createUpdaterArtifacts, true);
  assert.deepEqual(config.plugins.updater, {
    pubkey,
    endpoints: ['https://github.com/owner/bear/releases/latest/download/latest.json'],
    requireSignedVersion: true,
  });

  const packages = [
    ['darwin-aarch64', 'bear-mac', 'Bear_2.5.0_aarch64.app.tar.gz'],
    ['darwin-x86_64', 'bear-mac-intel', 'Bear_2.5.0_x64.app.tar.gz'],
    ['windows-x86_64', 'bear-windows', 'Bear_2.5.0_x64-setup.exe'],
  ];
  for (const [, dir, name] of packages) {
    mkdirSync(file(`artifacts/${dir}`), { recursive: true });
    writeFileSync(file(`artifacts/${dir}/${name}.sig`), signature('2.5.0'));
  }
  assert.notEqual(run('manifest').status, 0, 'Release must fail when any package is missing');
  for (const [, dir, name] of packages) writeFileSync(file(`artifacts/${dir}/${name}`), 'fixture');

  const windowsSignature = file('artifacts/bear-windows/Bear_2.5.0_x64-setup.exe.sig');
  writeFileSync(windowsSignature, signature('2.4.0'));
  assert.match(run('manifest').stderr, /signature key or version mismatch/);
  writeFileSync(windowsSignature, signature('2.5.0', Buffer.alloc(42, 2).toString('base64')));
  assert.match(run('manifest').stderr, /signature key or version mismatch/);
  writeFileSync(windowsSignature, signature('2.5.0'));

  const generated = run('manifest');
  assert.equal(generated.status, 0, generated.stderr);
  const manifest = JSON.parse(readFileSync(file('artifacts/latest.json')));
  assert.equal(manifest.version, '2.5.0');
  assert.deepEqual(manifest.platforms, Object.fromEntries(packages.map(([target, , name]) => [target, {
    url: `https://github.com/owner/bear/releases/download/v2.5.0/${name}`,
    signature: signature('2.5.0'),
  }])));
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
