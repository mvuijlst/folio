// Syncing with the server: what goes up, what counts as kept, and when a cursor may move.
//
// The app (app.js runSync) holds the state and does the talking, the saving and the drawing;
// this is the order of things, which is where sync goes wrong, kept apart so it can be tested
// with a fake server and a fake device (tests/sync.test.mjs). The rules:
//
// - A change is waiting (`dirty`: id → its `modified`) until the server has acknowledged it.
//   One the server refuses (`refused` in the answer: too large, not valid) stays waiting, and
//   is not offered again in the same run, so the batches end.
// - Changes go up in batches (BATCH changes, about BATCH_BYTES): the server takes at most 5,000
//   of a kind and 20 MB at once. Each batch is a sync of its own, saved when it is answered, so
//   a run broken off halfway goes on where it stopped.
// - A cursor (what the device has of the server's changes) moves only once what came with it
//   has been applied: `apply` throwing stops the run with that cursor where it was.
// - A change made here that the server's answer overrules (another device changed the record
//   later, so the newer copy wins) is never just dropped: `overruled` names it before the
//   record is replaced, and the app keeps its copy aside for you to take back (app.js keepAside).

export const BATCH = 500;                  // changes sent at once
export const BATCH_BYTES = 4 * 1024 * 1024;  // and about this much

/** The three kinds of record, and where each keeps its state and goes in a sync. */
export const KINDS = [
  { key: 'book', dirty: 'dirty', cursor: 'cursor', since: 'since', field: 'changes', refused: 'books' },
  { key: 'list', dirty: 'dirtyLists', cursor: 'listsCursor', since: 'listsSince', field: 'lists', refused: 'lists' },
  { key: 'term', dirty: 'dirtyTerms', cursor: 'termsCursor', since: 'termsSince', field: 'terms', refused: 'terms' },
];

/** What one run remembers between its batches. */
export const newRun = () => ({ offered: { book: new Map(), list: new Map(), term: new Map() }, newlyRefused: false });

/**
 * The next batch: the waiting changes not yet offered in this run, as many as fit.
 * `rows` gives each kind's records by key ({book: () => [...], …}); a waiting id with no record
 * is a deletion. → {body, sent: {book: {id: modified}, …}, more}: `more` when some had to wait.
 */
export function packBatch(state, rows, run, { count = BATCH, bytes = BATCH_BYTES } = {}) {
  const room = { count, bytes };
  const body = {}, sent = {};
  let more = false;
  for (const kind of KINDS) {
    const byId = new Map(rows[kind.key]().map((r) => [r.id, r]));
    const out = [];
    sent[kind.key] = {};
    for (const [id, modified] of Object.entries(state[kind.dirty])) {
      if (run.offered[kind.key].get(id) === modified) continue;
      if (room.count <= 0) { more = true; break; }
      const row = byId.get(id);
      const change = { id, modified, deleted: !row, [kind.key]: row || null,
        ...(!row && kind.key === 'book' && state.drops?.[id] && { drop: true }) };
      const size = JSON.stringify(change).length;
      if (size > room.bytes && room.count < count) { more = true; continue; }   // too big for what's left: the next batch
      room.count -= 1;
      room.bytes -= size;
      run.offered[kind.key].set(id, modified);
      out.push(change);
      sent[kind.key][id] = modified;
    }
    body[kind.since] = state[kind.cursor];
    body[kind.field] = out;
  }
  return { body, sent, more };
}

/**
 * The server's word on what it refused, added to what it refused before. A refusal ({id, reason,
 * modified}) holds for that version of that record: it goes when the record is offered again
 * (and kept, or refused anew), or when it is no longer waiting as it was (changed since, or
 * gone). A batch that didn't hold it says nothing about it. A server from before says nothing:
 * what it was sent counts as kept.
 */
export function noteRefused(state, run, res, sent) {
  const said = res.refused || {};
  const before = state.refused || {};
  const next = {};
  for (const kind of KINDS) {
    const offered = sent[kind.key] || {};
    const waiting = state[kind.dirty];
    const old = (before[kind.refused] || []).filter((r) => !(r.id in offered)
      && r.id in waiting && (r.modified === undefined || waiting[r.id] === r.modified));
    const known = new Set((before[kind.refused] || []).map((r) => r.id));
    const now = (said[kind.refused] || []).filter((r) => r.id in offered).map((r) => ({ ...r, modified: offered[r.id] }));
    if (now.some((r) => !known.has(r.id))) run.newlyRefused = true;
    next[kind.refused] = [...old, ...now];
  }
  state.refused = next;
}

/**
 * Which of this device's changes the server's answer overrules: a record waiting here (sent in
 * this batch or changed meanwhile) that comes back with a later `modified` (changed or deleted):
 * another device changed it after. Asked before `acknowledge`, which stops a sent change waiting
 * whether the server kept it or answered with its newer copy. Ids in `quiet` (offered only to
 * fill a new sign-in, not changed here) don't count. → a Set of ids
 */
export function overruled(state, kind, changes, quiet = {}) {
  const out = new Set();
  const waiting = state[kind.dirty];
  for (const c of changes || []) {
    const mine = waiting[c.id];
    if (mine === undefined || quiet[c.id] === mine) continue;
    if (Date.parse(c.modified) > Date.parse(mine)) out.add(c.id);
  }
  return out;
}

/** What the server kept stops waiting, unless it changed again meanwhile; what it refused stays. */
export function acknowledge(state, kind, sent) {
  const refused = new Set((state.refused?.[kind.refused] || []).map((r) => r.id));
  const waiting = state[kind.dirty];
  for (const [id, modified] of Object.entries(sent)) {
    if (waiting[id] !== modified || refused.has(id)) continue;
    delete waiting[id];
    if (kind.key === 'book' && state.drops?.[id]) delete state.drops[id];
  }
}

/**
 * Syncs until nothing is left to send. `state` is the app's sync state (dirty, cursors, drops,
 * refused, again, quiet; `again` may be set from outside while a batch is out, for another round).
 * `io`: send(body) → the answer; signedIn() → whether to go on; apply: {book, list, term}
 * (changes, overruled ids) → a promise, throwing when the device couldn't keep them; answered(res) after each
 * batch is in (the app saves its state there). Returns the run (newlyRefused). Throws what
 * send or apply throw.
 */
export async function syncRounds(state, io) {
  const run = newRun();
  const [books, lists, terms] = KINDS;
  do {
    state.again = false;
    const { body, sent, more } = packBatch(state, io.rows, run);
    if (more) state.again = true;
    const res = await io.send(body);
    if (!io.signedIn()) return run;   // signed out meanwhile
    noteRefused(state, run, res, sent);
    const quiet = state.quiet || {};
    const lost = {
      book: overruled(state, books, res.changes, quiet.book),
      list: overruled(state, lists, res.lists, quiet.list),
      term: overruled(state, terms, res.terms, quiet.term),
    };
    acknowledge(state, books, sent.book);
    if (res.lists) {   // a server from before lists existed leaves them waiting
      acknowledge(state, lists, sent.list);
      await io.apply.list(res.lists, lost.list);
      state.listsCursor = res.cursor;
    }
    if (res.terms) {   // a server from before terms leaves them waiting
      acknowledge(state, terms, sent.term);
      await io.apply.term(res.terms, lost.term);
      state.termsCursor = res.cursor;
    }
    await io.apply.book(res.changes || [], lost.book);
    state.cursor = res.cursor;
    await io.answered(res);
  } while (state.again);
  return run;
}
