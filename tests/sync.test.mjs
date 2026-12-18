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
    drops: {}, gone: { book: {}, list: {}, term: {} }, refused: {}, again: false,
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
  dev.state.gone.book.gone = true;
  const srv = server();
  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.deepEqual(srv.bodies[0].changes, [{ id: 'gone', modified: T0, deleted: true, book: null, drop: true }]);
  assert.deepEqual(dev.state.drops, {}, 'the drop is forgotten once the server has it');
  assert.deepEqual(dev.state.gone.book, {}, 'and so is the deletion');
});

test('a waiting book the device couldn’t read is not sent as deleted (review of 2.52.2)', async () => {
  // A review written offline, then a start where storage failed: the book is waiting, but no row came.
  const dev = device();
  dev.state.dirty.reviewed = T0;
  dev.state.dirtyLists.mine = T0;
  const srv = server();
  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.deepEqual(srv.bodies[0].changes, [], 'nothing goes up as deleted');
  assert.deepEqual(srv.bodies[0].lists, []);
  assert.equal(srv.stored.size, 0);
  assert.deepEqual(dev.state.dirty, { reviewed: T0 }, 'it stays waiting');

  // Read again on the next start, it goes up as it is.
  const back = book('reviewed', { review: 'Good' });
  dev.rows.book = () => [back];
  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.equal(srv.stored.get('reviewed').deleted, false);
  assert.deepEqual(dev.state.dirty, {});
});

test('an older copy read back after a write that failed goes up as old as it is (review of 2.52.2)', async () => {
  // The rating was saved at T2 and waits, but the write to storage failed: after a restart the
  // device holds the copy from T0. It must not go up stamped T2.
  const dev = device([book('rated')]);
  dev.state.dirty.rated = '2026-12-06T12:00:00.000Z';
  const srv = server();
  await Sync.syncRounds(dev.state, io(dev, srv));
  assert.equal(srv.bodies[0].changes[0].modified, T0);
  assert.deepEqual(dev.state.dirty, {}, 'and it no longer waits');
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

// Spread Me, 2026-12-17: an edit saved here, sent after another copy with a later `modified`
// reached the server, was answered with that copy and silently replaced. It is named now, so
// the app keeps it aside (app.js keepAside) before the server's copy takes its place.
const T1 = '2026-12-17T14:49:30.000Z', T2 = '2026-12-17T14:49:34.707Z';
function answering(changes) {
  return async (body) => ({ cursor: '2026-12-17T14:51:00Z', refused: { books: [], lists: [], terms: [] }, changes, lists: [], terms: [] });
}
function watching(dev, send) {
  const seen = {};
  const apply = (key) => async (changes, lost) => { seen[key] = [...(lost || [])]; for (const c of changes) dev.kept[key].set(c.id, c); };
  return { seen, io: { rows: dev.rows, send, signedIn: () => true, apply: { book: apply('book'), list: apply('list'), term: apply('term') }, answered: () => {} } };
}

test('a change the server answers with a later copy of is named as overruled', async () => {
  const dev = device([book('spread', { modified: T1, reviews: [{ id: 'r', text: 'mine', rating: 9 }] })]);
  const { seen, io: x } = watching(dev, answering([{ id: 'spread', modified: T2, deleted: false, book: book('spread', { modified: T2 }) }]));
  await Sync.syncRounds(dev.state, x);
  assert.deepEqual(seen.book, ['spread']);
  assert.deepEqual(dev.state.dirty, {}, 'it stops waiting: the app has kept it aside');
});

test('a deletion from another device, later, overrules a change made here', async () => {
  const dev = device([book('gone', { modified: T1 })]);
  const { seen, io: x } = watching(dev, answering([{ id: 'gone', modified: T2, deleted: true, book: null }]));
  await Sync.syncRounds(dev.state, x);
  assert.deepEqual(seen.book, ['gone']);
});

test('the server’s own copy of what was sent, and older copies, overrule nothing', async () => {
  const dev = device([book('a', { modified: T2 }), book('b', { modified: T2 })]);
  const { seen, io: x } = watching(dev, answering([
    { id: 'a', modified: T2, deleted: false, book: book('a', { modified: T2, url: 'kept by the server' }) },   // as kept (publishing's links)
    { id: 'b', modified: T1, deleted: false, book: book('b', { modified: T1 }) },
    { id: 'c', modified: T2, deleted: false, book: book('c', { modified: T2 }) },                               // not changed here
  ]));
  await Sync.syncRounds(dev.state, x);
  assert.deepEqual(seen.book, []);
});

test('a change made here while the batch was out, newer than the answer, is not overruled', async () => {
  const dev = device([book('busy', { modified: T1 })]);
  const later = '2026-12-17T14:50:00.000Z';
  const { seen, io: x } = watching(dev, async (body) => {
    dev.state.dirty.busy = later;   // typed again while the batch was out
    return answering([{ id: 'busy', modified: T2, deleted: false, book: book('busy', { modified: T2 }) }])(body);
  });
  await Sync.syncRounds(dev.state, x);
  assert.deepEqual(seen.book, []);
  assert.equal(dev.state.dirty.busy, later, 'it goes up next');
});

// Review of 3.0.1: a change made on a copy another device has changed since, but with a later
// time, is not kept: the server answers with its copy and names it `behind`. It counts as
// overruled (kept aside and put together with theirs by the app), however the clocks stand.
test('a book goes up with the base it was changed on', () => {
  const dev = device([book('a', { modified: T2 }), book('new', { modified: T2 })]);
  dev.state.bases = { a: T1 };
  const { body } = Sync.packBatch(dev.state, dev.rows, Sync.newRun());
  assert.deepEqual(body.changes.map((c) => [c.id, c.base]), [['a', T1], ['new', undefined]]);
});

test('a change the server says is behind is overruled, even with the later time', async () => {
  const later = '2026-12-17T15:00:00.000Z';
  const dev = device([book('spread', { modified: later })]);
  dev.state.bases = { spread: T1 };
  const send = async (body) => ({ ...(await answering([{ id: 'spread', modified: T2, deleted: false, book: book('spread', { modified: T2, tags: ['b'] }) }])(body)), behind: ['spread'] });
  const { seen, io: x } = watching(dev, send);
  await Sync.syncRounds(dev.state, x);
  assert.deepEqual(seen.book, ['spread']);
  assert.deepEqual(dev.state.dirty, {}, 'it stops waiting: the app keeps it aside and merges');
});

test('behind, and changed again while the batch was out: still overruled, as it is now', async () => {
  const dev = device([book('busy', { modified: T1 })]);
  dev.state.bases = { busy: T0 };
  const later = '2026-12-17T15:00:00.000Z';
  const { seen, io: x } = watching(dev, async (body) => {
    dev.state.dirty.busy = later;
    return { ...(await answering([{ id: 'busy', modified: T2, deleted: false, book: book('busy', { modified: T2 }) }])(body)), behind: ['busy'] };
  });
  await Sync.syncRounds(dev.state, x);
  assert.deepEqual(seen.book, ['busy']);
  assert.deepEqual(dev.state.dirty, {});
});

test('a change kept while the book changed again meanwhile is the base of what waits', async () => {
  const dev = device([book('busy', { modified: T1 })]);
  dev.state.bases = { busy: T0 };
  const later = '2026-12-17T15:00:00.000Z';
  const { seen, io: x } = watching(dev, async (body) => { dev.state.dirty.busy = later; return answering([])(body); });
  await Sync.syncRounds(dev.state, x);
  assert.deepEqual(seen.book, []);
  assert.equal(dev.state.dirty.busy, later);
  assert.equal(dev.state.bases.busy, T1, 'the server has the change it kept: the next one is made on that');
});

test('a server from before bases names nothing behind', async () => {
  const dev = device([book('a', { modified: T2 })]);
  dev.state.bases = { a: T1 };
  const { seen, io: x } = watching(dev, answering([]));
  await Sync.syncRounds(dev.state, x);
  assert.deepEqual(seen.book, []);
  assert.deepEqual(dev.state.dirty, {});
});

test('what a sign-in only offers to fill the server is replaced quietly', async () => {
  const dev = device([book('old', { modified: T1 }), book('edited', { modified: T1 })]);
  dev.state.quiet = { book: { old: T1 } };
  const { seen, io: x } = watching(dev, answering([
    { id: 'old', modified: T2, deleted: false, book: book('old', { modified: T2 }) },
    { id: 'edited', modified: T2, deleted: false, book: book('edited', { modified: T2 }) },
  ]));
  await Sync.syncRounds(dev.state, x);
  assert.deepEqual(seen.book, ['edited']);
});

test('lists and terms are watched the same way', async () => {
  const dev = device([], { lists: [{ id: 'l', name: 'Mine', modified: T1 }], terms: [{ id: 't', value: 'x', modified: T1 }] });
  const send = async () => ({ cursor: 'c', refused: {}, changes: [],
    lists: [{ id: 'l', modified: T2, deleted: false, list: { name: 'Theirs' } }], terms: [{ id: 't', modified: T2, deleted: false, term: { value: 'y' } }] });
  const { seen, io: x } = watching(dev, send);
  await Sync.syncRounds(dev.state, x);
  assert.deepEqual([seen.list, seen.term], [['l'], ['t']]);
});
