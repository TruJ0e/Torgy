import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const targetIndex = process.argv.indexOf('--target');
const target = targetIndex >= 0 ? process.argv[targetIndex + 1] : '';
if (targetIndex >= 0 && !target) throw new Error('--target requires a Rust target triple.');

const releaseDir = path.resolve(root, 'src-tauri', 'target', ...(target ? [target] : []), 'release');
const agentExe = path.join(releaseDir, 'trucalenzer-machine-agent.exe');
if (!fs.existsSync(agentExe)) throw new Error(`Machine-agent binary not found: ${agentExe}`);

const outDir = path.join(releaseDir, 'bundle', 'nsis');
fs.mkdirSync(outDir, { recursive: true });
const script = path.resolve(root, 'src-tauri', 'windows', 'machine-agent.nsi');
const nsisPath = (value) => process.platform === 'win32' ? path.resolve(value) : path.resolve(value).replaceAll('\\\\', '/');
const args = [
  '/WX',
  `-DVERSION=${pkg.version}`,
  `-DAGENT_EXE=${nsisPath(agentExe)}`,
  `-DOUT_DIR=${nsisPath(outDir)}`,
  nsisPath(script),
];

// Tauri's bundler caches its downloaded NSIS under
// %LOCALAPPDATA%\tauri\NSIS-<version> (older CLIs used plain NSIS), so
// search that cache recursively instead of hard-coding one folder name.
function findMakensisInTauriCache() {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) return [];
  const cache = path.join(process.env.LOCALAPPDATA, 'tauri');
  const found = [];
  const walk = (dir, depth) => {
    if (depth > 3) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isFile() && entry.name.toLowerCase() === 'makensis.exe') found.push(full);
      else if (entry.isDirectory()) walk(full, depth + 1);
    }
  };
  walk(cache, 0);
  // Prefer the shallowest match (the toolchain root over nested copies).
  return found.sort((a, b) => a.split(path.sep).length - b.split(path.sep).length);
}

const candidates = process.platform === 'win32'
  ? [
      process.env.NSIS_PATH && path.join(process.env.NSIS_PATH, 'makensis.exe'),
      ...findMakensisInTauriCache(),
      process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'NSIS', 'makensis.exe'),
      process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'NSIS', 'makensis.exe'),
      'makensis.exe',
      'makensis',
    ].filter(Boolean)
  : ['makensis'];
let lastError = null;
for (const command of candidates) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.error?.code === 'ENOENT') { lastError = result.error; continue; }
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
  const output = path.join(outDir, `TruCalenZer_Machine_Agent_${pkg.version}_x64-setup.exe`);
  if (!fs.existsSync(output)) throw new Error(`NSIS completed but the machine-agent installer was not found: ${output}`);
  console.log(`Built TruCalenZer Machine Agent installer: ${output}`);
  process.exit(0);
}
throw lastError ?? new Error('makensis was not found in PATH.');
