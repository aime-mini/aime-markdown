// Bumps the patch version (1.0.3 -> 1.0.4) in every place that carries it.
// Runs before each build so every build has its own version.
import { readFileSync, writeFileSync } from 'node:fs';

const conf = 'src-tauri/tauri.conf.json';
const current = JSON.parse(readFileSync(conf, 'utf8')).version;
const [major, minor, patch] = current.split('.').map(Number);
const next = `${major}.${minor}.${patch + 1}`;

const replace = (file, pattern, value) => {
  const text = readFileSync(file, 'utf8');
  const updated = text.replace(pattern, value);
  if (updated === text) throw new Error(`version not found in ${file}`);
  writeFileSync(file, updated);
};

replace(conf, /"version": "[^"]+"/, `"version": "${next}"`);
replace('package.json', /"version": "[^"]+"/, `"version": "${next}"`);
replace('src-tauri/Cargo.toml', /^version = "[^"]+"/m, `version = "${next}"`);

console.log(`Version ${current} -> ${next}`);
