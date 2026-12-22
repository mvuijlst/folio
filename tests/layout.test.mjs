// How the shelf is shown, and which of it a device remembers (layout.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUTS, VIEWS, startLayout, toRemember } from '../layout.js';

test('list, covers and cards are remembered; Statistics never is', () => {
  for (const mode of LAYOUTS) assert.equal(startLayout(toRemember(mode)), mode);
  assert.ok(VIEWS.includes('stats'));
  assert.equal(toRemember('stats'), null);
});

test('a fresh start is never in Statistics, whatever an earlier version kept', () => {
  for (const kept of ['stats', 'journal', 'tiles', '', null, undefined]) assert.equal(startLayout(kept), 'list');
});
