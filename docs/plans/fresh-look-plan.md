# A fresh look at 3.21.2: a plan

**Status, 2026-12-21:** written on Michel's "Write the plan first", after he asked for a fresh
look at the project: "Are there opportunities for refactoring? Should I be concerned about the
huge app.js and the very large css file? Do you have input about the UX/UI? Any ideas for
features?" Michel answered the ten questions the same evening; his answers are at the end, and
the three rules of stage 4 are in `CLAUDE.md`. The VPS visit of answer 7 was made the same evening,
and production was looked at (answer 6): no book has two reads under one id, 18 reads carry the
id `<book>-open` (17 planned, one being read) and are the ones stage 0 protects; the book with
original language `myz` is right (a Mandaean text), so only the name of the language is missing.
Nothing in the app is built yet.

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

Think again when one of these holds: a second developer; `app.js` past about 15,000 lines with
features still born inside it; or a session breaking an unrelated page because of the shared
scope. Stages 1 and 4 below are what a split would need first in any case.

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

To do, both sides in one release:

- `toReads` / `to_reads` take `<book>-open` (and `<book>-<status>`) only when no read has that
  id, as `freeId` does.
- Server jobs that change only editions write `stored['editions']` and leave the reads alone;
  `covers.adopt` first. Better still, `Book.save` and `BookQuerySet.update` lay a change onto the
  stored reads (`works.onto_reads`) instead of rebuilding them.
- `applyRemote` and `intoPlace` hand each local read out once, so a duplicate id can never make
  two reads one object. `W.settle` gives a second read with a taken id a new one.
- A server test that runs a job write over a reread and counts the ids; the JS invariant "no two
  reads share an id" gets its twin in `test_works.py`.
- Look on production for books that already have two reads with one id. Read only, on his
  go-ahead.

## Stage 1: nets, before anything moves

No app code changes in this stage.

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
- `journey.mjs` fails on a page error; today it only prints it.
- If session branches are to get the test run: `deploy.yml` on every branch with the deploy job
  on `main` only. The workflow's concurrency group must then move to the deploy job, or branch
  runs queue behind deploys.

## Stage 2: small things that are wrong

Each is a few lines. They can go in two or three ordinary releases.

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
  compound selector (`.chip.active-filter`).
- The logo's shadow lands on the calendar's legend dot (`.mark`, 177, on `cal-swatch mark`).
- In the phone's *Meer* sheet the last row is styled as *Edit lists* whatever it is (331): a
  visitor's *Series*, or the last saved search. The place you are on is not marked there either.
- With reduced motion on, the scanner's line and the spinners run at 0.01 ms, endlessly (1358):
  add an iteration count of 1, and let the spinner turn slowly on purpose.
- About 20 dead lines: `.edition-cover`, `.original-picker`, what is left of the old list strip.
- In the light theme `--faint` is 3.2 to 3.9 to 1 on its three grounds, and it is the colour of
  every row's meta line. `#6a6495` would clear 4.5 on all three. His call; dark is untouched.
- The Statistics tabs overflow the page in Dutch at 320 px, and at 360 px from 115% text size.

**On the server**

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

## Stage 4: rules into tested modules

One extraction per release, never with a change in behaviour, the function keeping its name
through an import or a one-line wrapper so that another session's patch still applies. In order
of bug history:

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

What needs no change, in the readers' words: places, filters and order; scanning with no taps
per book; one tap with Undo for every status change; never losing typed text; Statistics
following the place, the filters and the search. Leave those.

Confirmed and worth doing:

- **Statistics sticks.** After a look at the journal, a cold start opens *Alle boeken* in
  Statistics with no rows, and a tap on *Lezende* shows the statistics of eight books being
  read. Remember only list, covers or cards as the device's layout; Statistics is where you are
  now. Whether tapping another place leaves Statistics is his call.
- **The Order button on the Series index** does nothing there and writes its choice to *Alle
  boeken* (`renderLibrary` returns before the button is hidden). Hide it, or give the index
  orders of its own.
- **A dated, rated review on a book with no reading status** leaves it off *Gelezen*, with
  *Beginnen lezen* still offered. Reproduced in node.
- **A read's start day cannot be set or corrected anywhere in the app**, while the calendar, the
  journal, On this date and In one go all read it. A second, optional date in the review form,
  never after the end; posts carry `started:` since 3.1.0, and an import must not undo it.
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

Matters of taste, noted and not pressed:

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

Scored by the judge for value to one user against cost and against a quiet app.

| Score | Idea | Size |
| --- | --- | --- |
| 9 | Search by words in any order, reading tags, categories and the original title | S, stage 3 |
| 8 | A tag as a place | S, stage 3 |
| 7 | Needs attention learns series slips (7 slots held by two books, 17 books without a number in a numbered series, 3 names split by an apostrophe or a dot) and translations held as two books (10 pairs that `twins` misses, found through the original title) | M |
| 7 | "Already on your shelf" says what he has: where the copy stands and its format, "only on To read: no copy yet", Can go, Gone. 114 of his 118 To read books have no copy, and they are the wishlist. | S |
| 6 | Export what the view shows. Since Can go became a mark, the pile cannot be exported alone. | S |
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

   Not yet answered: review (*bespreking* or *recensie*), series (*reeks* or *serie*), shelf,
   rating, a book's page, *Laten zo*, *Niet gezegd*, *Niet misschien hetzelfde boek*, and the
   two Dutch texts each for *Type the ISBN* and *Looking…*.
6. **Production, read only:** yes.
7. **The VPS:** yes, in one visit.
8. **Features:** "all three" of those recommended beyond stage 3: Needs attention learns series
   slips and translations held twice; "Already on your shelf" says what he has; the Goodreads
   export sends his half stars.
9. **The light theme's faint text:** "darken light text" (`#6a6495`).
10. **The desktop's width:** yes. Covers, cards and statistics may grow beyond 1,020 px; the
    list keeps its column. To be shown at 1,920 px before it goes to `main`.

## Where the detail is

The full results of every reader and checker are kept outside the repository, in the session's
workflow journal on Michel's PC. This document holds everything from them that a later session
needs; where it gives a count or a line, the reader's script or run stands behind it.
