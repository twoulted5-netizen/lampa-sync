import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { compareSemver } from './semver.mjs';

const baseRef = process.argv[2];
if (!baseRef) throw new Error('Usage: node scripts/check-version-bump.mjs <base-ref>');

const packageJson = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const currentVersion = packageJson.version;
const basePackage = JSON.parse(execFileSync('git', ['show', baseRef + ':package.json'], { encoding: 'utf8' }));
const baseVersion = basePackage.version;
const changedFiles = execFileSync('git', ['diff', '--name-only', baseRef + '...HEAD'], { encoding: 'utf8' })
  .split(/\r?\n/)
  .filter(Boolean);

const releasePaths = /^(src\/|scripts\/|dist\/|package\.json$|package-lock\.json$|\.github\/workflows\/deploy-pages\.yml$)/;
const requiresVersionBump = changedFiles.some((file) => releasePaths.test(file));

if (!requiresVersionBump) {
  console.log('No plugin/build/deployment files changed; version bump is not required.');
  process.exit(0);
}

if (compareSemver(currentVersion, baseVersion) <= 0) {
  throw new Error([
    'Plugin changes require a version greater than ' + baseVersion + ' (PR currently has ' + currentVersion + ').',
    'Run npm run release:alpha once in this PR, then commit package.json and package-lock.json.'
  ].join('\n'));
}

console.log('Verified release version bump: ' + baseVersion + ' -> ' + currentVersion);
