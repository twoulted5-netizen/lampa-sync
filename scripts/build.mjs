import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const root = process.cwd();
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = packageJson.version;
const pluginName = process.env.LAMPA_SYNC_PLUGIN_NAME || 'Lampa Sync';
const debugBuild = process.env.LAMPA_SYNC_DEBUG === '1';
const outputPath = path.resolve(root, process.env.LAMPA_SYNC_OUTPUT || 'dist/Lampa-Sync.js');
if (!outputPath.startsWith(root + path.sep)) throw new Error('Build output must stay inside the repository');
if (typeof version !== 'string' || !version.trim()) {
  throw new Error('package.json must contain a non-empty version');
}

const banner = `/*
 * @name ${pluginName}
 * @description Lampa client integration for Simkl AUTH V2, playback scrobbling and Watchlist synchronization.
 * @version ${version}
 */`;

await build({
  entryPoints: [path.join(root, 'src/index.js')],
  bundle: true,
  format: 'iife',
  target: 'es2019',
  outfile: outputPath,
  banner: { js: banner },
  define: { __LAMPA_SYNC_DEBUG__: JSON.stringify(debugBuild) },
  legalComments: 'none'
});

console.log(`Built ${pluginName} ${version} (debug=${debugBuild}) -> ${path.relative(root, outputPath)}`);
