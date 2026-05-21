const fs = require('fs');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const outDir = path.join(__dirname, '..', 'website', 'releases');
const pkg = require('../package.json');
const ver = pkg.version;

if (!fs.existsSync(dist)) {
  console.error('No dist/ folder. Run: npm run dist');
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

const dmgs = fs.readdirSync(dist).filter((f) => f.endsWith('.dmg'));
if (dmgs.length === 0) {
  console.error('No .dmg files in dist/. Run: npm run dist');
  process.exit(1);
}

function dmgPriority(name) {
  if (name.startsWith('EspressoTerminal')) return 0;
  if (name.startsWith('Fiber')) return 1;
  return 2;
}

const scored = dmgs.map((name) => ({
  name,
  p: dmgPriority(name),
  mtime: fs.statSync(path.join(dist, name)).mtimeMs,
}));
scored.sort((a, b) => a.p - b.p || b.mtime - a.mtime);

const src = path.join(dist, scored[0].name);
console.log('Using dist artifact:', scored[0].name);
const primary = path.join(outDir, 'espresso-mac.dmg');
const versioned = path.join(outDir, `EspressoTerminal-${ver}-mac.dmg`);
const legacyAlias = path.join(outDir, 'EspressoTerminal-mac.dmg');

fs.copyFileSync(src, primary);
console.log('Wrote', primary);

function linkOrCopy(from, to, label) {
  try {
    fs.unlinkSync(to);
  } catch (_) {}
  try {
    fs.linkSync(from, to);
    console.log('Hard-linked', label);
  } catch (e) {
    fs.copyFileSync(src, to);
    console.log('Copied', label, '(hard link unavailable)');
  }
}

linkOrCopy(primary, versioned, versioned);
linkOrCopy(primary, legacyAlias, legacyAlias);
