// Which lists a book and its copies are on, and whether a copy is still here: putting a book on a list
// (off the others of its set), the lists chosen in a form or for a selection, a copy marked "can go" or "gone", and a
// barcode scanned onto a place or a mark. Pure, no DOM and nothing saved: app.js does that around
// these. `lists`: the user's lists, [{id, group}]. A reading list is the read's it speaks of
// (reading.js); any other list is the copy's (the edition's `lists`).
import { STATUS, OPEN, localDay, mainEdition, placeEdition } from './works.js';
import * as R from './reading.js';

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

/**
 * Moves the copy a row shows (`shown`) to list `id` of the either-or set `members`, or with no `id` to none
 * of them. The other copies of the book stay where they are, with their notes (review of 3.27.0, 1.1).
 */
export function moveCopy(book, shown, id, members, { lists, at }) {
  const copy = placeEdition(book, shown), kept = placesOf(book, shown, members)[id];
  for (const e of new Set([copy, shown])) {
    if (!members.some((l) => e.lists?.[l])) continue;
    e.lists = Object.fromEntries(Object.entries(e.lists).filter(([l]) => !members.includes(l)));
    if (!Object.keys(e.lists).length) delete e.lists;
  }
  if (!id) return;
  copy.lists = { ...copy.lists };
  putOn(book, copy, id, { lists, at: kept?.at || at });
  if (kept?.note) copy.lists[id].note = kept.note;
}

/**
 * Puts the copy a row shows on list `id`, one that is in no set. A list that asks for a note (lent to whom)
 * speaks of one copy: this one gets it, whatever another copy of the book is on. Any other list a copy of the
 * book is on already has the book.
 */
export function addToList(book, shown, id, { lists, note = '', at }) {
  const copy = placeEdition(book, shown);
  const elsewhere = (book.editions || []).some((e) => e !== copy && e.lists?.[id]);
  if (elsewhere && !note && !find(lists, id)?.noteLabel) return;
  copy.lists = place({ ...copy.lists }, id, { lists, at });
  if (note) copy.lists[id] = { ...copy.lists[id], note };
}

/** Marks whether copy `e` is here; gone, it is taken off the lists of where it stands (any set but the reading lists). */
export function setHave(e, have, { lists }) {
  if (have === 'go' || have === 'gone') e.have = have; else delete e.have;
  if (have !== 'gone' || !e.lists) return;
  e.lists = Object.fromEntries(Object.entries(e.lists).filter(([id]) => !isPlace(id, lists)));
  if (!Object.keys(e.lists).length) delete e.lists;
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
