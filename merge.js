// Two devices changed the same book: putting their changes together (outside review of 2.52.2).
//
// Sync keeps the later change, and the device whose change lost keeps its copy aside (sync.js,
// app.js keepAside). With the copy both started from (`base`: what the server had when this
// device began changing the book) most such pairs need no choice at all: one device wrote a
// review, the other added a tag. `merge3` puts the two together field by field, and says where
// both changed the same thing; there `prefer` decides.
//
// Pure functions only, no DOM: the app imports them, and so do the tests (tests/merge.test.mjs).

// What the server and the booklog keep up to date by themselves: always as the newer copy has it.
// `rating` follows from the reviews (app.js settleRating); `modified` is stamped when it is saved.
export const THEIRS_ALWAYS = new Set(['id', 'modified', 'boeken', 'url', 'boekenState', 'boekenError', 'boekenWanted', 'sum', 'rating']);

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const clone = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
/** Compared whatever the order of their keys. */
const canon = (x) => (Array.isArray(x) ? x.map(canon)
  : isObj(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, canon(x[k])])) : x);
export const same = (a, b) => JSON.stringify(canon(a ?? null)) === JSON.stringify(canon(b ?? null));
const byId = (list) => Array.isArray(list) && list.length > 0 && list.every((x) => isObj(x) && typeof x.id === 'string');
const plain = (list) => Array.isArray(list) && list.every((x) => !isObj(x) && !Array.isArray(x));

/**
 * `mine` and `theirs`, both changed from `base`, as one.
 * → {book, conflicts}: `conflicts` the paths both changed differently (["reviews.r1.text", "lists"]),
 * where `prefer` ('mine' or 'theirs') was taken. `groups`: lists that are either-or (each an array
 * of list ids: the reading status, and any group of the user's), whose merge may not hold two.
 */
export function merge3(base, mine, theirs, { prefer = 'theirs', groups = [] } = {}) {
  const conflicts = [];
  const book = {};
  for (const key of new Set([...Object.keys(theirs || {}), ...Object.keys(mine || {})])) {
    const value = THEIRS_ALWAYS.has(key) ? clone(theirs[key]) : walk(base?.[key], mine[key], theirs[key], key, prefer, conflicts);
    if (value !== undefined) book[key] = value;
  }
  // Either-or lists: a merge that put a book on two (Reading here, Read there) keeps one side's.
  const side = prefer === 'mine' ? mine : theirs;
  oneOfEach(book.lists, side?.lists, groups, 'lists', conflicts);
  for (const e of Array.isArray(book.editions) ? book.editions : []) {
    const own = (side?.editions || []).find((x) => x?.id === e.id);
    oneOfEach(e.lists, own?.lists, groups, `editions.${e.id}.lists`, conflicts);
  }
  goneOrInPlace(base, mine, theirs, book, groups, prefer, conflicts);
  draftEndedElsewhere(base, mine, theirs, book, prefer, conflicts);
  datesOfOneSide(mine, theirs, book, prefer, conflicts);
  seriesOfOneSide(mine, theirs, book, prefer, conflicts);
  numberOfOneSide(mine, theirs, book, prefer, conflicts);
  oneListedRead(book, side, groups, conflicts);
  return { book, conflicts: [...new Set(conflicts)] };
}

/** One value three ways. `undefined` is "not there": a side that removed what base had. */
function walk(base, mine, theirs, path, prefer, conflicts) {
  if (same(mine, theirs)) return clone(mine);
  if (same(base, mine)) return clone(theirs);
  if (same(base, theirs)) return clone(mine);
  // Both changed it, differently: inside it, they may still have changed different things.
  if (isObj(mine) && isObj(theirs)) {
    const b = isObj(base) ? base : {};
    const out = {};
    for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const value = walk(b[key], mine[key], theirs[key], `${path}.${key}`, prefer, conflicts);
      if (value !== undefined) out[key] = value;
    }
    return out;
  }
  if ((byId(mine) || !mine?.length) && (byId(theirs) || !theirs?.length) && (byId(mine) || byId(theirs))) {
    return byIds(Array.isArray(base) ? base : [], mine || [], theirs || [], path, prefer, conflicts);
  }
  if (plain(mine) && plain(theirs) && (base === undefined || plain(base))) return asSets(base || [], mine, theirs);
  // One removed it, the other changed it: what was changed is kept, whoever's.
  if (mine === undefined) return clone(theirs);
  if (theirs === undefined) return clone(mine);
  conflicts.push(path);
  return clone(prefer === 'mine' ? mine : theirs);
}

/** Lists of things with ids (reviews, editions): matched by id, in the newer copy's order. */
function byIds(base, mine, theirs, path, prefer, conflicts) {
  const b = new Map(base.map((x) => [x.id, x]));
  const m = new Map(mine.map((x) => [x.id, x]));
  const t = new Map(theirs.map((x) => [x.id, x]));
  const order = [...theirs.map((x) => x.id), ...mine.map((x) => x.id).filter((id) => !t.has(id))];
  const out = [];
  for (const id of order) {
    // Taken out on one side and left alone on the other: out. Taken out and changed: kept.
    const value = walk(b.get(id), m.get(id), t.get(id), `${path}.${id}`, prefer, conflicts);
    if (value !== undefined) out.push(value);
  }
  return out;
}

/** Lists of words (tags, categories): what either added, less what either took away. */
function asSets(base, mine, theirs) {
  const b = new Set(base), m = new Set(mine), t = new Set(theirs);
  const gone = new Set([...b].filter((x) => !m.has(x) || !t.has(x)));
  return [...new Set([...theirs, ...mine])].filter((x) => !gone.has(x));
}

/**
 * Words begun while reading, finished on one device while they went on changing on the other: the
 * new words are not what was finished, and put together with the ending they would be a review
 * nobody finished, which a public list shows (outside review of 3.14.0, 3.1). Both changed that
 * read: you choose, and the read is the one side's whole (its words, rating, day and state).
 */
function draftEndedElsewhere(base, mine, theirs, book, prefer, conflicts) {
  if (!Array.isArray(base?.reads) || !Array.isArray(book.reads)) return;
  const find = (x, id) => (Array.isArray(x?.reads) ? x.reads.find((r) => r?.id === id) : undefined);
  const ended = (r) => !!r && (!r.review?.draft || !!r.date);
  const goesOn = (r, was) => !!r && !!r.review?.draft && !r.date && !same(r.review, was.review);
  for (const was of base.reads) {
    if (!isObj(was) || !was.review?.draft || was.date) continue;
    const m = find(mine, was.id), t = find(theirs, was.id);
    if (!((ended(m) && goesOn(t, was)) || (ended(t) && goesOn(m, was)))) continue;
    conflicts.push(`reads.${was.id}.review`);
    const i = book.reads.findIndex((r) => r?.id === was.id);
    const kept = clone(prefer === 'mine' ? m : t);
    if (i >= 0) book.reads[i] = kept; else book.reads.push(kept);
  }
}

/**
 * The start of a read corrected on one device and its end on the other: each fits the day the other still
 * had, and together they can be a read that ended before it began (review of 3.27.0, 1.3). The two days then
 * stay together, as the one side has them (the side preferred, unless it doesn't say when the read ended).
 */
function datesOfOneSide(mine, theirs, book, prefer, conflicts) {
  const backwards = (r) => typeof r?.started === 'string' && /^\d{4}-\d\d-\d\d$/.test(r.date || '') && r.started.slice(0, 10) > r.date;
  const find = (x, id) => (Array.isArray(x?.reads) ? x.reads.find((r) => r?.id === id) : undefined);
  for (const read of Array.isArray(book.reads) ? book.reads : []) {
    if (!backwards(read)) continue;
    const m = find(mine, read.id), t = find(theirs, read.id);
    if (!m || !t || backwards(m) || backwards(t)) continue;   // stored so before: not something the merge made
    const [side, other] = prefer === 'mine' ? [m, t] : [t, m];
    const from = side.date ? side : other;
    for (const day of ['started', 'date']) if (from[day] === undefined) delete read[day]; else read[day] = from[day];
    conflicts.push(`reads.${read.id}.date`);
  }
}

/**
 * A number is a number in a series: the series taken off on one device and the number corrected on the
 * other would leave a number of nothing, which the next series would take (review of 3.27.4). Name, number and label
 * are then the one side's.
 */
function seriesOfOneSide(mine, theirs, book, prefer, conflicts) {
  const numbered = (x) => (x.seriesNumber != null && x.seriesNumber !== '') || !!x.seriesLabel;
  const orphan = (x) => !x.series && numbered(x);
  if (!orphan(book) || orphan(mine) || orphan(theirs)) return;   // stored so before: not something the merge made
  const side = prefer === 'mine' ? mine : theirs;
  for (const key of ['series', 'seriesNumber', 'seriesLabel']) if (side[key] === undefined) delete book[key]; else book[key] = side[key];
  conflicts.push('series');
}

/**
 * The number in a series sorts the book, the label is shown instead of it ("4/5"): one fact in two fields. The number
 * corrected on one device and the label on the other would show one place and sort at another (review of 3.27.5):
 * both are then the one side's.
 */
function numberOfOneSide(mine, theirs, book, prefer, conflicts) {
  const pair = (x) => [x.seriesNumber ?? '', x.seriesLabel || ''];
  if (same(pair(book), pair(mine)) || same(pair(book), pair(theirs))) return;
  const side = prefer === 'mine' ? mine : theirs;
  for (const key of ['seriesNumber', 'seriesLabel']) if (side[key] === undefined) delete book[key]; else book[key] = side[key];
  conflicts.push('seriesNumber');
}

/**
 * Whether a book being written was deleted for good since this tab had it, so that the write would bring it back
 * (review of 3.27.4). `stored`: what the device has of it now; `known`: this tab has read or written it; `erased`:
 * it is known to be deleted; `left`: it is the book as it was before that, which a form may still hold, and is
 * never written again, also where the book has been restored since (review of 3.27.5); `back`: it is brought back on
 * purpose (a restore, a sync). A new book is none of these.
 */
export const comesBack = (stored, { known = false, erased = false, left = false, back = false } = {}) => !back && (left || (!stored && (known || erased)));

/**
 * A book kept as reads (3.13.0) is on one reading list at most: the read that list speaks of (`listed`),
 * or a list of your own in that group. A merge that left two (a read on Reading here, another on Read
 * there) keeps the side's. A read that no list speaks of any more and says nothing goes.
 */
function oneListedRead(book, side, groups, conflicts) {
  if (!Array.isArray(book.reads)) return;
  const group = groups.find((g) => g.includes('read')) || ['to-read', 'reading', 'read', 'abandoned'];
  const listed = book.reads.filter((r) => isObj(r?.listed));
  const others = group.filter((id) => isObj(book.lists) && book.lists[id]);
  if (listed.length + others.length < 2) return;
  conflicts.push('lists');
  const theirs = (side?.reads || []).find((r) => isObj(r?.listed));
  const keep = theirs ? book.reads.find((r) => r?.id === theirs.id) : null;
  const keepList = !keep && group.find((id) => side?.lists?.[id]);
  const says = (r) => r.date || r.review || r.local || ['boeken', 'url', 'sum'].some((k) => r[k] != null);
  for (const r of listed) {
    if (r === keep) continue;
    delete r.listed;
    if (!says(r)) book.reads.splice(book.reads.indexOf(r), 1);
  }
  if (keep) keep.listed = clone(theirs.listed);
  for (const id of others) if (id !== keepList) delete book.lists[id];
}

/**
 * A copy marked gone on one device and put in a place (a list of an either-or set) on the other: gone, it is in no
 * place, so whether it is gone and where it stands are one fact, of one side (review of 3.27.2, 3). Where only one
 * of them changed that fact, it is theirs; where both did, you choose. The lists in no set stay as they were merged.
 */
function goneOrInPlace(base, mine, theirs, book, groups, prefer, conflicts) {
  const places = new Set(groups.flat());
  const find = (x, id) => (Array.isArray(x?.editions) ? x.editions.find((e) => e?.id === id) : undefined);
  const standing = (e) => Object.fromEntries(Object.entries(e?.lists || {}).filter(([id]) => places.has(id)));
  const fact = (e) => ({ gone: e?.have === 'gone', in: standing(e) });
  const both = (e) => e?.have === 'gone' && Object.keys(standing(e)).length > 0;
  for (const e of Array.isArray(book.editions) ? book.editions : []) {
    // A mark is a paper copy's: left on one that is an e-book by now, it says nothing.
    if (!both(e) || ['ebook', 'audiobook'].includes(e.format)) continue;
    const b = find(base, e.id), m = find(mine, e.id), t = find(theirs, e.id);
    if (!m || !t || both(m) || both(t)) continue;   // stored so before: no reason to change it
    let side = prefer === 'mine' ? m : t;
    if (b && same(fact(b), fact(m))) side = t;
    else if (b && same(fact(b), fact(t))) side = m;
    else conflicts.push(`editions.${e.id}.have`);
    if (side.have) e.have = side.have; else delete e.have;
    e.lists = { ...Object.fromEntries(Object.entries(e.lists).filter(([id]) => !places.has(id))), ...clone(standing(side)) };
    if (!Object.keys(e.lists).length) delete e.lists;
  }
}

function oneOfEach(lists, side, groups, path, conflicts) {
  if (!isObj(lists)) return;
  for (const group of groups) {
    const on = group.filter((id) => lists[id]);
    if (on.length < 2) continue;
    conflicts.push(path);
    const keep = group.filter((id) => side?.[id]);
    for (const id of on) if (!keep.includes(id) || keep.indexOf(id) > 0) delete lists[id];
    if (keep[0] && !lists[keep[0]]) lists[keep[0]] = clone(side[keep[0]]);
  }
}
