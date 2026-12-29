import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const LAYERS = new Map([
  ['runtime', 'runtime'],
  ['sync', 'sync'],
  ['features', 'features'],
  ['providers', 'providers'],
  ['lampa', 'lampa'],
  ['ui', 'ui'],
  ['infrastructure', 'infrastructure'],
  ['shared', 'shared'],
  ['playback', 'playback'],
  ['index.js', 'runtime'],
  ['version.js', 'shared']
]);

const ALLOWED = {
  runtime: new Set(['runtime', 'sync', 'features', 'providers', 'lampa', 'ui', 'infrastructure', 'shared', 'playback']),
  sync: new Set(['sync', 'providers', 'shared']),
  features: new Set(['features', 'sync', 'providers', 'lampa', 'shared', 'playback']),
  providers: new Set(['providers', 'infrastructure', 'shared']),
  lampa: new Set(['lampa', 'shared']),
  ui: new Set(['ui', 'shared']),
  infrastructure: new Set(['infrastructure', 'shared']),
  shared: new Set(['shared']),
  playback: new Set(['playback', 'shared'])
};

function layerOf(file) {
  const normalized = file.replaceAll('\\', '/');
  const relative = normalized.startsWith('src/') ? normalized.slice(4) : normalized;
  if (relative === 'version.js') return 'shared';
  return LAYERS.get(relative.split('/')[0]) || null;
}

function parseImports(source) {
  const imports = [];
  const pattern = /\b(?:import\s+(?:[^'";]+?\s+from\s+)?|export\s+[^'";]+?\s+from\s+|import\s*\()(['"])([^'"\n]+)\1/g;
  for (const match of source.matchAll(pattern)) imports.push(match[2]);
  return imports;
}

function resolveImport(from, specifier, files) {
  if (!specifier.startsWith('.')) return null;
  const candidate = path.normalize(path.join(path.dirname(from), specifier));
  if (path.extname(candidate) && path.extname(candidate) !== '.js') return null;
  const choices = [candidate, candidate + '.js', path.join(candidate, 'index.js')];
  return choices.find((choice) => files.has(choice)) || candidate + '.js';
}

export function checkImportGraph(fileSources) {
  const files = new Map(Object.entries(fileSources).map(([file, source]) => [path.normalize(file), source]));
  const graph = new Map([...files.keys()].map((file) => [file, []]));
  const errors = [];

  for (const [file, source] of files) {
    const fromLayer = layerOf(file);
    if (!fromLayer) errors.push(`Unknown layer for ${file}`);
    for (const specifier of parseImports(source)) {
      const target = resolveImport(file, specifier, files);
      if (!target) continue;
      if (!files.has(target)) {
        errors.push(`Unresolved local import: ${file} -> ${specifier}`);
        continue;
      }
      graph.get(file).push(target);
      const toLayer = layerOf(target);
      if (!toLayer || !ALLOWED[fromLayer]?.has(toLayer)) {
        errors.push(`Forbidden import edge: ${file} (${fromLayer}) -> ${target} (${toLayer || 'unknown'})`);
      }
    }
  }

  const visiting = new Set();
  const visited = new Set();
  const stack = [];
  function visit(file) {
    if (visiting.has(file)) {
      const start = stack.indexOf(file);
      errors.push(`Import cycle: ${[...stack.slice(start), file].join(' -> ')}`);
      return;
    }
    if (visited.has(file)) return;
    visiting.add(file);
    stack.push(file);
    for (const target of graph.get(file) || []) visit(target);
    stack.pop();
    visiting.delete(file);
    visited.add(file);
  }
  for (const file of graph.keys()) visit(file);

  return { ok: errors.length === 0, errors, graph };
}

function readSourceTree() {
  const sources = {};
  function walk(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) sources[path.relative(ROOT, full)] = fs.readFileSync(full, 'utf8');
    }
  }
  walk(path.join(ROOT, 'src'));
  return sources;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = checkImportGraph(readSourceTree());
  if (!result.ok) {
    console.error(result.errors.join('\n'));
    process.exitCode = 1;
  } else console.log(`Import boundaries OK (${result.graph.size} modules)`);
}