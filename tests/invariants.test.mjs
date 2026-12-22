// The invariants of a book's reads (the first four: outside review of 3.14.0, section 4), as properties: random sequences of
// what the app does to a book (reading.js, as app.js calls it), from every book of
// tests/readops-cases.mjs, each invariant checked after every step. A failure says the seed and the
// shortest sequence that still breaks it (the steps are shrunk one by one).
//
//   1. A read deliberately recorded survives what is done to the reading lists.
//   2. A read keeps its identity and its edition from its start to its end.
//   3. A review begun becomes one that can be published only by an intended completion of it, on
//      one device or across two (merge.js).
//   4. What is done to the read going on never changes an earlier read.
//   5. Every read keeps its id through the shape a book was kept in before, there and back (a server
//      job's change to something else took that way, and a reread lost its earlier review by it).
//   6. The day a read started, once said, corrected or taken off by hand, stays so: through that same
//      way there and back, and through the end of the read.
//
// Seeded, so a run is the same every time; FOLIO_PROPERTY_RUNS=20000 node --test tests/invariants.test.mjs
// looks further.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../reading.js';
import { toReads, fromReads, settle } from '../works.js';
import { merge3 } from '../merge.js';
import { readFileSync } from 'node:fs';
import { BOOKS, GROUP, NOT_KEPT } from './readops-cases.mjs';
import { putLists, READING } from '../places.js';

process.env.TZ = 'Europe/Brussels';
const RUNS = Number(process.env.FOLIO_PROPERTY_RUNS) || 1500;
const LONGEST = 8;

/** A small seeded generator (mulberry32): the same seed, the same sequences. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ───────────────────────── The steps ─────────────────────────
   Each as app.js takes it, its choices drawn when the sequence is made (`x`, a number in [0, 1), picks
   among what the book has when the step is done), so a sequence plays the same each time. `n` is the
   step's place: its day, and the ids a new read gets. A step returns what it may change on purpose:
   { edits: the read it was told to write into, ends: the read going on it ended }. */

const LISTS = ['to-read', 'reading', 'read', 'abandoned'];
const dayOf = (n) => new Date(Date.UTC(2026, 10, 1 + n)).toISOString().slice(0, 10);
const atOf = (n) => `${dayOf(n)}T08:00:00.000Z`;
const pick = (xs, x) => xs[Math.floor(x * xs.length)];
const reading = (b) => R.readingList(b) === 'reading';
const going = (b) => R.readGoingOn(b);

const STEPS = {
  start: (b, n, x) => { R.startReading(b, { at: atOf(n), ed: pick([null, 'e1', 'e2'], x), id: `k${n}`, group: GROUP }); return {}; },
  progress: (b, n, x) => { R.updateProgress(b, x < 0.5 ? { percent: Math.round(x * 100), pages: 40 } : { pages: Math.round(x * 300) }); return {}; },
  'Add review midway': (b, n, x) => {
    // The review form on a book being read: the words begun, else new ones (reviewTarget).
    const id = R.reviewTarget(b)?.id || `w${n}`;
    const written = R.editReading(b, id, { date: '', rating: x < 0.3 ? null : 1 + Math.floor(x * 10), text: `Begun ${n}.`, ed: going(b)?.ed ?? b.main ?? 'e1' }, { midway: reading(b) });
    return { edits: written?.id ?? id };
  },
  'Add review': (b, n, x) => {
    // The review form on a book not being read: the latest read with only its day, else a new review,
    // dated or not.
    if (reading(b)) return null;
    const target = R.reviewTarget(b);
    const id = target?.id || `a${n}`;
    R.editReading(b, id, { date: target?.date || (x < 0.5 ? dayOf(n) : ''), rating: 1 + Math.floor(x * 10), text: `Said ${n}.`, ed: target?.ed ?? b.main ?? 'e1' });
    return { edits: id };
  },
  'Mark as read': (b, n) => {
    const w = R.undated(b);
    const was = going(b)?.id;
    if (w?.begun && reading(b)) { R.finishReading(b, { review: w.id, group: GROUP, day: dayOf(n), at: atOf(n) }); return { ends: was, edits: w.id }; }
    const id = w?.id || `w${n}`;
    R.editReading(b, id, { date: dayOf(n), rating: 8, text: w?.text || 'Done.', ed: going(b)?.ed ?? b.main ?? 'e1' });
    R.finishReading(b, { review: id, day: dayOf(n), group: GROUP, at: atOf(n) });
    return { ends: was, edits: id };
  },
  'Mark as read, nothing said': (b, n) => { const was = going(b)?.id; R.finishReading(b, { review: null, day: '', group: GROUP, at: atOf(n), id: `d${n}` }); return { ends: was }; },
  'Did not finish': (b, n) => { const was = going(b)?.id; R.abandonReading(b, { day: dayOf(n), id: `g${n}`, group: GROUP, at: atOf(n) }); return { ends: was }; },
  'edit an earlier read': (b, n, x) => {
    // The pencil on a read that ended: its words and rating, its day and edition as they were.
    const ended = (b.reads || []).filter((r) => r.state === 'finished' || r.state === 'abandoned');
    const r = pick(ended, x);
    if (!r) return null;
    R.editReading(b, r.id, { date: r.date, rating: 1 + Math.floor(x * 10), text: `Edited ${n}.`, ed: r.ed });
    return { edits: r.id };
  },
  'its start day': (b, n, x) => {
    // The review form: the start day of any read said, corrected or (a third of the time) taken off.
    const r = pick((b.reads || []).filter((y) => !y.sentence), (x * 7) % 1);
    if (!r) return null;
    const day = x < 0.33 ? '' : dayOf(-30 + Math.floor(x * 10));
    if (day && r.date && day > r.date) return null;
    R.setStartDay(b, r.id, day);
    return { edits: r.id, started: [r.id, day] };
  },
  'on a list': (b, n, x) => { R.moveTo(b, pick(LISTS, x), { at: atOf(n), group: GROUP, id: `m${n}` }); return { lists: true }; },
  'off the reading lists': (b) => { R.leave(b, { group: GROUP }); return { lists: true }; },
  'not to read after all': (b) => { R.dropPlan(b, { group: GROUP }); return { lists: true }; },
  "read, I don't know when": (b, n) => { R.markReadUndated(b, { at: atOf(n), group: GROUP }); return { lists: true }; },
  'list chosen in the book’s form': (b, n, x) => {
    // The book's form: the lists as edited, a reading list among them (places.js putLists).
    const list = pick(LISTS, x), now = R.readingList(b);
    const entry = list === now ? R.listedRead(b).listed : { at: atOf(n) };
    putLists(b, null, { ...(b.lists || {}), [list]: entry }, { lists: GROUP.map((id) => ({ id, group: READING })), id: `f${n}` });
    return { lists: true };
  },
};
const NAMES = Object.keys(STEPS);

// Every case book, and the fixtures only reads can follow (readops-cases.mjs NOT_KEPT): these are about reads.
const START = [...BOOKS, ...[...NOT_KEPT].map((n) => [n, JSON.parse(readFileSync(new URL(`./fixtures/reads/${n}`, import.meta.url), 'utf8')).before])]
  .map(([name, book]) => [name, toReads(book)]);

function sequence(random) {
  const length = 1 + Math.floor(random() * LONGEST);
  return { book: Math.floor(random() * START.length), steps: Array.from({ length }, () => [pick(NAMES, random()), random()]) };
}

/* ───────────────────────── What is compared ───────────────────────── */

const ENDED = new Set(['finished', 'abandoned']);
const POST = ['boeken', 'url', 'sum'];
/** What a read is, without what the reading list says of it (`listed`) or how far it got. */
const core = (r) => ({ id: r.id, state: r.state, date: r.date || '', started: r.started || '', ed: r.ed ?? null,
  review: r.review ? { text: r.review.text ?? '', rating: r.review.rating ?? null, draft: !!r.review.draft } : null,
  ...Object.fromEntries(POST.filter((k) => r[k] != null).map((k) => [k, r[k]])), local: !!r.local });
/** A read that says something: a day, words or a rating written (not still being written), a post. */
const recorded = (r) => !!(r.date || (r.review && !r.review.draft) || POST.some((k) => r[k] != null) || r.local);
const byId = (b) => new Map((b.reads || []).filter((r) => !r.sentence).map((r) => [r.id, r]));

/**
 * The invariants between `before` and `after` a step that said `did`. → every one broken, each
 * as a sentence.
 */
function broken(before, after, step, did) {
  const out = [];
  const was = byId(before), now = byId(after);
  const listedBefore = R.listedRead(before);
  const edits = did.edits, ends = did.ends;
  // Words begun go with the book: a read holding them is one still going on, wherever a list puts the
  // book (reading.js putOn and setAside), so it is not a read that ended.
  const ended = (r) => ENDED.has(r.state) && !r.review?.draft;

  // 1. A read recorded and ended survives; only being written into changes it.
  for (const [id, r] of was) {
    if (!ended(r) || !recorded(r) || id === edits) continue;
    if (!now.has(id)) out.push(`1: the ${r.state} read ${id} is gone`);
    else if (JSON.stringify(core(r)) !== JSON.stringify(core(now.get(id)))) out.push(`1: the ${r.state} read ${id} changed: ${JSON.stringify(core(r))} → ${JSON.stringify(core(now.get(id)))}`);
  }
  // 1. Read or given up without anything said (the list says it) stays a read when the book is
  //    planned or started again: that it was read is worth keeping.
  if (listedBefore && ended(listedBefore) && !recorded(listedBefore) && ['reading', 'to-read'].includes(R.listOf(after))) {
    if (!(after.reads || []).some((r) => r.state === listedBefore.state)) out.push(`1: the ${listedBefore.state} read ${listedBefore.id} the list spoke of is gone`);
  }

  // 2. A read that is still there is the same read: its edition only changes when written into, or
  //    when a read planned (or taken up before anything was written) starts in another edition.
  for (const [id, r] of was) {
    const z = now.get(id);
    if (!z || id === edits) continue;
    const starting = step === 'start' || (r.state === 'planned' && z.state === 'reading');
    if ((r.ed ?? null) !== (z.ed ?? null) && !(starting && !recorded(r))) out.push(`2: read ${id} went from edition ${r.ed} to ${z.ed}`);
    if (ended(r) && !ENDED.has(z.state)) out.push(`2: the ${r.state} read ${id} is ${z.state} again`);
  }
  // 2. No two reads share an id (an id is what the sync puts two copies of a read together by).
  const ids = (after.reads || []).map((r) => r.id);
  if (new Set(ids).size !== ids.length) out.push(`2: two reads share an id after '${step}': ${ids.filter((x, i) => ids.indexOf(x) !== i).join(', ')}`);
  // 2. The read going on is the same read until it ends: it keeps its id and its start day. (Not the
  //    book's note standing in for it, `sentence`: that is the book's, its post on the booklog.)
  const goingBefore = R.readGoingOn(before), goingAfter = R.readGoingOn(after);
  if (goingBefore && goingAfter && !goingBefore.sentence && step !== 'start' && !ends && !did.started) {
    if (goingAfter.id !== goingBefore.id) out.push(`2: the read going on was ${goingBefore.id}, is now ${goingAfter.id}`);
    else if ((goingAfter.started || '') !== (goingBefore.started || '')) out.push(`2: the read going on started ${goingBefore.started}, now ${goingAfter.started}`);
  }
  // 2. The read that ends keeps the edition it was read in, whatever id it ends under (outside review
  //    of 3.14.0, 3.3: given up with nothing written, it lost it).
  if (ends && goingBefore) {
    const meant = (goingBefore.sentence ? before.main : goingBefore.ed ?? before.main) ?? null;
    for (const r of after.reads || []) {
      const prev = was.get(r.id);
      if (r.id !== edits && ENDED.has(r.state) && !(prev && ENDED.has(prev.state)) && (r.ed ?? null) !== meant) out.push(`2: read ${r.id} ended in edition ${r.ed}, read in ${meant}`);
    }
  }

  // 3. Words begun are no longer a draft only when that read is finished or given up, or written into
  //    as a review of its own.
  for (const [id, r] of now) {
    if (r.review?.draft && r.date) out.push(`3: read ${id} is dated but still a draft`);
    const prev = was.get(id);
    if (prev?.review?.draft && r.review && !r.review.draft && id !== edits && id !== ends) out.push(`3: read ${id}'s draft was completed by '${step}'`);
  }

  // 4. Everything but writing into it leaves an earlier read as it was: one that ended and isn't the
  //    one the list speaks of.
  for (const [id, r] of was) {
    if (r === listedBefore || !ended(r) || id === edits) continue;
    if (!now.has(id)) out.push(`4: earlier read ${id} is gone after '${step}'`);
    else if (JSON.stringify(core(r)) !== JSON.stringify(core(now.get(id)))) out.push(`4: earlier read ${id} changed after '${step}': ${JSON.stringify(core(r))} → ${JSON.stringify(core(now.get(id)))}`);
  }

  // 5. The way back and forth names no read anew, and leaves out none (as the book is stored: settled).
  const there = (b) => (b.reads || []).map((r) => `${r.id} ${r.state} ${r.date}`).sort().join(', ');
  const kept = settle(structuredClone(after)), back = toReads(fromReads(kept));
  if (there(back) !== there(kept)) out.push(`5: reads after '${step}' [${there(kept)}] came back as [${there(back)}]`);
  // 6. Its start day too; and a read that ends has the day it had while it went on, or none.
  const starts = (b) => (b.reads || []).map((r) => `${r.id} ${r.started || '-'}`).sort().join(', ');
  if (starts(back) !== starts(kept)) out.push(`6: start days after '${step}' [${starts(kept)}] came back as [${starts(back)}]`);
  if (did.started && (now.get(did.started[0])?.started || '') !== did.started[1]) out.push(`6: read ${did.started[0]} should have started '${did.started[1]}'`);
  if (ends && goingBefore && !goingBefore.sentence && now.has(goingBefore.id) && (now.get(goingBefore.id).started || '') !== (goingBefore.started || '')) out.push(`6: read ${goingBefore.id} started '${goingBefore.started || ''}', ended with '${now.get(goingBefore.id).started || ''}'`);
  return out;
}

/*
 * Problems a property finds that are left for a decision go here, by name, each a predicate on the
 * sentence and the step: a property passes over them, and each runs as a todo test of its own until
 * it is fixed. The four found when these were written (2026-12-20) were fixed in 3.15.2.
 */
const KNOWN = {};
const knownAs = (why, step) => Object.keys(KNOWN).find((k) => KNOWN[k](why, step)) || null;

/** Plays `seq`; → the first invariant broken that `keep` keeps, with the step it broke at, or null. */
function play(seq, keep = () => true) {
  const book = structuredClone(START[seq.book][1]);
  for (let n = 0; n < seq.steps.length; n++) {
    const [name, x] = seq.steps[n];
    const before = structuredClone(book);
    const did = STEPS[name](book, n, x);
    if (!did) continue;
    const why = broken(before, book, name, did).find((w) => keep(w, name));
    if (why) return { at: n, why, step: name };
  }
  return null;
}

/** The shortest sequence that still breaks it the same way: later steps cut, then each step left out in turn. */
function shrink(seq, found, keep) {
  const same = (w, step) => keep(w, step) && w.slice(0, 2) === found.why.slice(0, 2) && knownAs(w, step) === knownAs(found.why, found.step);
  let best = { ...seq, steps: seq.steps.slice(0, found.at + 1) };
  for (let i = best.steps.length - 1; i >= 0; i--) {
    const fewer = { ...best, steps: best.steps.filter((_, j) => j !== i) };
    const again = play(fewer, same);
    if (again) best = { ...fewer, steps: fewer.steps.slice(0, again.at + 1) };
  }
  return { seq: best, found: play(best, same) || found };
}

const told = (seq) => `${START[seq.book][0]}: ${seq.steps.map(([name, x]) => `${name} (${x.toFixed(2)})`).join(' > ')}`;

/** Runs of random sequences: → the distinct ways `keep` finds them broken, each with its shortest sequence. */
function search(seed, keep) {
  const random = rng(seed);
  const seen = new Map();
  for (let i = 0; i < RUNS; i++) {
    const seq = sequence(random);
    const found = play(seq, keep);
    if (!found) continue;
    const small = shrink(seq, found, keep);
    const kind = `${small.found.why.replace(/[\w-]*\d[\w-]*|\{.*$/g, '…')} @ ${small.found.step}`;
    if (!seen.has(kind)) seen.set(kind, `${small.found.why}\n  seed ${seed}, run ${i}\n  ${told(small.seq)}`);
  }
  return [...seen.values()];
}

function property(title, seed, which) {
  test(title, () => {
    const found = search(seed, (why, step) => which.includes(why[0]) && !knownAs(why, step));
    if (found.length) assert.fail(found.join('\n\n'));
  });
}

property('invariant 1: a read recorded survives every change of the reading lists', 1401, '1');
property('invariant 2: a read keeps its identity and its edition from start to end', 1402, '2');
property('invariant 3: a review begun is completed only by finishing, giving up or writing it as a review', 1403, '3');
property('invariant 4: what is done to the read going on leaves the earlier reads as they were', 1404, '4');
property('invariant 5: every read keeps its id through the shape kept before', 1406, '5');

for (const [name, seed] of Object.entries(KNOWN).map(([k], i) => [k, 1410 + i])) {
  test(`known: ${name}`, { todo: 'found by the invariants: to decide' }, () => {
    const found = search(seed, (why, step) => knownAs(why, step) === name);
    if (found.length) assert.fail(found.slice(0, 2).join('\n\n'));
  });
}

/* ───────────────────────── Invariant 3 across two devices ─────────────────────────
   One book, a few steps in common, then a few on each of two devices, put together (merge3) both
   ways. A review that can be published (not a draft, on a read that ended) has its words and its
   rating each from a copy where they were published too: never words still being written given the
   other copy's ending (outside review of 3.14.0, 3.1). */

function steps(book, list, from) {
  list.forEach(([name, x], i) => STEPS[name](book, from + i, x));
  return book;
}

test('invariant 3 across two devices: what can be published was finished on one of them, words and rating', () => {
  const random = rng(1405);
  for (let i = 0; i < RUNS; i++) {
    const shared = sequence(random), mine = sequence(random), theirs = sequence(random);
    const base = steps(structuredClone(START[shared.book][1]), shared.steps, 0);
    // Each device its own days and ids, as two devices make them.
    const a = steps(structuredClone(base), mine.steps, 10), b = steps(structuredClone(base), theirs.steps, 20);
    for (const prefer of ['theirs', 'mine']) {
      const { book } = merge3(base, a, b, { prefer, groups: [GROUP] });
      for (const read of book.reads || []) {
        if (!read.review || read.review.draft || !ENDED.has(read.state)) continue;
        const done = [a, b].map((x) => (x.reads || []).find((r) => r.id === read.id)).filter((r) => r?.review && !r.review.draft && ENDED.has(r.state));
        for (const key of ['text', 'rating']) {
          if (!done.some((r) => (r.review[key] ?? null) === (read.review[key] ?? null))) {
            assert.fail(`3 (merge, ${prefer}): read ${read.id}'s ${key} ${JSON.stringify(read.review[key])} was finished on neither copy\n  run ${i}\n  base ${told(shared)}\n  mine ${mine.steps.map(([n]) => n).join(' > ')}\n  theirs ${theirs.steps.map(([n]) => n).join(' > ')}`);
          }
        }
      }
    }
  }
});
