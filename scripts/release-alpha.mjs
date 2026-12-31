import fs from 'node:fs';

const packagePath = new URL('../package.json', import.meta.url);
const lockPath = new URL('../package-lock.json', import.meta.url);
const pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
const match = pkg.version.match(/^(\d+\.\d+\.\d+)(?:-alpha\.(\d+))?$/);
if (!match) {
  throw new Error(`Cannot create an alpha from ${pkg.version}; expected a stable version or <version>-alpha.<number>.`);
}
const core = match[2]
  ? match[1]
  : (() => {
      const [major, minor, patch] = match[1].split('.').map(Number);
      return [major, minor, patch + 1].join('.');
    })();
const next = `${core}-alpha.${match[2] ? Number(match[2]) + 1 : 1}`;
pkg.version = next;
lock.version = next;
lock.packages[''].version = next;
fs.writeFileSync(packagePath, JSON.stringify(pkg, null, 2) + '\n');
fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
