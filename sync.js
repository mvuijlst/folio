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
// - A deletion is said, never guessed (`gone`: {book, list, term} → id → true, set when the record
//   is deleted here). A waiting id whose record isn't there and wasn't deleted is not sent: the
//   device couldn't read it (a storage failure), and sending it as deleted would delete the book
//   everywhere (review of 2.52.2). It stays waiting until the record can be read again.
// - A book goes up with its `base` (`bases`: id → the `modified` of the server's copy its change was
//   made on). When the server has another copy by now, it keeps nothing, whatever the clocks say,
//   and names the book in `behind`: that counts as overruled (the app keeps the change aside and
//   puts the two together, app.js mergeAside), and it stops waiting even if changed meanwhile, as
//   what goes aside is the copy as it is now. A change kept while the book changed again meanwhile
//   is the base of what waits (review of 3.0.1).
// - A record goes up with its own `modified` when that is older than the change waiting for it:
//   the newer write never reached the device's storage, and what was read back is the older copy,
//   which must not pass for the newer one (it would win over what another device did meanwhile).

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
 * is a deletion when `gone` says so, else it isn't sent (see above).
 * → {body, sent: {book: {id: modified}, …}, more}: `more` when some had to wait.
 */
export function packBatch(state, rows, run, { count = BATCH, bytes = BATCH_BYTES } = {}) {
  const room = { count, bytes };
  const body = {}, sent = {}, stamps = {};
  let more = false;
  for (const kind of KINDS) {
    const byId = new Map(rows[kind.key]().map((r) => [r.id, r]));
    const out = [];
    sent[kind.key] = {};
    stamps[kind.key] = {};
    for (const [id, modified] of Object.entries(state[kind.dirty])) {
      if (run.offered[kind.key].get(id) === modified) continue;
      if (room.count <= 0) { more = true; break; }
      const row = byId.get(id);
      if (!row && !state.gone?.[kind.key]?.[id]) continue;   // not deleted, just not there: not a deletion
      // The copy as it was stored, when the change waiting for it never was (see above).
      const stamp = row?.modified && Date.parse(row.modified) < Date.parse(modified) ? row.modified : modified;
      const change = { id, modified: stamp, deleted: !row, [kind.key]: row || null,
        ...(!row && kind.key === 'book' && state.drops?.[id] && { drop: true }),
        ...(row && kind.key === 'book' && state.bases?.[id] && { base: state.bases[id] }) };
      const size = JSON.stringify(change).length;
      if (size > room.bytes && room.count < count) { more = true; continue; }   // too big for what's left: the next batch
      room.count -= 1;
      room.bytes -= size;
      run.offered[kind.key].set(id, modified);
      out.push(change);
      sent[kind.key][id] = modified;
      stamps[kind.key][id] = stamp;
    }
    body[kind.since] = state[kind.cursor];
    body[kind.field] = out;
  }
  return { body, sent, stamps, more };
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
export function overruled(state, kind, changes, quiet = {}, behind = new Set()) {
  const out = new Set();
  const waiting = state[kind.dirty];
  for (const c of changes || []) {
    const mine = waiting[c.id];
    if (mine === undefined || quiet[c.id] === mine) continue;
    // Made on a copy the server no longer has (`behind`), or older than what it has.
    if (behind.has(c.id) || Date.parse(c.modified) > Date.parse(mine)) out.add(c.id);
  }
  return out;
}

/**
 * What the server kept stops waiting, unless it changed again meanwhile (then what it kept is the
 * base of what waits); what it refused stays; what was `behind` stops waiting in any case: it goes
 * aside as it is now.
 */
export function acknowledge(state, kind, sent, { behind = new Set(), stamps = {} } = {}) {
  const refused = new Set((state.refused?.[kind.refused] || []).map((r) => r.id));
  const waiting = state[kind.dirty];
  for (const [id, modified] of Object.entries(sent)) {
    if (refused.has(id)) continue;
    if (behind.has(id)) { delete waiting[id]; continue; }
    if (waiting[id] !== modified) {
      if (kind.key === 'book' && state.bases && id in waiting && stamps[id]) state.bases[id] = stamps[id];
      continue;
    }
    delete waiting[id];
    if (kind.key === 'book' && state.drops?.[id]) delete state.drops[id];
    if (state.gone?.[kind.key]) delete state.gone[kind.key][id];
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
    const { body, sent, stamps, more } = packBatch(state, io.rows, run);
    if (more) state.again = true;
    const res = await io.send(body);
    if (!io.signedIn()) return run;   // signed out meanwhile
    noteRefused(state, run, res, sent);
    const quiet = state.quiet || {};
    // Books changed here on a copy the server no longer has (a server from before says none).
    const behind = new Set((res.behind || []).filter((id) => id in sent.book));
    const lost = {
      book: overruled(state, books, res.changes, quiet.book, behind),
      list: overruled(state, lists, res.lists, quiet.list),
      term: overruled(state, terms, res.terms, quiet.term),
    };
    acknowledge(state, books, sent.book, { behind, stamps: stamps.book });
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
