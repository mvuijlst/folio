// The Dutch dictionary (lang-nl.js) against the app: what the app says in English has its Dutch,
// and the dictionary holds nothing twice and nothing the app no longer says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import NL from '../lang-nl.js';
import { readSource } from './source.mjs';

const ROOT = new URL('../', import.meta.url);
const read = (file) => readFileSync(new URL(file, ROOT), 'utf8');
const SCRIPTS = readdirSync(ROOT).filter((name) => name.endsWith('.js') && name !== 'lang-nl.js').map((name) => [name, readSource(read(name))]);

/** The strings a call of t() can be asked for: those in its first argument, but not what a condition there compares with. */
function asked({ strings, code }) {
  const found = [];
  for (const { index } of code.matchAll(/(?<![\w.$])t\(/g)) {
    let depth = 0, end = index + 2;
    for (; end < code.length; end += 1) {
      if ('([{'.includes(code[end])) depth += 1;
      else if (')]}'.includes(code[end])) { if (!depth) break; depth -= 1; } else if (code[end] === ',' && !depth) break;
    }
    for (const { value, at } of strings) {
      if (at > end) break;
      if (at > index && !/(?:[=!]==?|\[)\s*$/.test(code.slice(index, at))) found.push({ value, line: code.slice(0, at).split('\n').length });
    }
  }
  return found;
}

test('everything the app says through t() has its Dutch', () => {
  const all = SCRIPTS.flatMap(([name, source]) => asked(source).map((x) => ({ ...x, name })));
  assert.ok(all.length > 1000, `the calls are found (${all.length})`);
  assert.deepEqual(all.filter(({ value }) => !Object.hasOwn(NL, value)).map(({ name, line, value }) => `${name}:${line} ${value}`), []);
});

test('nothing is in the dictionary twice', () => {
  const text = read('lang-nl.js');
  const { strings, code } = readSource(text);
  const seen = new Set(), twice = [];
  // A key is a string with a colon after it.
  for (const { value, at } of strings) {
    if (!/^\s*:/.test(code.slice(at))) continue;
    if (seen.has(value)) twice.push(value);
    seen.add(value);
  }
  assert.equal(seen.size, Object.keys(NL).length, 'every key is found');
  assert.deepEqual(twice, []);
});

test('nothing is in the dictionary that is said nowhere', () => {
  const said = new Set(SCRIPTS.flatMap(([, { strings }]) => strings.map(({ value }) => value)));
  // The page's own text, and what the server answers that the app shows (app.js api).
  const page = read('index.html');
  const server = readdirSync(new URL('server/shelf/', ROOT)).filter((f) => f.endsWith('.py')).map((f) => read(`server/shelf/${f}`)).join('\n');
  const elsewhere = (key) => page.includes(`>${key}<`) || page.includes(`"${key}"`) || server.includes(`'${key}'`) || server.includes(`"${key}"`);
  assert.deepEqual(Object.keys(NL).filter((key) => !said.has(key) && !elsewhere(key)), []);
});

test('the Dutch fills in the same words as the English', () => {
  const words = (text) => [...new Set([...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join();
  assert.deepEqual(Object.entries(NL).filter(([key, value]) => words(key) !== words(value)).map(([key]) => key), []);
});
