import fs from 'node:fs';
import path from 'node:path';
import { LAMPA_SYNC_VERSION } from '../src/version.js';

const root = process.cwd();
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const bundlePath = path.join(root, 'dist/Lampa-Sync.js');
const bundle = fs.readFileSync(bundlePath, 'utf8');

const version = packageJson.version;
if (version !== LAMPA_SYNC_VERSION) {
  throw new Error(`package.json version ${version} differs from Runtime version ${LAMPA_SYNC_VERSION}`);
}

const header = bundle.match(/^\/\*([\s\S]*?)\*\//);
if (!header) throw new Error('Lampa plugin metadata header is missing from the bundle');

for (const [field, expected] of [
  ['name', 'Lampa Sync'],
  ['description', 'Lampa playback scrobbling and optional new-show Watching for Simkl AUTH V2.'],
  ['version', version]
]) {
  const value = header[1].match(new RegExp('@' + field + '\\s+([^\\r\\n*]+)'));
  if (!value || value[1].trim() !== expected) {
    throw new Error(`Bundle @${field} metadata does not match: expected "${expected}"`);
  }
}

if (!bundle.includes(`version: LAMPA_SYNC_VERSION`) && !bundle.includes(version)) {
  throw new Error('Runtime version is missing from the bundled JavaScript');
}

if (!bundle.includes('setInstalledPluginName(Lampa)')) {
  throw new Error('Lampa Extensions display-name registration is missing from the bundle');
}

if (!bundle.includes('lampa_sync_auto_add_show_watching') ||
    !bundle.includes('/sync/add-to-list')) {
  throw new Error('Optional auto-Watching feature is missing from the production bundle');
}

console.log(`Verified Lampa Sync ${version}: package.json, Runtime, Simkl app-version and plugin metadata agree.`);
