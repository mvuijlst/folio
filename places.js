// Which lists a book and its copies are on, and whether a copy is still here: putting a book on a list
// (off the others of its set), the lists chosen in a form or for a selection, a copy marked "can go" or "gone", and a
// barcode scanned onto a place or a mark. Pure, no DOM and nothing saved: app.js does that around
// these. `lists`: the user's lists, [{id, group}]. A reading list is the read's it speaks of
// (reading.js); any other list is the copy's (the edition's `lists`).
import { STATUS, OPEN, localDay, mainEdition, editionOf, placeEdition, setPlaces } from './works.js';
import * as R from './reading.js';
import { same } from './bulk.js';

/** The set of the reading lists, by the name it is stored under. */
export const READING = 'Reading status';
/** What a paper copy can be marked: kept (nothing said), can go, gone (given away, sold, lost). */
export const HAVE = ['keep', 'go', 'gone'];

const find = (lists, id) => lists.find((l) => l.id === id);
/** Whether list `id` says something of reading the book, not of where a copy is. */
export const isStatus = (id, lists) => STATUS.includes(id) || find(lists, id)?.group === READING;
/** The reading lists, of which a book is on one at most (the fixed ones, and any put in their set). */
export const readingGroup = (lists) => [...new Set([...STATUS, ...lists.filter((l) => l.group === READING).map((l) => l.id)])];
/** Whether list `id` is a place: one of a set of which a copy is on one at most. */
const isPlace = (id, lists) => { const l = find(lists, id); return !!l?.group && l.group !== READING; };

/** Puts list `id` in a {listId: …} map, taking the book off the other lists of its set. */
export function place(on, id, { lists, at = new Date().toISOString() }) {
  const list = find(lists, id);
  if (!list) return on;
  if (list.group) for (const other of lists) if (other.group === list.group && other.id !== id) delete on[other.id];
  // A read begun keeps the day it began as it was here, a calendar day (endRead takes it along).
  on[id] ??= { at, ...(id === 'reading' && localDay(at) && { started: localDay(at) }) };
  return on;
}

/** Puts a book (or, for a list of where a copy is, its edition `ed`) on list `id`, off the others of its set. A copy that was gone and is put in a place is here again. */
export function putOn(book, ed, id, { lists, at = new Date().toISOString() }) {
  const own = isStatus(id, lists), group = readingGroup(lists);
  // One of your own in the reading set takes the book off the fixed ones.
  if (STATUS.includes(id)) R.moveTo(book, id, { at, group });
  else {
    if (own) R.leave(book, { group: group.filter((x) => x !== id) });
    const copy = own ? null : ed || mainEdition(book);
    place(own ? (book.lists ||= {}) : (copy.lists ||= {}), id, { lists, at });
    if (copy?.have === 'gone' && isPlace(id, lists)) delete copy.have;
  }
  // A read planned of a particular edition: that is the one being read.
  if (own && OPEN.includes(id) && ed && (book.editions || []).length > 1) R.switchEdition(book, ed.id);
}

/** A {listId: {at, note}} map as a form edited it, put where each list belongs: reading status on
    the book, the rest on edition `ed` (with no `ed`, only the reading status is set). */
export function putLists(book, ed, on, { lists, id } = {}) {
  const status = {}, rest = {};
  for (const [key, entry] of Object.entries(on)) (isStatus(key, lists) ? status : rest)[key] = entry;
  // The reading list goes on the read it speaks of, the one as it was where it is the same.
  const fixed = Object.keys(status).find((key) => STATUS.includes(key));
  const now = R.readingList(book), group = readingGroup(lists);
  const custom = Object.fromEntries(Object.entries(status).filter(([key]) => !STATUS.includes(key)));
  if (!fixed) { R.leave(book, { group }); book.lists = custom; }
  else if (fixed === now) { R.listedRead(book).listed = status[fixed]; book.lists = custom; }
  else { book.lists = { ...custom, [fixed]: status[fixed] }; R.adopt(book, { group, ...(id && { id }) }); }
  if (!ed) return;
  if (Object.keys(rest).length) ed.lists = rest; else delete ed.lists;
}

/** The entries of the lists `ids` that the copy a row shows (`shown`) is on: its own, and those of the paper copy a list of where a copy is goes on (works.js placeEdition). */
export function placesOf(book, shown, ids) {
  const of = (e) => Object.entries(e?.lists || {}).filter(([id]) => ids.includes(id));
  return Object.fromEntries([...of(shown), ...of(placeEdition(book, shown))]);
}

/** Takes copy `e` off the lists `ids`. */
function takeOff(e, ids) {
  if (!ids.some((l) => e.lists?.[l])) return;
  e.lists = Object.fromEntries(Object.entries(e.lists).filter(([l]) => !ids.includes(l)));
  if (!Object.keys(e.lists).length) delete e.lists;
}

/**
 * The books of a selection as the shelf (`books`) is now. `picks`: Map(book id → the id of the copy selected).
 * → {there: the books that still have that copy, lost: the ids of the others}. What is done to a selection is
 * done to `there` only: another copy never takes the place of the one selected (review of 3.27.2, 1).
 */
export function stillThere(picks, books) {
  const byId = new Map(books.map((b) => [b.id, b]));
  const there = [], lost = [];
  for (const [id, copy] of picks) {
    const book = byId.get(id);
    if (book && editionOf(book, copy)) there.push(book); else lost.push(id);
  }
  return { there, lost };
}

/**
 * Moves the copy a row shows (`shown`) to list `id` of the either-or set `members`, or with no `id` to none
 * of them. The other copies of the book stay where they are, with their notes (review of 3.27.0, 1.1).
 */
export function moveCopy(book, shown, id, members, { lists, at }) {
  const copy = placeEdition(book, shown), kept = placesOf(book, shown, members)[id];
  for (const e of new Set([copy, shown])) takeOff(e, members);
  if (!id) return;
  copy.lists = { ...copy.lists };
  putOn(book, copy, id, { lists, at: kept?.at || at });
  if (kept?.note) copy.lists[id].note = kept.note;
}

/**
 * Whether a change to the lists that are in no set finds the book on list `id`, which is what is counted
 * beside it. Taking off and replacing are of the copy the row shows, and of that one only. Adding to a list
 * that asks for a note (lent to whom) speaks of one copy too: that one, or the paper copy it would go on; any
 * other list a copy of the book is on already has the book.
 */
export function onList(book, shown, id, mode, { lists }) {
  if (mode !== 'add') return !!shown.lists?.[id];
  return find(lists, id)?.noteLabel ? !!placesOf(book, shown, [id])[id] : (book.editions || []).some((e) => e.lists?.[id]);
}

/**
 * The lists `ids`, in no set, changed for the copy a row shows: `mode` 'add' or 'remove' the ones in `picked`
 * (a Set), or 'replace' what it is on by them. `notes`: {listId: note} for those put on. No other copy changes,
 * but for one thing: with an e-book or audiobook shown, what is added goes on the paper copy (works.js
 * placeEdition). Taking off and replacing never touch that one (review of 3.27.2, 2).
 */
export function changeLists(book, shown, ids, mode, picked, { lists, notes = {}, at }) {
  takeOff(shown, ids.filter((id) => (mode === 'remove' ? picked.has(id) : mode === 'replace' && !picked.has(id))));
  if (mode === 'remove') return;
  const copy = mode === 'replace' ? shown : placeEdition(book, shown);
  for (const id of ids) {
    const note = notes[id];
    if (!picked.has(id) || (!note && onList(book, shown, id, mode, { lists }))) continue;
    const kept = copy.lists?.[id] || shown.lists?.[id];
    for (const e of new Set([copy, shown])) takeOff(e, [id]);   // on the e-book until now: on its paper copy from here
    copy.lists = place({ ...copy.lists }, id, { lists, at: kept?.at || at });
    if (note) copy.lists[id] = { ...copy.lists[id], note };
  }
}

/** Marks whether copy `e` is here; gone, it is taken off the lists of where it stands (any set but the reading lists). */
export function setHave(e, have, { lists }) {
  if (have === 'go' || have === 'gone') e.have = have; else delete e.have;
  if (have !== 'gone' || !e.lists) return;
  e.lists = Object.fromEntries(Object.entries(e.lists).filter(([id]) => !isPlace(id, lists)));
  if (!Object.keys(e.lists).length) delete e.lists;
}

/**
 * What a form changed of copy `e`: `was` and `is`, each {on: {listId: {at, note}}, have}, as the form opened and as
 * it is saved (`have` left out where the form doesn't ask). Only what was changed in it is written, each either-or
 * set as one fact; what was changed elsewhere meanwhile stays. Put in a place, a copy that is gone is here again,
 * and marked gone, it is in no place, as putOn and setHave have it (review of 3.27.2, 3).
 * → whether it was gone, and is here again by the place chosen.
 */
export function changeCopy(e, was, is, { lists, at = new Date().toISOString() }) {
  const gone = e.have === 'gone';
  const [before, after] = [was, is].map(({ on }) => setPlaces({}, on, at).lists || {});
  const sets = new Map();   // the facts: a set of places, or a list by itself
  for (const id of new Set([...lists.map((l) => l.id), ...Object.keys(before), ...Object.keys(after)])) {
    const key = isPlace(id, lists) ? `set ${find(lists, id).group}` : `list ${id}`;
    sets.set(key, [...(sets.get(key) || []), id]);
  }
  const among = (on, ids) => Object.fromEntries(Object.entries(on).filter(([id]) => ids.includes(id)));
  let back = false;
  for (const ids of sets.values()) {
    const chosen = among(after, ids);
    if (same(among(before, ids), chosen)) continue;
    takeOff(e, ids);
    if (!Object.keys(chosen).length) continue;
    e.lists = { ...e.lists, ...chosen };
    if (gone && ids.some((id) => chosen[id] && isPlace(id, lists))) { delete e.have; back = true; }
  }
  if ((is.have || 'keep') !== (was.have || 'keep')) { setHave(e, is.have || 'keep', { lists }); back = false; }
  return back;
}

/* ------------------------------------------------------------------ scanning */

/** The lists a scan goes on: those chosen, but no place for a copy scanned as gone. */
export const targetsOf = (target, have, lists) => (have === 'gone' ? target.filter((id) => !isPlace(id, lists)) : target);

/**
 * The copy a barcode is, of the ones with its ISBN (`found`: [{book, edition}]): the one that is already
 * what you are scanning to (on all of `target`, and marked `have`), else one that isn't gone; when they
 * are scanned as gone, one that can go first.
 */
export function copyScanned(found, { target = [], have = '', lists }) {
  const onto = targetsOf(target, have, lists);
  const mark = ({ edition }) => (edition.have === 'go' || edition.have === 'gone' ? edition.have : 'keep');
  const there = (f) => (!have || mark(f) === have) && onto.every((id) => (isStatus(id, lists) ? R.ownLists(f.book)[id] : f.edition.lists?.[id]));
  const here = found.filter((f) => mark(f) !== 'gone');
  return (have ? found : here).find(there) || (have === 'gone' && here.find((f) => mark(f) === 'go')) || here[0] || found.find(there) || found[0] || null;
}

/**
 * A copy you have, scanned: put on the lists of `target` it isn't on yet, and marked `have` ('' leaves
 * the mark as it is). A copy in your hand isn't gone: scanned onto a list of where a copy is, one
 * marked gone is here again. → {lists: the ids it was put on, have: the mark it was given or '', back}
 */
export function scanOnto(book, edition, { target = [], have = '', lists, at = new Date().toISOString() }) {
  const was = HAVE.includes(edition.have) ? edition.have : 'keep';
  const onto = targetsOf(target, have, lists);
  const missing = onto.filter((id) => !(isStatus(id, lists) ? R.ownLists(book)[id] : edition.lists?.[id]));
  const back = !have && was === 'gone' && onto.some((id) => !isStatus(id, lists));
  const marked = have && have !== was ? have : '';
  if (marked || back) setHave(edition, have || 'keep', { lists });
  // A mark is a paper copy's, and a barcode is on a paper book.
  if (marked && !edition.format) edition.format = 'paper';
  for (const id of missing) putOn(book, edition, id, { lists, at });
  return { lists: missing, have: marked, back };
}
