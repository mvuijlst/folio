# A fresh look at 3.21.2: a plan

**Closed on 2026-12-22, at 3.27.0** ([F-201](../decisions.md#f-201)). Stages 0 to 3 and 5 are built, stage 5
but for the journal's rows of controls on a phone, which stay. Of stage 4 are done the moves the features
needed; of stage 6 all he chose. What is left below is not work that waits: it is here for whoever comes to
that code, or asks for one of those features again.

**Status, 2026-12-21:** written on Michel's "Write the plan first", after he asked for a fresh
look at the project: "Are there opportunities for refactoring? Should I be concerned about the
huge app.js and the very large css file? Do you have input about the UX/UI? Any ideas for
features?" Michel answered the ten questions the same evening; his answers are at the end, and
the three rules of stage 4 are in `CLAUDE.md`. The VPS visit of answer 7 was made the same evening,
and production was looked at (answer 6): no book has two reads under one id, 18 reads carry the
id `<book>-open` (17 planned, one being read) and are the ones stage 0 protects; the book with
original language `myz` is right (a Mandaean text), so only the name of the language is missing.
Stages 0 (3.21.3), 1 (3.21.4), 2 (3.21.5) and 3 (3.22.0) are built, and of stage 5 the four points
moved up (3.23.0) and the eight fixes left of it (3.25.0), his three features of stage 6 (3.24.0), the Dutch words (3.25.1), six of the seven matters of taste (3.26.0, [F-197](../decisions.md#f-197)), and three more of stage 6 with
the parts of stage 4 they needed (3.27.0, [F-198](../decisions.md#f-198)); the rest is not, and won't be from this plan.

The same evening an outside reviewer read the plan against 3.21.2 and endorsed it, with
amendments. Each was checked against the code. The ones that sharpen a stage are folded into
it, marked *(review)*. The ones that change what comes first, or are a choice of words or features, were
questions for Michel, under *Questions from the review* at the end; he answered them the same
evening.

## How this was made

Thirty-one readers went over 3.21.2 (commit 7e83490): six read `app.js` range by range, the
others took its measurable shape, the stylesheet, the other modules, the server, the tests and
the release ritual, performance, four sides of the UX, and features through three lenses. Every
finding was then checked against the code by a second reader, and the feature ideas by a judge
who looked for what exists already and for what was decided before
([decisions.md](../decisions.md)). On the question of the two big files, three readers argued
three assigned positions (leave it, split by feature, move the logic out) and a fourth weighed
them, opening every line the answer rests on.

Where this plan says *measured* or *reproduced*, a reader ran it: in node, in headless Chrome on
a copy of the app, or on the public library at `/u/mvuijlst` (3,563 books). Where it says
*read*, it was read from the code and not run. Line numbers are those of 3.21.2 and will move;
the function names will not.

## The short answer

**Do not split `app.js` or `styles.css`.** Their size is a number, not a problem:

- `app.js` (11,678 lines, 701 KB) compiles in 20 to 25 ms and is 254 KB on the wire, once per
  release, then served from the service worker's cache. A redraw of 3,563 books takes 47 to
  65 ms. It holds one dead function and writes no `innerHTML` anywhere.
- `styles.css` (1,799 lines, 109 KB) is 24 KB gzipped. Two of its 499 classes are unused. It has
  three `!important`, all justified.

A split by feature is possible in plain ES modules and is still the wrong trade now:

- Nothing can move until a shared core exists (the DOM helpers, translation, the shelf arrays,
  the sheet, storage). The largest step of that core moves `writeBooks`, the two-tab `DB.put` and
  the sync marks: the code that holds the fixes of five outside reviews.
- What would move after that is view code, which gains no test by moving and is the least tested
  code in the project.
- It would not end what sessions collide on. That is the version line in `index.html`, the
  release notes, `lang-nl.js` and the shared git index, not `app.js` as a file.
- It would be about thirteen releases with nothing to see or use.

Think again when one of these holds: a second developer; a change to one feature that keeps
needing several unrelated parts of `app.js` understood first; or a session breaking an unrelated
page because of the shared scope. (A line count was given here first; the reviewer's sign is the
better one, since length alone costs nothing.) Stages 1 and 4 below are what a split would need
first in any case.

**What is worth being concerned about** is narrower, and each part has a cheap remedy:

1. **Rules that decide what is stored, exported or listed sit in closures that node cannot
   import.** This is where the project's bugs have been. The export policy has no test. Replacing
   a book in memory is done with care once (`intoPlace`) and without it in four other places.
2. **62% of `app.js`'s top-level functions are run by no test**, and both browser scripts run in
   English at 1,100 px, while Folio is used in Dutch on a phone. Statistics, Export, Backup and
   restore, Roles and bulk edit are opened by no test at all.
3. **Growth.** `app.js` went from 9,864 to 11,678 lines in a week. A rule for new work holds
   that; surgery on old code does not.

## Stage 0: a reread can lose its earlier review

**Built as 3.21.3, 2026-12-21.** The three invariants hold in both languages. What was done differently,
or found on the way:

- The id goes on the list's entry (`lists.reading.read`) only where the way back would guess
  another, so a book that needs none is kept exactly as before.
- Jobs lay their change beside the stored reads in one place (`works.onto_stored`, behind
  `store_unedited` and `save`), not each job by itself.
- Random histories found two more cases: of two reads that ended without a day one went, and a
  reread rated without a day got an empty read beside it. Same cause, same remedy.
- `intoPlace` is in `works.js` with tests, called by `applyRemote` too (the first half of stage 4,
  item 2; `putBack`, `mergeAside` and bulk edit's Undo still do it their own way).
- **The look back:** 2,280 earlier versions of 4,117 books, from 2026-12-18 on, the day books were
  first stored with reads, so all the time there was for it. No version has two reads under one id
  and no review was lost. The nightly copies were not needed. On today's shelf the old and the new
  conversion give the same reads for all 4,012 books: the fix came before the damage.

What follows is the finding as it was written.

The one finding that can lose data. Reproduced in node on both sides.

Since 3.16.1 a read started in Folio keeps its id `<book>-open` when it ends. When the book is
started again, the device gives the new read a fresh id (`freeId` in `reading.js`). But `toReads`
(`works.js:820`) and `to_reads` (`works.py`) name a read that only its list speaks of
`<book>-open` without asking whether that id is taken. So any round trip through the kept shape
gives the book two reads with one id. Server jobs make that trip whenever they write a book
through `Book.data`: cover adoption after a sync (`covers.py`), the `fill_*` commands,
`add_tags`, `set_categories`, `apply_fixes`.

When that copy reaches a device, `applyRemote` and `intoPlace` match incoming reads to the
device's own objects by id. Two reads with one id get the same object, and the second overwrites
the first: the finished review is gone. (The last step was reproduced by a checker with the loop
taken from `app.js`; the first two by three readers independently.)

It needs a book finished in Folio since 3.16.1 and then started again or put back on To read,
so it is rare today and becomes less rare with every reread.

*(review)* The reviewer reproduced it independently with Folio's own functions and `intoPlace`:
start, review, finish, start again; after the round trip both reads are `test-open`, are one
object, and the review is gone. They also found a quieter case with no collision at all. An
open read with no review is not kept as a read in the stored shape, only as its list entry, so
the way back names it `<book>-open` again. A reread's open read `s2` comes back as `test-open`.
Its id changes under a job that touched only a cover (read in `toReads`: the open read is
rebuilt whenever no review carries it). Since 3.19.0 that id is part of an address:
*Rond deze datum* puts `book|read|day` in the URL (`aroundRead`). So the fix must keep ids,
not only make them unique. Three invariants:

- every read of a book has an id no other read of it has;
- a read keeps its id through any change that is not about it;
- a change to a cover, a tag, a category or an edition leaves the reads exactly as they were.

To do, both sides in one release:

- `toReads` / `to_reads` take `<book>-open` (and `<book>-<status>`) only when no read has that
  id, as `freeId` does; and an open read's id survives the way back (kept on its list entry, as
  `started` is), so it is not renamed.
- Server jobs that change only editions write `stored['editions']` and leave the reads alone;
  `covers.adopt` first. Better still, `Book.save` and `BookQuerySet.update` lay a change onto the
  stored reads (`works.onto_reads`) instead of rebuilding them.
- `applyRemote` and `intoPlace` hand each local read out once, so a duplicate id can never make
  two reads one object. `W.settle` gives a second read with a taken id a new one.
- A server test that runs a job write over a reread and checks all three invariants; the JS
  invariants get their twins in `test_works.py`, and a node test runs the round trip for a
  reread, a reread with no review yet, and a book on To read after a finished read.
- Look on production for books that already have two reads with one id. Read only, on his
  go-ahead. *Done 2026-12-21:* none today.
- *(review)* Look back as well, because a lost review leaves no duplicate behind once it has
  been overwritten. The server keeps a book's last 20 versions and every one of the last 30
  days (`BookVersion`), and the nightly copies on his PC go further. In each, find a finished
  read whose review has words in one version and none, or another read's, in the next. Read
  only. What it finds is shown to him before anything is put back.

## Stage 1: nets, before anything moves

**Built as 3.21.4, 2026-12-22.** No app code changed but the dictionary, which had to pass its own
test: six doubled entries and 25 unused ones are out, and `Type the ISBN` has the Dutch decided for
it (F-195). Each check was seen to fail on a copy of the app broken on purpose. Different from what
is written below, or found:

- The walk also looks for English left standing where there is Dutch for it, and what it knows to
  be wrong is in its list `KNOWN`, which must shrink: an entry that no longer happens fails it.
- **Found, for stage 2:** buttons that don't fit beside one another in Dutch. At 375 px with
  ordinary text the bulk sheet is 92 px too wide: *Vervangen*, of *Toevoegen / Verwijderen /
  Vervangen*, is off the screen. At 360 px with the text at 125% also: the Filter sheet's *Toon
  1244 boeken*, *Niet uitgelezen* and *Schrappen* on a book's page, *Weggooien* when a form is
  left, *Exporteren voor Goodreads…*, and the Statistics tabs known already.
- **Confirmed, for stage 5:** a save refused says why below what is on screen (a book without a
  title, also on the desktop; a review with nothing in it).
- Not done: the test run on every branch, which was only *if* wanted.

What follows is the stage as it was written.

**In the node tests** (`tests/page.test.mjs`, and a new `tests/lang.test.mjs`):

- Copy every root `.js` to a temporary `.mjs` and run `node --check` on it. A duplicate `const`
  passes as `.js` and fails as `.mjs`; today only the deploy catches that, after `main` has
  moved.
- Walk every root module for static and dynamic imports, and require each in both lists of
  `sw.js`. Today's test reads only `app.js`'s static imports and misses `screensaver.js`,
  `wrapped.js` and `wrapcards.js`.
- The first heading of `docs/release-notes.md` starts with `APP_VERSION`.
- A name exported by one module and called bare in a file that neither imports nor declares it
  fails. A prototype ran in 0.2 s with two false reports to allow for. This is the failure every
  later extraction can cause.
- The Dutch dictionary: every literal `t()` key has an entry, no key twice, no entry unused.
  Today 6 keys are there twice, two of them with different Dutch (`Type the ISBN`: *ISBN typen*
  and *Typ het ISBN*; `Looking…`: *Aan het zoeken…* and *Zoeken…*), and about 25 are used
  nowhere.

**In the browser scripts** (`tests/e2e`):

- `regressions.mjs` spends 75 of its 87 seconds waiting five seconds per click in a background
  tab, 37 seconds from its own watchdog. `Page.bringToFront` before each click brings it to 23
  seconds (measured).
- One new scenario: in Dutch at 375 by 812, open every place and every sheet (the filter sheet,
  the order, Statistics in each form, a series, a writer, a book's forms, the cover room, every
  Settings page). In it: choose one filter value and one left-out value and check the counts,
  apply a tag to two selected books and undo it, press Continue in Export for JSON and for
  Goodreads. After each step: no page error, and nothing wider than the window.
- *(review)* The same walk in three settings: Dutch at 375 by 812 (a phone), Dutch at 360 by
  800 with the text enlarged (the tightest), and Dutch at 1,920 by 1,080 (the desktop answer 10
  widens). After each step, besides the two checks above: the sheet's main button is on screen;
  a refused save shows its message on screen; Back returns to the place, the search and the
  scroll it left. Two more checks wait for the stage 5 fix they test: focus enters a sheet and
  comes back on close, and enlarged text hides no control. Written before that fix, they would
  only fail.
- `journey.mjs` fails on a page error; today it only prints it.
- If session branches are to get the test run: `deploy.yml` on every branch with the deploy job
  on `main` only. The workflow's concurrency group must then move to the deploy job, or branch
  runs queue behind deploys.

## Stage 2: small things that are wrong

**Built as 3.21.5, 2026-12-22**, all of it but one line on the server. Different from what is written
below, or found:

- The dead declarations went first, alone: the computed style of everything visible is the same
  before and after at five widths in both themes, and the pictures of the walk differ no more than
  two runs of one version do.
- Measured on 3,563 books: a redraw while searching 88 → 43 ms, Charts 461 → 160 ms. At a phone's
  speed a key took 1.1 s, so the pause is in: the shelf is drawn 120 ms after the last key. Two
  hundred books written by another tab are 2 drawings and 0.6 s, not two hundred.
- Buttons that don't fit beside one another go under one another (`.btn-row` wraps), which mended
  every overflow the walk knew but the Statistics tabs and the bulk sheet; those two wrap as well.
- The booklog job on a quiet run: 4.1 → 1.1 s on 1,500 generated posts and 4,000 books.
- **The two chores this left on the VPS are done, 2026-12-22** ("The two server chores"): nginx no longer adds
  `Cache-Control: no-store` to `/api/public/`, so a second visit to an unchanged library is a 304 without a
  body instead of 1.23 MB, and `setup-public-library.sh` leaves the line out too; the five commands taken out,
  and the older `set_paper`, are gone from the server as well, as a deploy removes nothing.

What follows is the stage as it was written.

**In the app**

| What | Where | Note |
| --- | --- | --- |
| A sync that changes the open book redraws its page over a number being typed | `applyRemote`, `app.js:1314`; also 1418, 1433 | Line 316 has the `!sheet.edited` guard, these lack it. Against *never lose typed text*. Read, not reproduced. |
| Release notes in the app are as old as the last time they were opened, and opening them raises a false "A new version is ready" | `sw.js:9` | `docs/` is not in `BYPASS`, so the worker answers from its cache. Reproduced. |
| Opening Release notes leaves a history step behind | `openReleaseNotes`, `app.js:10133` | The third argument of `pageHead`. Reproduced. |
| Two places read the reading status from `book.lists`, empty since 3.13.0 | `app.js:11127`, `7562` | Use `R.ownLists`. |
| "Book dropped" is said before the write | `confirmDrop`, `app.js:8030` | `confirmDelete` awaits since 3.19.1; its twin does not. |
| *Look up* leaves its button disabled after a failure | `app.js:3782` | `e.currentTarget` is read after an `await`, when it is null. |
| A cover query turns an ASIN into a junk ISBN | `app.js:6729`, `6873` | Use `codesOf`. |
| Undo of *Edition added* and *Edition in the Trash* leaves the open page holding detached editions | `app.js:6939`, `6951` | The Undo does not redraw. |
| `putBack` can put a book in the wrong array when its Trash state differs from the copy | `app.js:435` | |
| *All on To read* in the series window redraws the library once per volume | `wantVolumes`, `app.js:3820` | One `saveBooks` and one redraw. |
| One dead function | `fromOpenLibrarySearch`, `app.js:2123` | |
| Languages the browser has no Dutch name for show as codes: GRC, ANG, NON | `MAIN_NAMES`, `app.js:1998` | `myz` (Classical Mandaic) is right for its one book, and needs a name too. |
| Counts are *3563* in the chrome and *3.563* in Statistics | `plural`, `app.js:115` | Check the selection bar and the sidebar in Dutch afterwards. |

**In the stylesheet**, fixed where they stand, with no rule moved:

- Eight declarations have never applied, because a modifier class is written above its component
  and loses on line order: `.active-filter` (224) to `.chip` (1030), `.series-fields` (523) to
  `.field-row` (722), `.span-head h3` (230) to 786, `.progress-line` (184), `.facet` (227),
  `.active-filters` (223), `.volume-want` (508), `.trash-row` (846). Two would be visible if they
  worked: active filter chips tinted, and Series / Number as `1fr 96px` instead of half and half.
  Each was already dead in the commit that added it, so the screen as it is, is the look he has
  approved by use. Default: delete the dead declarations. To make one live, write it as a
  compound selector (`.chip.active-filter`). *(review)* Declarations, not rules: most of these
  selectors also carry properties that do apply (`.active-filter` its layout), and those stay.
  Screenshots before and after, in both themes at a phone and a desktop width, must not differ
  by a pixel.
- The logo's shadow lands on the calendar's legend dot (`.mark`, 177, on `cal-swatch mark`).
- In the phone's *Meer* sheet the last row is styled as *Edit lists* whatever it is (331): a
  visitor's *Series*, or the last saved search. The place you are on is not marked there either.
- With reduced motion on, the scanner's line and the spinners run at 0.01 ms, endlessly (1358):
  add an iteration count of 1, and let the spinner turn slowly on purpose.
- About 20 dead lines: `.edition-cover`, `.original-picker`, what is left of the old list strip.
- In the light theme `--faint` is 3.2 to 3.9 to 1 on its three grounds, and it is the colour of
  every row's meta line. `#6a6495` would clear 4.5 on all three. His call; dark is untouched.
  *(review, recalculated)* 5.43 on white, 4.98 on the page, 4.54 on `--surface-2`: the last is
  close, so no opacity may be laid over faint text there.
- The Statistics tabs overflow the page in Dutch at 320 px, and at 360 px from 115% text size.

**On the server**

- `latest_read` in `works.py` looks at a book's reviews only, `latestRead` in `works.js` at its reads
  where it has them, so `settle` can give a read that names no edition another one on the server
  than on the device (17 of 12,000 generated books; none on the shelf). Found in stage 0.
- *Done 2026-12-21:* the admin's sign-in page had no limit on attempts and went round the one on
  the app's own sign-in. nginx now gives it ten requests at once, then one a minute per address.
- The two-minute booklog job, on a run with nothing to publish, parses every post's YAML twice
  in the pure-Python loader and walks every book through `has_old_books`, which guards a
  conversion that ran once on 2026-11-16. Three one-line changes.
- *Done 2026-12-21:* the booklog timer and service, the nginx site and the gunicorn unit existed
  only on the VPS. They are in `server/vps/` now, and `docs/server.md` says what the site file
  holds, the rule that keeps `/server/` from being served among it.
- `requirements.txt` has lower bounds only and the deploy never upgrades, so CI tests one set of
  versions and production runs another. Pin what CI passes with.
- A backslash in a public library's title makes its page answer 500 (`views.py:478`: the title
  is used as a `re.sub` replacement).
- The public library never gets a 304: nginx makes the ETag weak and the view compares it
  exactly, so every visit downloads 1.43 MB. nginx also adds `no-store` there.
- The deploy removes nothing. *Done 2026-12-21:* three tesseract language files taken out of
  the repository on 2026-11-16 (4.9 MB) and `CLAUDE.md` were still served; they are removed, and
  the deploy leaves `CLAUDE.md` out. Still open: `.gitignore` lacks `Folio-*.md` and
  `.claude/worktrees/`.
- Three quarters of the server test time is password hashing (504 s against 131 s with a fast
  hasher for tests, measured on this PC).
- Five management commands are finished one-offs (`to_works`, `list_to_have`,
  `mark_cover_photos`, `drop_thumbs`, `fill_started`), with three test files that exist only for
  them. Each writes through `Book.data`, the path of stage 0.
- *Done 2026-12-21:* nginx compressed at gzip level 1; at level 6 `app.js` is 208 KB on the wire
  instead of 254 KB.

**Speed**, all measured on 3,563 books:

- `W.twins(books)` runs inside `facetsOf` on every redraw, only to offer *Possibly the same
  book*: 34 to 53 ms, the largest single part of a redraw. Work it out when first asked.
- Date and number formatters are rebuilt on every call: 13 to 25 ms of every list redraw, about
  190 ms of every Charts redraw. One shared `Intl` formatter each.
- The search redraws on every key with no pause: 63 to 120 ms a key on a desktop, 0.4 to 1 s at
  a phone's speed. Do the two above first, measure again, then add a short pause if still needed.
- A second tab redraws the whole library once per book written elsewhere: 200 books froze it for
  18.5 s. Gather the redraws into one; leave the merge itself alone.

## Stage 3: finding a book

**Built as 3.22.0, 2026-12-22**, all of it. Different from what is written below, or found:

- He has no saved searches, so none changed. Compared over the public library (3,563 books): of
  2,026 searches made from its titles, writers and series none lost a book; a writer's surname with
  a word of the title found 62 of 1,737 books before and finds all of them now.
- The reason stands first on the row's line, not last: on a phone the end of the line is cut off.
- The note of a list gives no reason: the row already shows it (*Lent out: Jan*). The original title
  and a category do, being searched now as well.
- Searches of small common words find much more through the reviews: *de zee* 29 books before, 346
  now, against 29 for *"de zee"* between quotes.

The weakest flow, found independently by four readers and at the top of the feature list. It is
one design and one release, because every part changes the same forty lines (`searchText`, the
filter in `renderLibrary`, the empty line, the count):

- **Words in any order.** Today the search is one run of characters over title, then writer,
  then series: *pratchett guards* finds nothing. Measured on the public library: surname plus a
  word of the title fails for about 19 books in 20. Each word must occur somewhere; a quoted
  phrase keeps today's meaning.
- **Tags, categories and the original title are searched**, in both languages. Today only 26% of
  book and tag pairs can be found by typing the tag's word: *young-adult* is on 115 books and
  typing it finds none.
- **A tag can be opened**: on a book's page it is a link to `#/tag/<slug>`, a place like a
  writer's, with the list, covers, cards and Statistics. Not a filter with 704 chips.
- **A search that finds nothing in a place says what the shelf has**: "3 in Alle boeken", as a
  link that keeps the search. It compares with what is off screen, so it does not restate.
- **The search box stays** in a place with fewer than eight books. Today it goes (`app.js:4031`),
  and *Lezende* has exactly eight.
- **How many were found** is said beside the active filters. Take `aria-live` off `main`, which
  today queues the whole redrawn list for a screen reader.
- `/` puts the cursor in the search on a desktop.

Saved searches store what was typed and run through the same test: words in any order can only
widen what a saved search of several words finds. To be said in the release notes.

*(review)* Three more, all of them in the same forty lines:

- **The search cache must follow the terms.** `searchText` keeps its text per book while
  `book.modified` is the same. Once tags and categories are searched in both languages, renaming
  a tag or its Dutch name changes what should be found without changing a book.
  `termsChanged()` clears the search cache too.
- **Saved searches before and after.** A test runs every saved search on a copy of his shelf
  with the old search and the new one, and lists every book that comes in or goes out, with
  searches of several words, hyphens, apostrophes and quotes among them. What changes is shown
  to him in the release, not only said.
- **Why a book was found**, where the page cannot show it. Reviews and lending notes are
  searched today already, and tags and categories widen it further: *Asimov* finds his books,
  books about him, an anthology, and a novel whose review names him. The order stays the one he
  chose (place, filters, order); a row found only through its review, a note or a tag says so in
  its meta line, *in bespreking*, *in notitie*. Ordering by relevance would have overridden
  the Order button; he chose the mark (answer 4 of the review's questions).

## Stage 4: rules into tested modules

One extraction per release, never with a change in behaviour, the function keeping its name
through an import or a one-line wrapper so that another session's patch still applies.
*(review)* Not six releases in a row: each is done just before the first change that touches
its code, so it has a purpose and a test to serve (the review form's save decision before the
start-day field, the export policy before exporting what the view shows, `intoPlace` with
stage 0). Ranked by bug history, for when nothing else decides:

1. **ISBN and date parsing** into `isbn.js`: `isbn13Valid`, `toIsbn13`, `normDate`, `parseIsbn`,
   `findPrintedIsbn`, `readingPlan`. Every scan, typed ISBN and OCR read goes through them and no
   test names one. `toIsbn10` is `national.js`'s `isbn10` letter for letter. One `minutesOf` (the
   copies in `app.js` and `wrapped.js` already cost a double edit in 3.21.2).
2. **One way to replace a book in memory**: `intoPlace` into `works.js` with tests, called from
   `applyRemote`, `putBack`, `mergeAside` and bulk edit's Undo, which today each do it their own
   way, three of them dropping the identity of editions and reads. One guarded
   `redrawOpenBook`. `asItIsNow` (the rule that stops an earlier version from republishing a
   post) with a test. This is the class of the review lost on 2026-12-05.
3. **The review form's save decision** into `reading.js`. Three outside reviews each added a
   branch here that only Chrome can reach. Lines 8505 to 8536 of `openReviewForm` use plain
   values only.
4. **The export policy** into `exports.js`, with a table test: list ticked or not, review begun
   or finished, reviews on or off, drafts on or off, over JSON, the Goodreads CSV and the site
   entries. Two reviews found leaks here and the fix in 3.17.0 shipped without a test. One of the
   three exports takes `book.rating` directly where the others go through `exportRating`
   (`app.js:9011`): to be fixed as a commit of its own.
5. **`putLists`** into `reading.js`, so that the invariants test runs the real function and not
   its hand copy of one of the three branches.
6. **Bulk edit's rules for changing a book** into `bulk.js`: lists, the place onto the paper
   copy, authors, categories, tags. The one place that writes hundreds of books at once has no
   test, and it put a place list on the wrong edition for 15 books on 2026-11-19.

**How far (3.27.0):** move 3 is `reading.js saveReview`; 4 is `exports.js` and `goodreads.js`; 5 is `places.js`,
which the invariants test runs. Of 2, `intoPlace` is used everywhere and `asItIsNow` has no test yet; of 6 only
Undo has moved (`bulk.js`). Move 1 isn't done. With the plan closed these are no task of their own: each is for
the next change that touches its code, by the rule for new work in `CLAUDE.md`.

Left where they are until a bug brings a session there: the sync-state rules (each keeps its own
`store.set`, and a moved rule that loses it is silent until a reload), the filters (the one move
that changes signatures, with no bug on record), the adding flow (interleaved with writes and
toasts, and the camera cannot run in headless Chrome).

**The rule that holds the growth**, for `CLAUDE.md` or `docs/development.md` if Michel agrees:

- A rule that decides what is stored, sent, published, exported or listed is written in a module
  with a node test and called from `app.js`, never inside a sheet's closure.
- A CSS modifier that must beat its component is written as a compound selector under that
  component's banner, not at the end of the file.
- `docs/development.md` says how things are now, never since when. It has become a second
  changelog: 34 version numbers in 303 lines, one table cell of 2,928 characters.

Also worth a pass, comments only: several banners in `app.js` mislead (the account code sits
under *Where details come from*, the forms under *The cover*), and `styles.css` has no banner
for its last 350 lines of eight features.

## Stage 5: UX, each on his say

**The four points moved up (order, 5) are built as 3.23.0, 2026-12-22**: the start day, error
messages on screen, focus in sheets, another edition by hand. **The other eight points are built as 3.25.0,
the same day** ("The eight fixes"). The Dutch wording is 3.25.1, and six of the matters of taste 3.26.0. Found while building the four:

- The import also lost a start day corrected to later than the date of the *Reading* post.
- A start day not known has to be said (`started: ''` on the list entry), or the day the book went to
  *Reading* comes back at every conversion. Said nowhere, a read finished without a word or a day
  also looked like one its list had made, and was dropped beside an earlier read (random histories).
- Closing a book changes the address, which draws the shelf again: the focus given back was lost
  with the row. The shelf now keeps the focus on a book it draws again.
- Another edition by hand keeps the format and the language of the one beside it (Claude's call).

Of the eight (*Claude's call* where nothing else is said):

- Another place stays in Statistics, as he had answered (F-193, 4).
- A review with a day puts a book on no reading list on *Read* ([F-196](../decisions.md#f-196)). Only for a day given now:
  a correction of an old review leaves a book he took off *Read* alone. Without a day it says nothing of when, so nothing changes.
- The format isn't obligatory in *Describe it*: a book only on *To read* has no copy to say it of. The 19 of the
  public library are under *Needs attention*, *Without a format*.
- The late Undo is in the bar of *Select*, for bulk edit and *Categories*. Straightened covers, roles and
  series names keep the Undo of their message only. A cover can be straightened again from its photo.
- To a visitor the sentences are written without a person (*2025 in boeken*, *de trouwste schrijver*): the page
  doesn't know what the owner is called.

What needs no change, in the readers' words: places, filters and order; scanning with no taps
per book; one tap with Undo for every status change; never losing typed text; Statistics
following the place, the filters and the search. Leave those.

*(review)* A caution for this whole stage: that he has used a screen for months shows it is
familiar, not that each detail of it was chosen. This plan argued that way once (the dead CSS
"approved by use"). Where a detail was never decided, ask; [decisions.md](../decisions.md) says
which ones were.

Confirmed and worth doing:

- **Statistics sticks.** After a look at the journal, a cold start opens *Alle boeken* in
  Statistics with no rows, and a tap on *Lezende* shows the statistics of eight books being
  read. Remember only list, covers or cards as the device's layout; Statistics is where you are
  now. Whether tapping another place leaves Statistics is his call. *(review)* An address that
  names the journal (a bookmarked *Rond deze datum*) still opens it on a fresh start: the rule
  is about the remembered layout, not about where an address points.
- **The Order button on the Series index** does nothing there and writes its choice to *Alle
  boeken* (`renderLibrary` returns before the button is hidden). Hide it, or give the index
  orders of its own.
- **A dated, rated review on a book with no reading status** leaves it off *Gelezen*, with
  *Beginnen lezen* still offered. Reproduced in node.
- **A read's start day cannot be set or corrected anywhere in the app**, while the calendar, the
  journal, On this date and In one go all read it. A second, optional date in the review form,
  never after the end; posts carry `started:` since 3.1.0, and an import must not undo it.
  *(review)* It can also be cleared: a start day Folio inferred (from the day the book went to
  Reading, from Goodreads, from `fill_started`) and got wrong must be removable, and stay
  removed through an import, which today would put the list entry's day back. First of stage 5
  (his answer 2 to the review's questions).
- **Another edition filled in by hand** starts with the other edition's ISBN, publisher, year
  and pages and saves them as typed by him, which also locks them against every later lookup.
  This brings back the borrowed ISBNs that were cleaned up before.
- **A book added by description never gets a format**: 19 editions since 2026-11-19, among them
  four recent reads. Three chips in the Describe sheet, and a *No format* kind in Needs
  attention for the 19.
- **By hand after a failed scan** asks for the language and the format, which the app knows
  from the ISBN and from the barcode.
- **The cover page says "Looking in the catalogues…" for ever** when no candidate loads, which
  is the usual case for a copy without a cover.
- **A form's error message sits under the sticky buttons**, out of view when the cursor jumps to
  the field: a refused save looks like a dead button. Put it inside the sticky bar.
- **Focus never enters the book's sheet.** After Enter on a row, Tab goes on through the rows
  behind it; after Escape the place in the list is lost. On a desktop every action on a book
  needs the mouse. Focus the sheet, make the page behind inert, and give focus back on close.
- **A bulk change can be undone for eight seconds only**, and any later message replaces the
  toast. Keep the last bulk change's copies for the session and offer the Undo again.
- **The public library speaks to the visitor as the owner**: "Jouw 2025", "je trouwste
  schrijver", and a *Dit exemplaar* filter whose only choice is *Houden*.

Dutch wording, a list to choose from (wording is his):

| Idea | Today | Note |
| --- | --- | --- |
| review | *bespreking* 15, *recensie* 12 | "Recensie begonnen" beside "bespreking begonnen" |
| series | *reeks* 24, *serie(s)* 9 | |
| booklog | *het boekenlog* 12, *het booklog* 4, *de booklog* 3 | |
| save | *bewaren* 11, *opslaan* 7 | |
| shelf | *boekenkast* 30, *plank* 3 | |
| rating | *score* 12, *beoordeling* 3 | |
| a book's page | *bladzijde* and *pagina* | for the same progress field and line |
| edition, copy | *kopie* 36, *uitgave* 3, *editie* 1; *exemplaar* 9 | *kopie* for an edition and *exemplaar* for a second copy are his own choice; the three *uitgave* and one *editie* are the strays |
| `Length` as an order | *Duur* | It orders paper books by pages. *Omvang*, with a key of its own. |
| `Reads` as a heading | *Gelezen* | Over a book being read: "GELEZEN / Aan het lezen sinds…". *Lezingen*. |
| `Leave it` | *Laten zo* | *Zo laten* |
| `Not possibly the same book` | *Niet misschien hetzelfde boek* | *Geen mogelijk dubbel* |
| `Not said` | *Niet gezegd* | *Onbekend* |

Matters of taste (all but the second built as 3.26.0; that one stays as it is):

- On a desktop the column of books is 692 px wide at 1,280, 1,920 and 2,560, and the search box
  shows 13 characters. Letting covers, cards and statistics grow is CSS only.
- On a phone, Statistics → Journal stacks four rows of controls above the content.
- A long meta line in a phone's list row cuts off the rating at its end.
- On *Gelezen*, *Jaar gelezen* and *Score* are seventh and eighth of nine filters, two screens
  down the sheet.
- *Jouw 2025* has one door: a column 4.7 px wide on a phone, or the Year read filter.
- From a book's form the browser's Back closes the book as well, where Cancel returns to it.
- Moving one copy to another place means Edit details and two screens of scrolling. `using.md`
  says "Open a book and tap its lists", which the page does not do.

## Stage 6: features, ranked

**Three more are built as 3.27.0, 2026-12-22** ("Build the three", F-198): export what the view shows, what the
server's timers did, and scanning onto Can go or Gone. **Turned down the same day** (F-199): his own review of the
previous volume, and the voice in Over the years. The other seven rows are not built: he closed the plan
(F-201). Claude would have built Can go on the public library next, and skipped the missing numbers as a line
of text, the go-to box, new books by writers he keeps reading, a rating in company and the last row.

**His three (F-193, answer 8) are built as 3.24.0, 2026-12-22**: series slips and translations under
*Needs attention*, "Already on your shelf" with what he has, and half stars for Goodreads. Of the
public library: 4 numbers held twice (others are pairs that may be one book, and stand there), 17 books
without a number, 3 names written two ways; 10 more pairs or sets that may be one book. Choices made while building (*Claude's call*):

- The slips are a page, not a filter: they are about a series, and need *Right as it is*, or a
  spin-off without a number would be there for ever. The three-in-one kind keeps *Needs attention* short.
- An e-book or an audiobook counts as a copy by itself, as in the export's *Owned Copies*. So 106 of the
  118 To read books have no copy: 8 of the 114 counted before are e-books or audiobooks.
- A 0 goes to Goodreads as half a star, as 0 stars there says there is no rating.

Seen and left: *Needs attention* opened in the first second after the app starts, before the books are
read from the device, says all is in order until it is opened again. Not known: whether StoryGraph,
LibraryThing and Hardcover keep a half star of this file (BookWyrm's importer does, by its source).

Scored by the judge for value to one user against cost and against a quiet app.

| Score | Idea | Size |
| --- | --- | --- |
| 9 | Search by words in any order, reading tags, categories and the original title | S, stage 3 |
| 8 | A tag as a place | S, stage 3 |
| 7 | Needs attention learns series slips (7 slots held by two books, 17 books without a number in a numbered series, 3 names split by an apostrophe or a dot) and translations held as two books (10 pairs that `twins` misses, found through the original title) | M |
| 7 | "Already on your shelf" says what he has: where the copy stands and its format, "only on To read: no copy yet", Can go, Gone. 114 of his 118 To read books have no copy, and they are the wishlist. | S |
| 6 | Export what the view shows. Since Can go became a mark, the pile cannot be exported alone. *(review)* The scope said in the sheet: the whole shelf, what is on screen now (place, filters, search, or the selection), or chosen lists, which Export already offers. The reviewer would rank it higher; he kept it here. | S |
| 6 | What the server's timers did, in About. A booklog timer left stopped is silent today. | M |
| 6 | Goodreads export with his half stars: today a 7 goes out as 4, against his choice of 2026-12-17. Worth fixing even if the "only what changed" file is not built. | S |
| 6 | Scan onto Can go or Gone; and a gone copy put back on a place stops being gone | S |
| 6 | His own review of the previous volume when a series is picked up again after 90 days or more: 54 such reads since 2011, 27 of them after more than three years | M |
| 6 | The voice, in Over the years: Simon Vance read him 9 books by 5 writers, rated 9.2 against 7.44 for his other audiobooks | S |
| 5 | The numbers he lacks in a series, as one line in the series window | S |
| 5 | A series' own list as a third source: Wikipedia's album list, which he picks, or pasted text. No assistant. | L |
| 5 | Can go on the public library, for friends to pick from. It widens what leaves the server. | M |
| 5 | A go-to box on Ctrl+K | M |
| 4 | New books by the writers he keeps reading: measured, the writer is the only thing in his log that predicts a rating (off by 0.93 points against 1.36 for his mean; tags and categories predict nothing) | M |
| 4 | A rating in company: the last three books given the same number | S |
| 3 | Keep how far a given-up read got; the server writing the backup format; his reviews as an e-book | M |

Not to be built, with the reason:

- Search by meaning (embeddings): it sends review texts to OpenAI, and stage 3 probably covers
  the need. Try twenty of his own questions against vectors before any interface.
- A "next volume" offer after Mark as read: only ten series qualify, and anything wider treats
  *no read logged* as unread ([F-094](../decisions.md#f-094)).
- "Not on Hardcover" as a Needs attention kind: 690 books, a kind that never reaches zero.
- Selection and "Send my picks" for visitors: it drifts toward reservations.
- A series list read by the assistant: he was offered it for stage 6 of the shelf plan and chose
  Hardcover.
- Looked at and left as they are: lending reminders, where a book came from, an inventory for
  insurance, a wishlist page, a weeding assistant, positions inside a place.

## What not to do

Each was proposed by a reader and turned down on the evidence.

- **The split of `app.js`**, as said above. Also the shelf arrays as a module of their own now:
  nothing in this plan needs them to move.
- **Reordering `styles.css`, `@layer`, nesting, `light-dark()`, or several files.** 44 pairs of
  classes on one element are decided by line order and no test reads a computed style: a reorder
  would flip some of them without anyone seeing. Nesting and `light-dark()` also raise the
  browser floor for visitors of the public library.
- **A type scale and spacing tokens.** 49 font sizes is drift, but nobody can see .92 against
  .93rem. Collapse a copy when its rule is next edited.
- **`// @ts-check` or TypeScript.** Tried on every module: 323 errors, nearly all noise, and no
  undefined name. None of the reviews' findings was a type error.
- **ESLint through npx.** The two failures it would catch are caught by `node --check` on
  `.mjs` copies and by the bare-name check, with no dependency.
- **A build step, a bundler, a framework, a virtual list, jsdom.** No number asks for one, and
  *no build step* is a choice.
- **Splitting the long `open…` functions as tidying.** They are long because they are closures
  over one form's state. Lift a rule out with a test and leave the rest.
- **A pass of generic helpers** (one cancel button, one field error, one suggestions sheet).
  Each touches 10 to 25 call sites in forms no test opens. Introduce one when a fix needs it.

## Order

Stage 0 first. Then stage 1, which costs nothing in the app and makes the rest safer. Stages 2
and 3 can follow in any order; stage 3 is the one he will notice every day. Stage 4 is six small
releases that can be spread between other work. Stages 5 and 6 are lists to choose from. As with
earlier plans: one stage at a time, each on his word.

*(review)* The order since his answer 1 to the review's questions, which replaces the paragraph
above:

1. Stage 0, with the look back through earlier versions.
2. Stage 1, with the three Dutch settings.
3. Stage 2, lost data, lost typing and speed first.
4. Stage 3, the search.
5. From stage 5: the start day, error messages on screen, focus in sheets, another edition by
   hand.
6. His three features (answer 8).
7. Stage 4 throughout, each extraction before the change that needs it.

## Michel's answers

Given on 2026-12-21, to the ten questions this plan ended with.

1. **The answer on size:** yes. Both files stay whole; rules move out one at a time (stage 4).
2. **The rule for new work:** "add all three as written". They are in `CLAUDE.md`, under
   *New work*.
3. **The dead CSS declarations:** "delete all". The screen stays as it is.
4. **Statistics:** "only fresh start". A fresh start opens the list, covers or cards; tapping
   another place stays in Statistics.
5. **Dutch wording.** He named five:
   - booklog: ***boeklog***, a word of his own, in place of both *boekenlog* and *booklog*
   - save: ***opslaan***
   - edition: ***kopie***, so the three *uitgave* and the one *editie* go
   - `Length` as an order: ***Lengte***, with a key of its own (*Duur* stays for an audiobook)
   - `Reads` as a heading: ***Gelezen*** stays; *Lezingen* was turned down

   The other pairs were answered later the same evening, with the reviewer's words (*Questions
   from the review*, answer 3).
6. **Production, read only:** yes.
7. **The VPS:** yes, in one visit.
8. **Features:** "all three" of those recommended beyond stage 3: Needs attention learns series
   slips and translations held twice; "Already on your shelf" says what he has; the Goodreads
   export sends his half stars.
9. **The light theme's faint text:** "darken light text" (`#6a6495`).
10. **The desktop's width:** yes. Covers, cards and statistics may grow beyond 1,020 px; the
    list keeps its column. To be shown at 1,920 px before it goes to `main`.

## Questions from the review

Each was checked against 3.21.2 before being put here. His answers, given on 2026-12-21, follow
the questions.

1. **Order.** The reviewer's sequence under *Order*: stage 5's four points before his three
   features, and stage 4 done piece by piece before the change that needs it, not as six
   releases. Recommended: yes.
2. **Two features moved up.** Correcting and clearing a read's start day, early in stage 5; and
   exporting what the view shows, with the scope said (whole shelf, what is on screen, chosen
   lists). Recommended: yes to both. The start day feeds the calendar, the journal, *Rond deze
   datum* and *In één ruk*, and has no way to be fixed.
3. **The Dutch words not yet answered.** The reviewer's choices:

   | Idea | Reviewer |
   | --- | --- |
   | review | *bespreking* |
   | series | *reeks* |
   | shelf | *boekenkast* |
   | rating | *score* |
   | a book's page | *bladzijde*; *pagina* only for a page of the app |
   | `Leave it` | *Zo laten* |
   | `Not possibly the same book` | *Geen dubbel* |
   | `Not said` | *Onbekend*; or *Niet ingevuld* where Folio lacks what is known elsewhere, and *Onbekend* where it cannot be known |
   | `Type the ISBN` | *ISBN typen* |
   | `Looking…` | *Zoeken…* |

   *bespreking*, *reeks*, *boekenkast* and *score* are the majority in `lang-nl.js` today;
   *bladzijde*, *ISBN typen* and *Zoeken…* are one of the two forms there now; *Zo laten*,
   *Geen dubbel* and *Onbekend* are new. The reviewer would rather have had *exemplaar* than *kopie* for an edition
   ("*Kopie* suggests a reproduction"), and respects his choice; answer 5 stands unless he
   reopens it.
4. **A search that reaches reviews and tags: mark why, or order by relevance?** Recommended:
   mark why a row was found where the page cannot show it, and keep his Order. Relevance would
   replace the order he picked whenever something is typed.

His answers:

1. **Order:** the reviewer's. It is the order under *Order* now.
2. **Moved up:** the start day only, first of stage 5. Exporting what the view shows stays in
   stage 6 at its rank.
3. **Dutch words:** all ten as the reviewer proposes. With answer 5 above, every pair in the
   stage 5 table is decided; *kopie* stands.
4. **Search:** a row found only through its review, a note or a tag says why; his Order stays.

## Where the detail is

The full results of every reader and checker are kept outside the repository, in the session's
workflow journal on Michel's PC. This document holds everything from them that a later session
needs; where it gives a count or a line, the reader's script or run stands behind it.
