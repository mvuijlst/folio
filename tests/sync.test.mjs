// Syncing's order of things (sync.js), against a fake server and a fake device: the failure
// cases an outside review found (2.49.8, 2.49.9), held here so they stay fixed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Sync from '../sync.js';

const T0 = '2026-12-06T10:00:00.000Z';
const book = (id, extra = {}) => ({ id, title: `Book ${id}`, modified: T0, ...extra });

/** A device with these books waiting, and its sync state as the app keeps it. */
function device(rows = [], { lists = [], terms = [] } = {}) {
  const state = {
    cursor: null, listsCursor: null, termsCursor: null,
    dirty: Object.fromEntries(rows.map((r) => [r.id, r.modified])),
    dirtyLists: Object.fromEntries(lists.map((r) => [r.id, r.modified])),
    dirtyTerms: Object.fromEntries(terms.map((r) => [r.id, r.modified])),
    drops: {}, refused: {}, again: false,
  };
  const kept = { book: new Map(), list: new Map(), term: new Map() };   // what the device's storage holds
  return { state, rows: { book: () => rows, list: () => lists, term: () => terms }, kept, saves: 0 };
}

/**
 * A server: keeps what it is sent unless `refuse(change)` says why not, answers with what other
 * devices changed (`incoming`), at most `max` changes of a kind, like the real one.
 */
function server({ refuse = () => null, incoming = [], max = 5000, lists = true, terms = true } = {}) {
  const srv = { stored: new Map(), bodies: [], tick: 0, fail: null };
  srv.send = async (body) => {
    if (srv.fail?.(srv.bodies.length)) throw new TypeError('Failed to fetch');
    srv.bodies.push(body);
    for (const field of ['changes', 'lists', 'terms']) if (body[field]?.length > max) throw Object.assign(new Error('Bad request'), { status: 400 });
    const refused = { books: [], lists: [], terms: [] };
    for (const c of body.changes) {
      const why = refuse(c);
      if (why) refused.books.push({ id: c.id, reason: why }); else srv.stored.set(c.id, c);
    }
    srv.tick += 1;
    return { cursor: `2026-12-06T11:00:${String(srv.tick).padStart(2, '0')}Z`, refused,
      changes: body.since ? [] : incoming, ...(lists && { lists: [] }), ...(terms && { terms: [] }) };
  };
  return srv;
}

function io(dev, srv, { failApply = () => false } = {}) {
  const apply = (key) => async (changes) => {
    for (const c of changes) {
      if (failApply(c)) throw Object.assign(new Error('Could not save'), { storage: true });
      dev.kept[key].set(c.id, c);
    }
  };
  return {
    rows: dev.rows, send: srv.send, signedIn: () => true,
    apply: { book: apply('book'), list: apply('list'), term: apply('term') },
    answered: () => { dev.saves += 1; },
  };
}

test('a change the server refuses stays waiting; the rest stops waiting', async () => {
  const dev = device([book('small'), book('big')]);
  const srv = server({ refuse: (c) => (c.id === 'big' ? 'too large' : null) });
  const run = await Sync.syncRounds(dev.state, io(dev, srv));
  assert.deepEqual(Object.keys(dev.state.dirty), ['big']);
  assert.deepEqual(dev.state.refused.books, [{ id: 'big', reason: 'too large', modified: T0 }]);
  assert.equal(run.newlyRefused, true);
  assert.deepEqual([...srv.stored.keys()], ['small']);
  assert.equal(srv.bodies.length, 1, 'offered once per run: the batches end');

  // The next run offers it again, and says nothing new about it.
  const again = await Sync.syncRounds(dev.state, io(dev, srv));
  assert.equal(again.newlyRefused, false);
  assert.deepEqual(srv.bodies.at(-1).changes.map((c) => c.id), ['big']);
});

test('a later batch doesn’t hide a refusal from an earlier one', async () => {
  // 501 books: the first batch refuses one, the second keeps the last book and says nothing of it.
  const rows = Array.from({ length: 501 }, (_, i) => book(`b${i}`));
  const dev = device(rows);
  const srv = server({ refuse: (c) => (c.id === 'b3' ? 'too large' : null) });
  const run = await Sync.syncRounds(dev.state, io(dev, srv));
  assert.equal(srv.bodies.length, 2);
  assert.deepEqual(Object.keys(dev.state.dirty), ['b3']);
  assert.deepEqual(dev.state.refused.books, [{ id: 'b3', reason: 'too large', modified: T0 }], 'still said after the second batch');
  assert.equal(run.newlyRefused, true);
});

test('a refusal goes once that change is kept', async () => {
  const dev = device([book('big')]);
  let refuse = true;
  const srv = server({ refuse: (c) => (refuse && c.id === 'big' ? 'too large' : null) });
  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.equal(dev.state.refused.books.length, 1);
  refuse = false;   // made smaller, say, and the server takes it now
  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.deepEqual(dev.state.refused.books, []);
  assert.deepEqual(dev.state.dirty, {});
});

test('a refusal goes when its change is superseded or no longer waiting', () => {
  const state = { dirty: { changed: '2026-12-06T12:00:00.000Z', same: T0, old: T0 }, dirtyLists: {}, dirtyTerms: {},
    refused: { books: [
      { id: 'changed', reason: 'too large', modified: T0 },   // edited since: that version is gone
      { id: 'same', reason: 'too large', modified: T0 },      // still waiting as it was: it stays
      { id: 'gone', reason: 'not valid', modified: T0 },      // no longer waiting at all
      { id: 'old', reason: 'too large' },                     // kept by a copy of the app from before (no modified)
    ], lists: [], terms: [] } };
  Sync.noteRefused(state, Sync.newRun(), { refused: { books: [], lists: [], terms: [] } }, { book: {}, list: {}, term: {} });
  assert.deepEqual(state.refused.books.map((r) => r.id), ['same', 'old']);
});

test('a server from before refusals: what it was sent counts as kept', async () => {
  const dev = device([book('a')]);
  const srv = server();
  const send = srv.send;
  srv.send = async (body) => { const res = await send(body); delete res.refused; return res; };
  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.deepEqual(dev.state.dirty, {});
});

test('a change made while its batch was out stays waiting', async () => {
  const dev = device([book('a')]);
  const srv = server();
  const send = srv.send;
  let first = true;
  srv.send = async (body) => {
    if (first) { first = false; dev.state.dirty.a = '2026-12-06T10:30:00.000Z'; }   // edited on the device meanwhile
    return send(body);
  };
  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.equal(dev.state.dirty.a, '2026-12-06T10:30:00.000Z');
});

test('a change the device can’t save stops the cursor; the next sync brings it again', async () => {
  const dev = device();
  const remote = { id: 'r1', modified: T0, deleted: false, book: book('r1') };
  const srv = server({ incoming: [remote] });
  await assert.rejects(Sync.syncRounds(dev.state, io(dev, srv, { failApply: (c) => c.id === 'r1' })), /Could not save/);
  assert.equal(dev.state.cursor, null, 'the book cursor did not move');
  assert.ok(dev.state.listsCursor, 'lists, applied before the books, did');
  assert.equal(dev.saves, 0);

  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.ok(dev.kept.book.has('r1'), 'asked again from where it was, the book comes back');
  assert.ok(dev.state.cursor);
});

test('a large shelf goes up in batches the server takes', async () => {
  const rows = Array.from({ length: 5001 }, (_, i) => book(`b${i}`));
  const dev = device(rows);
  const srv = server();
  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.equal(srv.stored.size, 5001);
  assert.deepEqual(dev.state.dirty, {});
  assert.ok(srv.bodies.every((b) => b.changes.length <= Sync.BATCH));
  assert.equal(srv.bodies.length, Math.ceil(5001 / Sync.BATCH));
  assert.equal(dev.saves, srv.bodies.length, 'saved after every batch');
});

test('a batch is also bounded by size', async () => {
  const fat = 'x'.repeat(1000);
  const dev = device(Array.from({ length: 10 }, (_, i) => book(`b${i}`, { notes: fat })));
  const srv = server();
  const { body, more } = Sync.packBatch(dev.state, dev.rows, Sync.newRun(), { bytes: 3500 });
  assert.equal(body.changes.length, 3);
  assert.equal(more, true);
  // One change larger than a whole batch still goes, on its own.
  const huge = device([book('huge', { notes: 'x'.repeat(10000) })]);
  assert.equal(Sync.packBatch(huge.state, huge.rows, Sync.newRun(), { bytes: 3500 }).body.changes.length, 1);
  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.equal(srv.stored.size, 10);
});

test('an upload broken off halfway goes on where it stopped', async () => {
  const rows = Array.from({ length: 1200 }, (_, i) => book(`b${i}`));
  const dev = device(rows);
  const srv = server();
  srv.fail = (n) => n === 2;   // the third request never arrives
  await assert.rejects(Sync.syncRounds(dev.state, io(dev, srv)), /Failed to fetch/);
  assert.equal(srv.stored.size, 1000);
  assert.equal(Object.keys(dev.state.dirty).length, 200, 'what was acknowledged stays acknowledged');

  srv.fail = null;
  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.equal(srv.stored.size, 1200);
  assert.equal(srv.bodies.at(-1).changes.length, 200, 'only the rest went up again');
  assert.deepEqual(dev.state.dirty, {});
});

test('a deletion goes up as one, with its drop', async () => {
  const dev = device();
  dev.state.dirty.gone = T0;
  dev.state.drops.gone = true;
  const srv = server();
  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.deepEqual(srv.bodies[0].changes, [{ id: 'gone', modified: T0, deleted: true, book: null, drop: true }]);
  assert.deepEqual(dev.state.drops, {}, 'the drop is forgotten once the server has it');
});

test('a server from before lists and terms leaves them waiting, cursors and all', async () => {
  const list = { id: 'l1', name: 'A list', modified: T0 };
  const dev = device([book('a')], { lists: [list] });
  const srv = server({ lists: false, terms: false });
  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.deepEqual(dev.state.dirty, {});
  assert.deepEqual(Object.keys(dev.state.dirtyLists), ['l1']);
  assert.equal(dev.state.listsCursor, null);
});

test('another round is asked for while a batch is out', async () => {
  const dev = device([book('a')]);
  const srv = server();
  const send = srv.send;
  let rounds = 0;
  srv.send = async (body) => { rounds += 1; if (rounds === 1) { dev.state.again = true; } return send(body); };
  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.equal(rounds, 2);
});

test('signed out while a batch was out: nothing more is done', async () => {
  const dev = device([book('a')]);
  const srv = server();
  const io_ = io(dev, srv);
  io_.signedIn = () => false;
  await Sync.syncRounds(dev.state, io_);
  assert.deepEqual(Object.keys(dev.state.dirty), ['a']);
  assert.equal(dev.state.cursor, null);
});
