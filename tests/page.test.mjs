// The app's files fit together: each script parses, what they import is there and cached, and the
// page, the script and the release notes say one version (app.js pageInStep reloads a page that doesn't).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { readSource } from './source.mjs';

const ROOT = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, ROOT), 'utf8');
const SCRIPTS = readdirSync(ROOT).filter((name) => name.endsWith('.js'));
const SOURCE = new Map(SCRIPTS.map((name) => [name, readSource(read(name))]));

test('every script parses as the module it is', async () => {
  // As .js, node --check lets a second `const` of one name by; as .mjs it doesn't, nor does a browser.
  const dir = mkdtempSync(join(tmpdir(), 'folio-check-'));
  try {
    await Promise.all(SCRIPTS.map(async (name) => {
      const copy = join(dir, name.replace(/\.js$/, '.mjs'));
      copyFileSync(new URL(name, ROOT), copy);
      await promisify(execFile)(process.execPath, ['--check', copy]).catch((err) => assert.fail(`${name}: ${err.stderr}`));
    }));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('every module one script imports is there, cached for offline use and refreshed with the rest', () => {
  const sw = read('sw.js');
  const modules = sw.match(/const MODULES = \[([^\]]*)\]/)[1];
  const shell = sw.match(/const SHELL_FILES = \[([\s\S]*?)\];/)[1];
  const imported = new Map();
  for (const name of SCRIPTS) {
    // import … from './x.js', export … from './x.js', import './x.js', import('./x.js'), over any number of lines.
    const { strings, code } = SOURCE.get(name);
    for (const { value, at } of strings) {
      if (/(?:\bfrom|\bimport|\bimport\s*\()\s*$/.test(code.slice(Math.max(0, at - 40), at))) imported.set(value.replace(/^\.\//, ''), name);
    }
  }
  for (const file of ['sync.js', 'screensaver.js', 'wrapcards.js']) assert.ok(imported.has(file), `${file} is imported, and the test sees it`);
  for (const [file, by] of [...imported, ['app.js', 'index.html']]) {
    assert.ok(existsSync(new URL(file, ROOT)), `${file}, imported by ${by}, exists`);
    if (file.startsWith('vendor/')) continue;   // big and rarely changing: cached apart, when first used
    assert.ok(modules.includes(`'${file}'`), `${file} in sw.js MODULES`);
    assert.ok(shell.includes(`'${file}'`), `${file} in sw.js SHELL_FILES`);
  }
});

test('no script calls what another module exports without importing it', () => {
  const exported = new Map();
  for (const [name, { code }] of SOURCE) {
    for (const [, word] of code.matchAll(/^export (?:async )?(?:function\*?|const|let|class) ([\w$]+)/gm)) exported.set(word, name);
    for (const [, list] of code.matchAll(/^export \{([^}]*)\}/gm)) for (const part of list.split(',').filter((x) => x.trim())) exported.set(part.trim().split(/\s+as\s+/).pop(), name);
  }
  assert.ok(exported.size > 100, 'the exports are found');
  const found = [];
  for (const [name, { code }] of SOURCE) {
    for (const [word, from] of exported) {
      const call = code.match(new RegExp(`(?<![\\w.$])${word}\\s*\\(`));
      // A name of its own: declared, imported, a parameter, taken out of an object, or a method so called.
      const own = new RegExp(`(?:function\\*?|const|let|var|class)\\s+${word}\\b`
        + `|\\bimport\\s*\\{[^}]*\\b${word}\\b[^}]*\\}`
        + `|[{,(]\\s*(?:\\w+\\s*:\\s*)?${word}\\s*(?:=[^=>]|[,)}])`
        + `|^\\s*(?:async )?${word}\\s*\\([^)]*\\)\\s*\\{`, 'm');
      if (call && !own.test(code)) found.push(`${name}:${code.slice(0, call.index).split('\n').length} calls ${word} (${from})`);
    }
  }
  assert.deepEqual(found, []);
});

test('the release notes start with this version', () => {
  const version = read('app.js').match(/const APP_VERSION = '([^']+)'/)[1];
  assert.equal(read('docs/release-notes.md').match(/^## (\S+)/m)[1], version);
});

test('index.html and app.js are of one version', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/<meta name="folio-version" content="([^"]+)">/)?.[1];
  const script = readFileSync(new URL('../app.js', import.meta.url), 'utf8').match(/const APP_VERSION = '([^']+)'/)?.[1];
  assert.ok(script, 'APP_VERSION in app.js');
  assert.equal(page, script);
});

test('the service worker keeps neither the server nor the release notes, and keeps the app', () => {
  const bypass = new RegExp(read('sw.js').match(/const BYPASS = \/(.+)\/;/)[1]);
  for (const path of ['/api/sync', '/covers/a.jpg', '/u/someone', '/docs/release-notes.md']) assert.match(path, bypass);
  for (const path of ['/', '/app.js', '/lang-nl.js', '/vendor/tesseract/worker.min.js']) assert.doesNotMatch(path, bypass);
});
