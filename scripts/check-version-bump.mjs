import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { compareSemver } from './semver.mjs';

const baseRef = process.argv[2];
if (!baseRef) throw new Error('Usage: node scripts/check-version-bump.mjs <base-ref>');

const packageJson = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const currentVersion = packageJson.version;
const basePackage = JSON.parse(execFileSync('git', ['show', baseRef + ':package.json'], { encoding: 'utf8' }));
const baseVersion = basePackage.version;
const isProductionPromotion = baseRef === 'main' || baseRef.endsWith('/main');
if (isProductionPromotion && !/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/.test(currentVersion)) {
  throw new Error('A pull request into main must set a stable production version (X.Y.Z); got ' + currentVersion + '.');
}
const changedFiles = execFileSync('git', ['diff', '--name-only', baseRef + '...HEAD'], { encoding: 'utf8' })
  .split(/\r?\n/)
  .filter(Boolean);

// CI-only version validation does not change the installable plugin bundle.
const releasePaths = /^(src\/|scripts\/(?!check-version-bump\.mjs$)|dist\/|package\.json$|package-lock\.json$)/;
const requiresVersionBump = changedFiles.some((file) => releasePaths.test(file));

if (!requiresVersionBump) {
  console.log('No plugin/build/deployment files changed; version bump is not required.');
  process.exit(0);
}

if (compareSemver(currentVersion, baseVersion) <= 0) {
  const nextVersionInstruction = isProductionPromotion
    ? 'Set the next stable X.Y.Z version for the production promotion.'
    : 'Run npm run release:alpha once in this PR, then commit package.json and package-lock.json.';
  throw new Error([
    'Plugin changes require a version greater than ' + baseVersion + ' (PR currently has ' + currentVersion + ').',
    nextVersionInstruction
  ].join('\n'));
}

console.log('Verified release version bump: ' + baseVersion + ' -> ' + currentVersion);
