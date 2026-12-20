# Notes while reading, and On this date: a plan

**Status, 2026-12-20:** written on Michel's "write a plan for marginalia and On this date", from
the outside reviewer's reply to his answer on the review of 3.16.1 (pasted in the session, not
committed). Questions for Michel at the end. Michel chose On this date first (2026-12-20):
release 1 built as 3.18.0 on branch claude/on-this-date, without the count of start days on
production (not asked for yet), and with `whenKnown` asked by On this date only (the journal,
calendar and Over the years keep their own tests of it for now); live since 2026-12-20.
**Notes dropped** (2026-12-20, Michel: "too much hassle … something I wouldn't ever do"): the
sections on notes below are kept as written, not to be built. Releases 2 and 3 are off, and so
are notes in On this date. Worth keeping from them: the kept shape (`fromReads`/`from_reads`)
drops a read's own fields that a review has no place for, so any new per-read field needs
`REVIEW_KEYS` on both sides.

The reviewer's revised order put *private marginalia* third and *On this date* fifth, after
reliability (3.17.0) and the storage and publication refactors. This plan takes the two features
on their own; it does not wait for the refactors, but it builds on the export policy 3.17.0 put in
place (`exportable`, `exported`).

## The principle first: known, inferred, unknown

The reviewer asked for this to be said outright before Folio makes more observations about a
life. Folio already acts on most of it: the journal and the calendar draw a read's period only
when it said when it started (journal.js, 3.6.0), *Read, I don't know when* is a read without a
day, and a book without a read is not an unread book (he has read most of the house without logging it). It has never
been written down in one place, and every new feature has had to find it again (the lifetime
plan's `keptFrom` and bulk days, the year deck's `readsOf`).

What Folio knows of *when*, from strongest to weakest:

1. **A day, known.** A read finished on 17 March 2004, said as that day, on a day that is not a
   bulk day.
2. **A span of days, known.** Started and finished on days both said. Only two such reads can be
   said to have overlapped.
3. **A year or a month.** "2004", "2004-03". Known to that precision, never placed on a day.
4. **A day logged, not read.** A bulk day: five or more reads ending the same day are the day the
   log was caught up, not the days they were read (25 such days, 171 reads, the lifetime plan).
   Treated as *read before that day*, with no day of its own.
5. **Read, no day.** *Read, I don't know when*.
6. **Nothing recorded.** Says nothing: not unread, not unloved.

What follows from it, for every feature from now on:

- A sentence names a day only from level 1, and a period only from level 2.
- Two reads overlapped only when both are at level 2 and their days cross. Nothing is inferred
  from a finish alone ("you were reading X at the same time").
- Levels 3–5 count in totals for their year (or for none), never on a day.
- Level 6 is never counted as anything.

**Built as:** one small function in `journal.js`, `whenKnown(read, bulk)` → `'day' | 'span' |
'month' | 'year' | 'logged' | 'undated'`, with `bulkDays` moved there from `wrapped.js`
(wrapped.js and lifetime.js import it back). The journal, the calendar, On this date and the
lifetime rules ask it instead of each testing dates their own way. A section *What Folio knows of
when* in `docs/development.md`, and three sentences in `docs/using.md` (Statistics), so it is
said to the reader too.

## On this date (*Op deze dag*)

What you were reading on this day in earlier years, with what you wrote about it.

### What the data allows

Counted on 2026-12-20 from the public library (`/api/public/mvuijlst`: 3,563 books, the ones on
public lists; start days are not in it):

- **1,474 reads with a day**, 120 without. 25 bulk days hold 171 of them, so **1,303 reads have a
  known day** (level 1), 1,070 of them with words.
- **352 of the 366 days of the year** have at least one read finished on that day in an earlier
  year. Half the days have three or more; the busiest has eleven. So On this date is almost never
  empty, and needs no fallback to nearby days.
- Today, 20 December: *The Fires of Heaven* (2013), *Getting Even* (2015), *Outlaw of Gor* (2021).
- **Catch-up years are a risk below the bulk floor.** 2021 has 236 reads on 191 days. Many are
  real days, but some days with two to four reads may be logging days too. 2011 and 2012 are the
  same (100 and 207 known reads). See question 4.
- **Start days** (level 2) are not in the public data. Production had about 430 reads with one on
  2026-12-18 (391 from Goodreads, 43 from `fill_started`). How many days a read was *going on*,
  and how often two overlapped, is to be counted on production before release 1 (with his OK).

### What it shows

For the day (today, or another chosen with ‹ ›), the earlier years with something, newest first,
each as *n years ago*:

- **Finished that day** (level 1): cover, title, writer, rating, and the first sentence of the
  review, with the rest one tap away (the book's page).
- **Started that day** (level 1, a start day said).
- **Reading through that day** (level 2 only): *you were on page… / halfway* is not said (no
  progress history is kept); just *reading since 2 December*.
- **Notes written that day** (once notes exist, release 3).
- **Given up that day.**

It never says *you were reading* from a finish alone, never shows a bulk day's reads, and never
places a year-only read on a day. Two books twenty years apart sit side by side without comment:
the juxtaposition is the point, and a sentence about it would restate what is on screen
(the rule from the lifetime plan's dropped release 3).

### Where

**At the top of Journal** (Statistics → Journal), as a band above the list: *Op deze dag*, the
day with ‹ › to move it, then the years. It follows the place and filters as the journal does
(`readFilter`): with *fantasy* chosen, only fantasy; on a writer's page, only that writer. Under
a single *Year read* it isn't shown (there is no earlier year in view). Hidden when the day has
nothing in view.

Nothing on the shelf itself (question 2).

### Building it

- **`journal.js`**: `onThisDay(books, day, { span, keep, bulk })` → `[{ year, ago, events }]`,
  using `eventsOf` and `periodsOf` for the reads going on, and `whenKnown` for what may be said.
- **`app.js`**: the band in `statsPage` when `journal.form === 'journal'`; ‹ › move the day and
  remember nothing (it opens on today). Covers from `coverEl`; a row opens its book page.
- **`styles.css`**: narrow first; one row per read, as the journal's rows.
- **Tests** in `tests/journal.test.mjs`: a finish on the day shows; a bulk day doesn't; a year-only
  read doesn't; a read going on shows only with both days known; 29 February shows on 29 February
  only; a filter narrows it; the current year is left out.

## Notes while reading (*Aantekeningen*)

Short private notes on one read: a quotation, a thought about a passage, a name to remember, a
question for later. Kept with the read and the edition read, shown again when the review is
written, never published.

### What a note is

On a read, `notes: [{ id, written, text, page?, time? }]`:

- `written`: when (ISO), the day of it local as the journal's days are;
- `text`: Markdown, as reviews (a quotation is `> …`);
- `page` (paper, e-book) or `time` (audiobook, the position: *3u 12m in*), optional, filled in
  from the progress box when the note is made and changeable;
- no kinds or tags: a quotation is said by its `>`, a question by its `?`.

A note belongs to a read, so a reread has notes of its own and the edition is the read's. A book
with no read going on gets notes on the read chosen (question 3).

### Where you see and add them

- **While reading**, on the book page: *Add a note* beside the progress form's Save. The form is
  the text and the page (or time), filled in from the progress.
- **On each read** in *Reads*: *3 notes* as a quiet line under the read; opened, the notes in page
  order (or as written, without pages), each with its page and day; *Add a note* there too, for
  a read that ended.
- **In the review form**, for that read: its notes in a fold above the text, open by default,
  each with *Quote* (puts it in the review as written, a quotation with its page). The review is
  still written by hand; nothing is copied unasked.
- **In the journal**, a note is an event of its own kind (*note*), with its first line, so *what
  happened* includes it. *Filter → Other* gets *Has notes*.
- **Search** finds words in notes (on the device; never on the public library).

### Private everywhere

| Destination | Notes |
|---|---|
| Sync, the server's history, a backup | yes: they are yours |
| The booklog (boeken.tsuk.org) | never |
| The public library and its visitors | never (`public.py` picks fields by name: tested) |
| Hugo, Eleventy, the HTML site, Goodreads CSV | never |
| JSON export | only with *Include notes* ticked (off) |
| Hardcover sync, the assistant | never |

Each row is a test that looks for a note's text in what goes out.

### The data underneath

- **reading.js**: `addNote(book, readId, note)`, `editNote(book, readId, noteId, fields)`,
  `dropNote(book, readId, noteId)`, each on one read by id, leaving the others as they are, as the
  3.6.1 operations do. Deleting a note has *Undo*; the server's history keeps it as well.
- **The kept shape** (`works.js` `toReads`/`fromReads`, `works.py` `to_reads`/`from_reads`)
  carries `notes` both ways: today a read's own fields that the kept shape has no place for are
  lost (only a review's extra fields travel, as `more`), and a read only a list speaks of is
  dropped altogether. `notes` goes into `REVIEW_KEYS` on both sides and keeps such a read. Fixture
  `fixtures/reads/notes.json`, both sides, as with `started` in 3.0.1.
- **Merging** (`merge3`) already merges lists of things with ids inside a read: two devices
  adding notes to one read keep both. A test in `tests/merge.test.mjs`, and one invariant: *a note
  written survives every step* in `tests/invariants.test.mjs`.
- **The booklog import** (`sync_boeken`, `onto_reads`) writes onto stored reads by id, so notes
  stay; its fallback converts the whole book, which now carries them. A test that an import
  leaves a book's notes as they were (an import has undone a data job before, 3.0.1).
- **Sync schema 6**: an app from before notes could lose them in an older path, so the server
  refuses its syncs, as for every shape change (release notes, *Old copies can't sync*).

## Releases

Each on the session branch first; what his data shows goes to Michel before `main`.

1. **The principle and On this date.** `whenKnown`, `bulkDays` in journal.js, the docs section,
   and the band in Journal. First, with his OK, a read-only count on production: start days,
   reads going on per day of the year, overlaps at level 2. No change to the data.
2. **Notes, underneath.** The operations, the kept shape both sides, merge, invariants, sync
   schema 6, the privacy tests. Nothing to see yet.
3. **Notes, on screen.** Book page, reads, review form, journal events, *Has notes*, search; and
   notes in On this date.
4. **Docs and README**: `docs/using.md` (book page, Statistics), the README's feature list, a
   picture of On this date for the README.

**Done when:** On this date shows something true on almost every day of his log and never a
bulk day or a guessed period; a note written on the phone is on the desktop after a sync, survives
a booklog import, and appears in no export, post or public page unless asked for.

**Not in this plan:** *What else was I reading* (from any read, what came before and after and
what overlapped: the calendar shows the overlaps already; a book-page line is the next plan),
personal landmarks on the timeline, an author's page as a chapter of a reading life.

## Questions for Michel

1. **Order.** On this date first (no change to the data, small), then notes? Or notes first, as
   the reviewer ranked them?
2. **On this date outside Statistics.** Only at the top of Journal, or also one quiet line on the
   shelf (*Op deze dag in 2013: The Fires of Heaven*), which opens it?
3. **Notes on a book you are not reading.** Only on a read (a book never logged gets no notes; its
   sentence is the place for a word about it), or may a note start nothing and belong to the
   book?
4. **Catch-up years.** Are the days in 2011, 2012 and 2021 the days you read those books, or partly
   the days you logged them? If partly, On this date leaves those years out (or every day there
   with two or more reads).
5. **Name.** *Aantekeningen / Notes* (plain, like *Door de jaren*), or *Kanttekeningen /
   Marginalia*?
6. **JSON export.** Notes only with a tick, as above, or never outside a backup?
