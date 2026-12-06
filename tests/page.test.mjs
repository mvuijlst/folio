// The page and the script say the same version (app.js pageInStep reloads a page that doesn't).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('every module the app imports is cached for offline use and refreshed with the rest', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const imported = [...app.matchAll(/^import .* from '\.\/([\w-]+\.js)';/gm)].map((m) => m[1]);
  const modules = sw.match(/const MODULES = \[([^\]]*)\]/)[1];
  const shell = sw.match(/const SHELL_FILES = \[([\s\S]*?)\];/)[1];
  assert.ok(imported.includes('sync.js'));
  for (const file of imported) {
    assert.ok(modules.includes(`'${file}'`), `${file} in sw.js MODULES`);
    assert.ok(shell.includes(`'${file}'`), `${file} in sw.js SHELL_FILES`);
  }
});

test('index.html and app.js are of one version', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/<meta name="folio-version" content="([^"]+)">/)?.[1];
  const script = readFileSync(new URL('../app.js', import.meta.url), 'utf8').match(/const APP_VERSION = '([^']+)'/)?.[1];
  assert.ok(script, 'APP_VERSION in app.js');
  assert.equal(page, script);
});
