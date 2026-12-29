import test from 'node:test';
import assert from 'node:assert/strict';
import { checkImportGraph } from '../scripts/check-import-boundaries.mjs';

test('the production import graph obeys layer direction and has no cycles', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const sources = {};
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const file = `${directory}/${entry.name}`;
      if (entry.isDirectory()) await walk(file);
      else if (entry.name.endsWith('.js')) sources[file.replaceAll('\\\\', '/').replace(/^.*\\/src\\//, 'src/')] = await readFile(file, 'utf8');
    }
  }
  const { fileURLToPath } = await import('node:url');
  await walk(fileURLToPath(new URL('../src/', import.meta.url)));
  const result = checkImportGraph(sources);
  assert.equal(result.ok, true, result.errors.join('\n'));
});

test('boundary checker rejects a forbidden edge', () => {
  const result = checkImportGraph({
    'src/ui/a.js': "import '../runtime/b.js';",
    'src/runtime/b.js': ''
  });
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /Forbidden import edge/);
});

test('boundary checker rejects an import cycle', () => {
  const result = checkImportGraph({
    'src/runtime/a.js': "import './b.js';",
    'src/runtime/b.js': "import './a.js';"
  });
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /Import cycle/);
});

test('boundary checker rejects unresolved local imports', () => {
  const result = checkImportGraph({ 'src/runtime/a.js': "import './missing.js';" });
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /Unresolved local import/);
});