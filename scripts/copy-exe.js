// Copies build outputs into release/:
//   Windows: Aime Markdown.exe          portable, no installer
//            Aime Markdown Setup.exe    per-user installer (with --installer)
//   macOS:   Aime Markdown.dmg          (with --installer)
//   Linux:   Aime Markdown.AppImage, aime-markdown.deb, aime-markdown.rpm (with --installer)
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const mb = (f) => `${(statSync(f).size / 1048576).toFixed(1)} MB`;

// Clear release/. A copy that is still running cannot be deleted, but Windows
// allows renaming it, so it is moved aside and removed by a later build.
mkdirSync('release', { recursive: true });
for (const f of readdirSync('release')) {
  const p = join('release', f);
  try {
    rmSync(p, { recursive: true, force: true });
  } catch {
    if (/\(old\b/.test(f)) continue;
    const old = join('release', `${f.replace(/\.exe$/i, '')} (old ${Date.now()}, in use).exe`);
    renameSync(p, old);
    console.log(`   ${f} is running: renamed to ${old}`);
  }
}

const bundles = 'src-tauri/target/release/bundle';
const { version } = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'));
const installer = process.argv.includes('--installer');

// The newest file in a bundle folder for this version, copied to release/name.
function copyBundle(kind, test, name) {
  const dir = join(bundles, kind);
  const found = existsSync(dir) && readdirSync(dir).find((f) => f.includes(version) && test(f));
  if (!found) throw new Error(`${kind} bundle for ${version} not found in ${dir}`);
  const dst = join('release', name);
  copyFileSync(join(dir, found), dst);
  console.log(`=> ${dst} (${mb(dst)})`);
}

if (process.platform === 'win32') {
  const built = ['Aime Markdown.exe', 'markdown-viewer.exe']
    .map((n) => `src-tauri/target/release/${n}`)
    .find(existsSync);
  const exe = 'release/Aime Markdown.exe';
  copyFileSync(built, exe);
  console.log(`
=> ${exe} (${mb(exe)})`);
  if (installer) copyBundle('nsis', (f) => f.endsWith('_x64-setup.exe'), 'Aime Markdown Setup.exe');
} else if (process.platform === 'darwin') {
  if (!installer) throw new Error('On macOS, use npm run installer (the app is a .dmg).');
  copyBundle('dmg', (f) => f.endsWith('.dmg'), 'Aime Markdown.dmg');
} else {
  const built = ['aime-markdown', 'markdown-viewer'].map((n) => `src-tauri/target/release/${n}`).find(existsSync);
  copyFileSync(built, 'release/aime-markdown');
  console.log(`
=> release/aime-markdown (${mb('release/aime-markdown')})`);
  if (installer) {
    copyBundle('appimage', (f) => f.endsWith('.AppImage'), 'Aime Markdown.AppImage');
    copyBundle('deb', (f) => f.endsWith('.deb'), 'aime-markdown.deb');
    copyBundle('rpm', (f) => f.endsWith('.rpm'), 'aime-markdown.rpm');
  }
}
