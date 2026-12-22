# Working on Folio

## Layout

| Path | What |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | the whole app; `theme.js` sets the theme before first paint |
| `works.js` | a book and its editions: the pure functions for them (upgrading an old record, which edition a row shows, finding the book a find is another edition of, combining, splitting; and, for 3.0, a book's reviews and reading lists as reads and back: `toReads`, `fromReads`, tested on `tests/fixtures/reads/`), shared in spirit with `server/shelf/works.py` |
| `sync.js` | syncing's order of things: what goes up in which batch, what counts as kept by the server (and what it refused), and when a cursor may move; the app does the talking, saving and drawing. Tested with a fake server and a fake device in `tests/sync.test.mjs` |
| `merge.js` | a book changed on two devices, put together against the copy both started from (`merge3`); where both changed the same thing, says so. Tested in `tests/merge.test.mjs` |
| `search.js` | what a search finds and why: the words and phrases in what is typed, what of a book is looked through, and what its row can't show of it. The search box, saved searches, *Combine* and *Whose cover is this?* all use it; `app.js` keeps each book's folded text until the book or a term changes |
| `terms.js` | words kept in two languages (for now the roles of people on a book): the standard ones, yours on top, and how a role is stored, shown and tidied |
| `tests/` | the app's tests (`node --test "tests/*.test.mjs"`, Node 22: books and editions, syncing, backup, national catalogues, the website export and its zip, corner finding, roles, that every script parses, imports what it calls and is cached by the service worker, that the page, the script and the release notes are of one version, and that the Dutch dictionary has everything the app says, once, and nothing more; `tests/source.mjs` reads the source for those), `tests/fixtures/works/`: old records and what each must become, which the server is tested against too, `tests/fixtures/goodreads/`: a Goodreads book page (trimmed to the data the server reads from it, `server/shelf/test_intake.py`), and `tests/e2e/`: seven scripts in Chrome, `journey.mjs`, `regressions.mjs`, `regressions-2.mjs`, `regressions-3.mjs`, `regressions-4.mjs`, `regressions-5.mjs` and `walk.mjs` (see below) |
| `backup.js` | the backup file: what it holds, and how a restore compares it with the device before anything is written |
| `national.js` | the national catalogues (KB for 978-90/94, BnF for 978-2 and 979-10): the URLs, reading their answers, and how their facts merge with Open Library's and Google Books'; `server/shelf/national.py` does the same on the server |
| `site.js` | the export as a website: a page per read as Markdown for Hugo or Eleventy, or a whole HTML website (a page per book, author, series, list, category and tag, and pages of covers), and the zip they go in; the app hands it the books and the covers |
| `corners.js` | finds a book's four corners in a photograph of its cover, for *Straighten*, and the proportions it comes out in |
| `screensaver.js` | the cover wall; loaded only when asked for |
| `wrapped.js` | your year in books: the pure rules that find what a year of reading says (against the other years), score it and choose the cards, and their words in both languages, with others for a visitor of a public library where they say *you* (`guest`; so in `lifetime.js`); also the numbers behind the cards' pictures (`timelineOf`, `curveOf`, `shelfOf`, `shelve`; the ratings card carries its points), so `wrapcards.js` only draws; tested in `tests/wrapped.test.mjs` |
| `reading.js` | what happens to a read, as operations on a book with reads (since 3.11.0, stage 1 of [plans/app-on-reads-plan.md](plans/app-on-reads-plan.md)): `plan`, `start` (a planned read is the one that starts, with its post; also a reread), `progress`, `draft`, `edit` (one read, by id; the sentence becomes a read when it is written into), `finish`, `giveUp` (a read of its own even with nothing written), `readUndated` (*Read, I don't know when*), `dropPlan`, `move`, with `listedRead`, `readGoingOn`, `listOf` and `settle`. The app still keeps reviews and lists, so what it calls (`startReading`, `updateProgress`, `saveDraft`, `editReading`, `finishReading`, `abandonReading`, `moveTo`, `markReadUndated`) goes in through `toReads` and out through `fromReads` into the same book object; `reviewTarget`, `undated` and `startedDay` still read the kept shape. Never saving or drawing. `tests/readops.test.mjs` holds every book of `tests/readops-cases.mjs` and every sequence of up to three of the app's steps against the operations before 3.11 (`tests/kept-reading.mjs`): the same book, as the sync stores it; `tests/reading.test.mjs` has the cases of the reviews of 3.0.1, 3.7.0 and 3.14.0. Since 3.14.1 a read that ended stays when the book goes on *To read* or *Reading* (`move`, `adopt`: `keepEnded`), a read keeps its edition (`giveUp`; `start` gives a planned read the edition started) and `undated` never offers an earlier read's words (`read`); `kept-reading.mjs` carries the same rules, so the comparison still holds. `tests/invariants.test.mjs` holds the four invariants of that review as properties: seeded random sequences of up to eight of the app's steps on every book of `readops-cases.mjs`, every invariant checked after every step (a read recorded survives list changes; a read keeps its id, start day and edition; a draft is completed only by finishing, giving up or writing it; the read going on never changes an earlier one), and across two devices through `merge3`; a failure is shrunk to its shortest sequence. Problems found and not yet decided are named in `KNOWN` and run as todo tests (the four found first were fixed in 3.16.1: `finish` with nothing said ends the read going on itself, `edit` puts the first words into it, `setAside` keeps a start day, `keepEnded` keeps a read under its own id, and ids for reads made from a list come from `freeId`); `FOLIO_PROPERTY_RUNS=20000` searches further (1,500 runs each by default, about 3 s). Since 3.16.1 the shape kept before 3.13 can't follow every case: a book whose Read entry began after its latest read ended (`fixtures/reads/reread-without-a-day.json`; `toReads` and `works.py` `to_reads` make it a read of its own and never give an earlier read a later start day) is a round-trip fixture and an invariants book, not a `readops` case (`NOT_KEPT`), and `readqueries` compares no sequence that goes on after *Mark as read* with nothing said |
| `slips.js` | what looks wrong in series (`seriesSlips`: a number held twice, a book without one, a name written two ways), what was said to be right (`asis` on the series' word record, a key per slip that says exactly what was seen), and two series' records made one |
| `layout.js` | how the shelf is shown, and which of it a device remembers: list, covers and cards, never statistics |
| `bulk.js` | a change to many books taken back when some of them were changed since: fact by fact, the reads, each either-or set of a copy and the book's reading status as a whole (`takenBack`), and whether something of it stays (`partly`); `app.js` (`keepMany`, `undoMany`) keeps the last such change until the app closes |
| `places.js` | which lists a book and its copies are on (`putOn`, `putLists`), which books of a selection still have the copy selected (`stillThere`), that copy moved or put on a list (`moveCopy`, `changeLists`), a copy marked can go or gone (`setHave`), what a form changed of a copy, on what the copy is by now (`changeCopy`), which copy a barcode is (`copyScanned`) and what scanning it does (`scanOnto`) |
| `forms.js` | what a form changed: its values as it opened and as it is saved, and only the difference written, on what the record is by now (`changedIn`; `bookChanges`, `editionChanges`, `wordsNow` for tags and categories, `namesNow` for a name in two languages, `sameLists` for the reading status) |
| `exports.js` | what goes in an export: which books, which lists may be named, what is said of a review |
| `goodreads.js` | the CSV laid out like a Goodreads export: its columns, stars by halves, names and ISBN-10 as it writes them; `app.js` gathers what each row says |
| `lifetime.js` | Over the years: what all the dated reads say that no year does (`findingsOf`, eleven rules: `companion`, `foundAgain`, `seriesAgain`, `runs`, `settling`, `rereads`, `phases`, `shares`, `ratingsOver`, `formats`, `languages`), with `offered`, `lifeOf`, `erasOf` (eras counted back from now) and `keptFrom` (the year the log is kept from; gaps count only after it); comics out of every rule; words in Dutch and English (`describe`); the reads behind each discovery in titled groups (`evidenceOf`, `evidenceTitle`, `booksIn`; app.js `evidenceFold`, `evidenceReads`); reads from `wrapped.js readsOf`; `app.js` (`yearsPage`, `timelineSvg`, `runsSvg`, `lineSvg`, `slopeSvg`, `erasBars`) draws; tested in `tests/lifetime.test.mjs`; plan in `docs/plans/lifetime-discoveries-plan.md` |
| `journal.js` | the reading journal and calendar: what happened when (`eventsOf`, `byMonth`), reads as periods known or only ended (`periodsOf`), lanes for those that overlap (`lanesOf`), most at once and the longest; what is known of when (`whenKnown`, `bulkDays`, see below) and On this date (`onThisDay`, `nextMonthDay`); each takes the filters that are about one read (`span` of Year read, `keep` for the filters of a copy, from `app.js readFilter`); `app.js` (`statsPage`, `readingCalendar` with its month list) draws; tested in `tests/journal.test.mjs` |
| `wrapcards.js` | draws that year's cards on a canvas (1080 × 1920) and shows them full screen, with save and share; loaded only when asked for |
| `lang-nl.js` | the app's text in Dutch |
| `sw.js`, `manifest.webmanifest`, `icons/` | offline support and install metadata |
| `server/` | optional Django sync server (accounts, a copy of each shelf and its lists), the booklog import and publishing, and the scripts that set up its timers (`setup-*.sh`) |
| `.github/workflows/deploy.yml` | the deploy: every push to `main` (see [Updating](server.md#updating)) |
| `CLAUDE.md` | what an assistant working on the repository is told: when to push to `main`, and what to do first |
| `covers/` | cover images kept by the server: `boeken/` from the import, `web/` fetched from the catalogues and anywhere else on the web, `own/` the ones photographed or supplied (not in the repository) |
| `fonts/` | Fraunces and Instrument Sans (SIL Open Font License) |
| `vendor/tesseract/` | [tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0 and its English data, for printed ISBNs (Apache-2.0) |
| `vendor/barcode/` | [barcode-detector](https://github.com/Sec-ant/barcode-detector) 3.2.3 / zxing-wasm (MIT) |

Icons in the interface are from [Lucide](https://lucide.dev) (ISC).

The app is plain ES modules with no build step and no dependencies to install: edit a file,
reload the page. The server's tests run with `venv/bin/python manage.py test` in `server/`
(see [server.md](server.md)); the app's, with `node --test "tests/*.test.mjs"`. Both sides upgrade a record from before editions the same way, and
`tests/fixtures/works/` is how that is held: a fixture is an old record and the record it must
become (`node tests/fixtures/works/make-after.mjs` fills in a new one's, to be read before it is
trusted).

`node tests/e2e/journey.mjs` follows a reader's whole journey in headless Chrome against a
throwaway sync server: signed in, an ISBN typed while offline, the app reloaded while still
offline (from the service worker; the server must not be asked), back online (the book looked
up and synced), and a second device signing in and finding the book. The catalogues are
answered by the test, so it needs no internet; it takes about half a minute. It finds Chrome and
the server's Python by itself, or by `CHROME` and `PYTHON`; `FOLIO_DB` points the server at its
own database, so the shelf in `server/` is left alone. An error in the page fails it. The deploy
runs it after both suites.

`node tests/e2e/regressions.mjs` (review of 3.18.0, 5) is lighter: signed out, the app served by
a small static server of its own, no Python (`tests/e2e/chrome.mjs`, which drives Chrome for it and
for the walk). Two tabs of one browser context share the storage.
It covers the edition chosen in an edition's sheet, a review saved in one tab after the other
marked the book as read, a write the storage refuses (an aborted transaction), Back from
*Type the ISBN*, Around this date (the journal at a read, its calendar, Back to the book), and
from the review of 3.19.0: an edition switched in one tab while the review is open in the other,
a Delete for good the storage refuses, a journal on *Started* opened at the day a read ended,
and the calendar's hollow dots (also under a search); an audiobook's lengths said in English
(*20h 27m*) but kept as the booklog's `20u 27m`, with the time left typed as *10:05*; Undo of an
edition added, seen on the open page; a drop the storage refuses; Back from the release notes; and the
search: words in any order, why a book was found, a tag as a place and renamed, nothing found there,
and `/`; a start day taken off, given and corrected, with its refusal seen on screen; the focus in a
sheet and back on the row, drawn again meanwhile or not; another edition by hand; the page for slips in series, with *Right as it is* kept, a name for all and its
Undo; and what the scanner's card says you have.
It takes about twenty seconds. The deploy runs it after the journey.

`node tests/e2e/regressions-2.mjs` goes on from there on a small shelf of its own, so the two can run
side by side: statistics not remembered, the page of all series without an order button, a review with
a day, a change to several books taken back late, the format asked of a book found, by hand after a
scan no catalogue knew, the cover page without other covers, and a public library as a visitor has it
(`chrome.mjs` answers `/u/<name>` and `api/public/<name>` for the `libraries` it is given).

`node tests/e2e/regressions-3.mjs` is the third, with its own shelf again: Back, Cancel and Save in a form
opened from a book's page, a form typed in, a copy moved from that page, the rating on a narrow phone, the
filters of *Read*, the way to the latest year, the widths at 1,920 pixels, copies scanned back and as can go, an
export of what is on screen, and a job of the server that stopped.

`node tests/e2e/regressions-4.mjs` is the fourth, on a shelf with books of several copies: a selection moved,
lent and taken off its lists, a copy selected and then hidden, moved or deleted, an e-book beside its paper copy, a copy marked gone while its place is open in another tab, a change taken back after a copy moved again, the two days of a read corrected in two tabs, phrases between
quotes, and what an export says it holds.

`node tests/e2e/regressions-5.mjs` is the fifth: a form open in one tab while the other changes the same book (a read
begun, a read ended, tags, a place, the pages, a series, an edition or the book itself deleted), that what is changed or emptied in a
form is written, that Undo of *Combine* and a restore bring a book back, and that a form from before a deletion doesn't write the book restored.
Each was something the unit suites couldn't see; add the next such one here. What a sync changes under an open form (a role's
name) is in `journey.mjs`, which has two devices.

`node tests/e2e/walk.mjs` opens every place in every layout and every sheet of the app, in Dutch, on
a shelf of 1,249 books, in three settings side by side: 375 by 812, 360 by 800 with the text at
125%, and 1,920 by 1,080. After each step: no page error, nothing wider than the window, the
sheet's main button on screen, no English that has its Dutch. On the way: a filter chosen and one
left out count what the books say, a tag on two books and its Undo, Export up to the file, a
refused save that stores nothing and says so, and Back to the place, the search and the scroll it
left. Settings is walked by its rows, so a new page there is looked at by itself; a new sheet
elsewhere (the page for series behind *Needs attention*, the scanner's card) gets a line in the script. What is known to be wrong is in `KNOWN`, with the stage of the
plan that mends it: it doesn't fail the walk, but an entry that no longer happens does. One setting
alone: `walk.mjs phone` (`large`, `desktop`); `SHOTS=folder` keeps a picture of each step, `THEME=light`
walks in the light theme. It takes
about a minute, and runs last in the deploy.

Opening the app with `?guard=1` makes reading a field that moved into the editions
off a book itself say so in the console, with where.

`index.html` carries a Content-Security-Policy: scripts only from the app's own address (no
inline ones, which is why the theme is set by `theme.js`), WebAssembly allowed for the barcode
and ISBN readers, pictures and lookups from any https address. A script, worker or font from
anywhere else needs a line there first.

## Old names

Folio began as *Bookscan*. The names of things kept in the browser (localStorage keys, the
IndexedDB databases, the service worker's caches and messages) still start with `bookscan`:
renaming them would cut existing installs off from their shelf.

## Translations

Dutch lives in [`lang-nl.js`](../lang-nl.js), a dictionary from the English sentences in the
code; another language is another such file plus a line in `LANGS` and `DICTIONARIES` in
`app.js`. Where English has one word and Dutch two, the second has a key with a bar (`Series|one` is
*Reeks*, `Series` is *Reeksen*; `Length|order` is *Lengte*): `t()` leaves the bar and what follows it out of the English.

There is one Dutch word for an idea ([F-193 and F-195](decisions.md#f-195)): *bespreking*, *reeks*, *boekenkast*,
*score*, *kopie* for an edition (*exemplaar* for a copy you hold), *het boeklog*, *opslaan* for what a Save button does and *bewaren* for keeping,
*bladzijde* in a book and *pagina* elsewhere. `tests/lang.test.mjs` refuses the words they replaced.

## Icon and colours

The app's own icon and its colours come from one picture, `icons/folio-art.jpg`: an open book
in a dark disc on an indigo ground. `icons/make.py` cuts every icon size out of it (run it again
after replacing the picture), and the colour tokens at the top of `styles.css` are sampled from
it: the indigo ground, the amber of the book's pages for the main button and the list you are
on, and for the three reading lists a dot each: the blue of the book's left-hand pages for
*To read*, the gold of the middle mark for *Reading*, the mint of the first for *Read*.
Corners are barely rounded, and only the one main button of a screen is filled. *Add a book*
alone has a gradient: the mint to blue of the book's left-hand pages.

## Changes that lose

Sync keeps the copy with the later `modified`. A change made on this device that the server's
answer overrules (it answers a stale change with its newer copy, or brings a later one while
this one waits) is named by `overruled` in sync.js before `acknowledge` stops it waiting, and
app.js `keepAside` keeps the device's copy in `syncAside` until it is used or let go. Anything
that replaces a record on the device goes through that, so nothing typed is lost without a
word; what a sign-in only offers (`sync.quiet`) is the exception. tests/sync.test.mjs and the
journey test hold it.

Before a book's copy goes aside, the two are put together (merge.js `merge3`, tests in
tests/merge.test.mjs): `sync.bases` remembers, per waiting book, the `modified` of the server's copy
its first unsent change started from (noteBase, from touch and saveBooks; cleared once the server
has the change; when the book changed again while its batch was out, the copy the server kept
becomes the base, sync.js acknowledge). Each book goes up with it as `base` (packBatch); the server
keeps nothing made on a copy it no longer has and names it in `behind`, which counts as overruled
whatever the clocks say (sync.js `overruled`), so a later change made offline on an older copy is
put together with the other device's too (review of 3.0.1; the journey test replays it). The aside
entry carries the base, and after the sync `mergeAside` asks
`api/history` for that copy (the first one the server kept with that `modified`) and merges field
by field: reviews and editions by id (an edition added to a book gets an id of its own,
works.js nextEditionId, so two devices' new editions are never taken for one), tags and categories as sets, either-or lists one per group,
the booklog's fields and `rating` from the newer copy. A read whose review was begun (`draft`) in
the base, ended on one side while its words or rating changed on the other, is a conflict of its
own (`draftEndedElsewhere`, outside review of 3.14.0): the read is taken whole from the side
preferred, never the new words with the other's ending. So are the days a read started and ended,
where one side's start and the other's end would end it before it began (`datesOfOneSide`): both come from one side. And so are
a copy marked gone and its place (`goneOrInPlace`): one side's, whole. Without conflicts it is saved as a change
stamped after the other (beat, which makes their copy its base) and the copy aside goes; with them it stays, with `conflicts`, and
Use mine merges preferring yours. Offline, or without the base, Use mine takes your copy whole as
before. The journey test replays both.

A deletion is said, never guessed: deleting a record here marks it in `sync.gone` (touch,
touchList, touchTerm without a record; dropRecord), and only a marked id with no record goes up
as deleted. A waiting id whose record isn't there and isn't marked stays waiting (packBatch). A
start that couldn't read IndexedDB sets `storageBroken`, and runSync does nothing until a reload.

Two tabs on one device (or the installed app beside a tab) share the IndexedDB shelf, each with
its own copy in memory (outside review of 3.16.1, 3.1). Every write of a book goes through app.js
`DB.put`, which reads the stored row and writes in one transaction (`table().swap`): when another
tab wrote the book since this one read it (`seen` keeps each book as this tab last read or wrote
it; `stamps` the `modified` of its own writes), the two are put together with `merge3`, this
tab's change winning where both changed the same thing, and the book in memory becomes the
result (`intoPlace`, keeping the objects an open form holds). After a write or deletion the
`folio-shelf` BroadcastChannel tells the other tabs, which read the book back (`otherTabWrote`),
take over what it waits to send to the server, and redraw an open book page unless something is
typed in it. A book deleted for good, here or in another tab, is not written again: `DB.put` refuses it
(`merge.js comesBack`, `erased`), and the object it was in memory (`bygone`) is never written, also where the book was restored since, as another object; `writeBooks` says so and throws `StorageRefused`, and a form asks
`erasedSince` before it changes anything. What brings a book back on purpose passes `back`: `restoreBook`,
`putRecord`, `applyRemote`. Lists and words are not covered yet. A restore (`putRecord`, `dropRecord`) writes
to the device before it changes memory or marks anything for the server, so a write the storage
refuses changes nothing and is reported (`settleRecords` returns `{done, failed}`).

Since 3.18.1 every other write of a book does the same (review of 3.18.0, 2.2). `saveBook`,
`saveBooks`, `addBook`, the Trash and the rewrites of people, tags and categories write through
`writeBooks(list, was)`, with `was` the sync marks from `dirtyOf` taken before `touch`. A write
the storage refuses puts the book in memory back as stored (`asStored`: `DB.get`, else `seen`;
on the shelf or in the Trash as stored, gone if it never was), puts its sync mark back, redraws,
says so (`storageFailed`) and throws `StorageRefused`. That stops whatever the caller does next,
such as a toast that it saved or closing a form. A caller that has something to keep (the review
form's text) catches it; one that doesn't lets it go, and an `unhandledrejection` listener keeps it
out of the console, since it has been said. `stamps` keeps the last twenty per book.

A write is shown first and taken back if refused. A deletion goes the other way, storage first
(review of 3.19.0, 4.2): `eraseBook` (behind `removeBook` and `deleteForGood`) deletes from the
device, and only once that is done takes the book out of memory, sets its sync marks (`touch`,
`drops`) and tells the other tabs; refused, nothing changes and `StorageRefused` is thrown, so
*Deleted for good*, *In the Trash* (`confirmDelete` waits for `trashBook`) and the scanner's
*Undo* say nothing that didn't happen.

A form open while another tab changes the book reads the book as it is on save, not as it
opened: the review form begun while reading (`midway`) whose read ended meanwhile writes into
that read, with its day, as a finished review (`goingId`). What the form's Save does is
`reading.js saveReview`, and what it refuses `reviewProblem`; the form itself only asks, says and
stores. The
review form gives a read that was there when it opened only the fields changed in it (`all`
against `opening`, its values as stored then; `edit` leaves out the others): an
edition, rating or day changed elsewhere meanwhile stays, and where both changed the same field,
the form wins (review of 3.19.0, 4.1). A new read gets every field.

What is open on top is all that can be reached: `holdBack` (called whenever a layer opens or closes)
makes the shelf, the scanner or the sheet under it `inert`. Each layer remembers where the focus was
(`placeOf`: the element, and the book it is of), and `closeDownTo` gives it back; `renderLibrary` keeps
the focus on a book it draws again. A sheet takes the focus itself when it opens, before its first
button; a form then puts it in the field it starts at. Whatever opens over the page goes through `openLayer`.
What is opened from a book's page replaces it in the sheet but is a step in history of its own
(`sheet.step`, made by `sheet.open` when a page is left; `openBook` passes how to draw it again). Every way
back to a page goes through `openBook`, which first goes back over that step: so Back, Cancel and Save do
the same, and only one step is ever left behind. `sheet.close()` leaves both.

A form's refusal is an `errorLine()`, first in its `.sheet-actions` bar, so it is seen wherever the
sheet has scrolled to; `walk.mjs` checks that it is.

A new edition filled in by hand starts with `works.js alike` (format and language), and what it started
with isn't marked `YOU`.

Exports decide what may go out before they format it (`exports.js`): `booksIn` which books, `listsNamed` and
`exported(picked)` which lists may be named (every format), `exportable(drafts)`, `exportRating` and
`exportText` for a review begun while reading, which stays out unless asked for.

A form that edits a stored record never writes a field that wasn't changed in it. It reads itself twice, with the same
function, as it opens and as it is saved, and `forms.js` says what differs; that is written on the record as it is by then. Compare
with a value taken when the form opened, never with the record: another tab or a sync changes the record in place
(`intoPlace`, `applyRemoteTerms`). Facts that go together are one: a series, its number and its label (no series, no number; the number and its label from one side: also in `merge3` and `takenBack`), the format with the pages
or the length, the writers and the people. The reading status goes through `putLists` only when it was changed.

Putting a book on a list, the lists of a form or a selection, a copy's mark and what a scan does are `places.js`; `putLists`,
`putOn`, `place` and `setHave` in `app.js` only pass it the lists there are. The mark a scan gives
(`scanner.have`) lasts as long as the scanner is open and is never stored as where the next book goes.

## How the server stores a book (3.0 stage 2)

Since 3.0.0 the server stores each book with its reads (`works.to_reads`, see
[plans/reading-records-plan.md](plans/reading-records-plan.md)) in the `data` column, which
Django calls `Book.stored`. `Book.data` is a property: the book as everything else knows it, with
reviews and reading lists (`works.from_reads`), worked out once per row. Read and change it as
before: `row.data[...] = …; row.save()`, `store_unedited(data=…)` and `Book.objects…update(data=…)`
all store reads. Where the change isn't about the reading (a cover, a tag, a category, an edition),
the first two leave the reads as they are stored and lay the rest beside them
(`works.onto_stored`); else, and in an `update` on a query, the book is converted whole. Two things are different: a query on a key of the book
says `stored__` (`stored__boeken=…`, `stored__has_key='trashed'`), and `.only()` says `'stored'`.
The keys the reads take (`reviews`, the reading lists, the progress) are never asked for in a
query. The two shapes are exact copies of each other for every book on production
(`manage.py check_reads`); the earlier copies the history keeps are stored as written, and
`/api/history` gives them as kept before (`works.as_kept`).

Since 3.13.0 the app keeps books with their reads as well (stage 3 of
[plans/app-on-reads-plan.md](plans/app-on-reads-plan.md)), and sync carries them as they are
(schema 5; 4, from 3.0 to 3.12, carried reads that the app turned back into reviews and lists). On
opening, a device with books stored the earlier way copies them as they were into a database of
their own (`bookscan-kept`, kept for one version) and stores them as reads (`ours` in app.js:
`W.asReads`, after `W.upgrade` for older records); a book received, restored, put back from a copy
set aside or from the server's history (which gives books as kept before) goes through `ours`
too. The reading list of a book is on the read it speaks of (`listed`), never in `book.lists`
(where lists of your own in the reading group stay); `reading.js` answers what the app asks of
either shape (`readingList`, `ownLists`, `reviewsOf`, `reviewById`, `progressOf`), and `R.adopt`
puts a reading list that arrives in `book.lists` (a proposal, an import) on the reads. Backup files
are format 2 (books with reads); a format 1 file is read as reads on restoring. `merge.js` merges
reads by id and keeps one listed read (`oneListedRead`, the side preferred); `works.js settle`
gives the list of a read that ended to the latest read of that kind, as `toReads` does
(`oneForTheList`: a review given a day on a book read once, not when, is that read, not a reread).
Combining and splitting books still go through the kept shape and back (`W.combine`, `W.split`):
they are rare, and the same rule as before. The number in a series and its label come from one of
the two books (`W.seriesFrom`, also where a book found becomes another edition; `series_from` in
`works.py`, with the same cases in `tests/fixtures/series/from.json`). What must always be so of a
place in a series is tested over every combination of a few values (`tests/series.test.mjs`), and
the server's test runs `tests/series-cases.mjs` with `node` to see that both say the same. The server stores a book as the device sends it and
gives it out as stored (see [server.md](server.md)). Publishing and the booklog import read a
flat view made from the reads, each row saying what it is (`works.booklog_view`), and write onto
the reads by id (`works.onto_reads`, 3.14.0; see [booklog.md](booklog.md)); the other server jobs
(Hardcover, the fill commands) still read and write `Book.data`. Words with no day and no rating
were, as kept, the book's sentence; since 3.13.0 they are a note only where the app writes them as
one (`reading.js asNote`: into the note itself, or a new review on a book with no note, as before),
and a read's review where written into a read (*Read, not when*'s pencil). `fromReads`/`from_reads`
mark such a read `read: true` where `toReads` would take it for the sentence (`markReads`), so the
kept shape says it too, and every book kept before comes back as it was. The day a read started
lives on its review (`started`), or, for a read finished without one, on its list entry
(`lists.read.started`). `reading.js setStartDay` says it, corrects it or takes it off. Not known is `started: ''`
on the list entry of a read going on, or of one that ended with nothing said: without it the day of the
entry's `at` stands in (`startOf`, `toReads`, `to_reads`), and the read would look like one its list
alone made (`keepEnded`). Invariant 6 holds it. Since 3.12.0 everything that looks at a book's history does it on reads:
`W.readsView(book)` is `toReads` worked out once per version of the book (a WeakMap on the book
object, with a signature of what it is made of: its reviews, lists, progress and `modified`), the
book itself when it has reads already; `W.readsOfBook`, `W.listedReadOf` and `W.statusOf` read it.
`shelves` takes the reading list from the read it speaks of; `lastRead`, `readYears`, *Review
begun*, the reference proposals, the charts (`readsIn` gives `{book, read, flat}`), the year deck and
Over the years (`wrapped.js readsOf`), the journal and calendar, the book page and the exports
(`datedReads`, `siteBooks`) all read reads. Never change a view: it is shared, and what changes a
read is `reading.js`. Since 3.8.0 a review begun while
reading is the read going on even where the book's sentence, carrying the reading post, comes
before it among the reviews (the sentence keeps that post on `synopsisRef`); a book stored the
earlier way comes back the same (`from_reads` reads both) and takes the new shape when it is next
saved. A book given up with nothing written has a review of its own since 3.8.0 (`dnf`, a date,
no text), as the booklog import has always made of an abandoned post. A read with no day, no
review and no post is dropped by `fromReads`/`from_reads` only where a reading list speaks of it
(the read that list alone made); since 3.11.0 one no list speaks of stays a review (given up, the
day not known), on both sides.

Every read of a book has an id no other read of it has, and keeps it: the sync, `merge.js`, an
open form and the journal's address all find a read by it. A list entry of the kept shape says
which read it speaks of (`lists.reading.read`, an id) where `toReads`/`to_reads` would guess
another: they take the latest read that ended, else name it `<book>-open` or `<book>-<list>`, with
`-2`, `-3` behind it where that id is taken (`guessedId`, `latestEnded`). `settle` gives a second
read with a taken id one of its own. `W.intoPlace(book, row)` is how a book in memory takes over a
stored or synced one: the same objects for the editions and reads that stay, each handed out once.
`tests/invariants.test.mjs` holds it (invariant 5), and `ReadsKeepTheirIdsTests` in
`shelf/test_reads.py` for the server's jobs.

A read's date is a day, empty (read, when unknown: the book is on *Read* with no dated review),
or since 3.10.0 a year alone (`'1995'`, a read remembered by its year). A year-only read counts
in that year where years are counted (`readsIn`, `readWithin`, `lifetime.readsOf` through
`wrapped.readsOf(books, { years: true })`), never where a day is needed (the calendar, the year
deck, `bulkDays`, Hardcover's `DAY`), and `publish.for_booklog` leaves it out with the reads
marked `local`. A book's `reference: true` (or `false`, once said no) marks a book to look
things up in; `maybeReference` in app.js proposes the rest.

## What Folio knows of when

Since 3.18.0 one rule says what a feature may claim about *when* (plan in
docs/plans/marginalia-and-on-this-date-plan.md). `journal.js whenKnown(read, bulk)` says how much
a read knows: `'span'` (it said when it started and when it ended, or started and goes on),
`'day'` (the day it ended), `'month'`, `'year'`, `'logged'` (it ended on a bulk day) or
`'undated'`. `bulkDays(reads)` (moved here from wrapped.js, which re-exports it) are the days on
which five or more reads were finished: the day the log was caught up, not the days they were
read; take them from the whole shelf, not the books shown. So:

- a sentence names a day only for `'day'` or `'span'`, and a period only for `'span'`;
- two reads overlapped only when both are `'span'`; nothing is inferred from an end alone;
- a month, a year or a logged day counts in its year (or none) and is never put on a day;
- a book with no read says nothing: not unread, not unloved.

On this date (`onThisDay`) asks it. The journal, calendar, year deck and Over the years kept
their own tests of the same thing; a new feature asks `whenKnown`. Since 3.20.0 the calendar
draws a read with only its end on a bulk day as a hollow dot, *possibly logged afterwards*
(`bulkCounts`, the days with how many, from the whole shelf like `bulkDays`): five on one day is
evidence, not proof, so the day itself is never changed or hidden (the reviewer's reply on the
retest of 3.19.0). Since 3.20.1 a comic or a book under 150 pages (`quickRead`, `quickOf`:
the read edition's pages times its issues; unknown pages are not short) is read in a day, likely
enough: it doesn't count toward a bulk day and is never `logged` on one, in the calendar, On this
date, the year deck and Over the years alike (`loggedOn` in wrapped.js and lifetime.js).

Around this date (`app.js aroundRead`) is the journal at one read: `view.at` is
`book|read|day` in the address (`#/?at=…`, read by `readRoute`, so a reload or Back lands there),
`openedAt` turns Statistics to the journal, and `journalEvents` finds the read's event (`eventAt`:
the day given, else its end, else its start), shows enough of the journal to reach it and brings
it into view once (`journal.jump`). Arriving, before the journal's choices are drawn, `arriveAt`
makes the kind *Everything* if the one chosen hides that event; a kind chosen afterwards drops the
read from the address (`leaveAt`) and is kept (review of 3.19.0, 2). Leaving, the step in history keeps the view, the Statistics choice and
the book's page that was open (`reopen`, which `backTo` opens again). It uses only the events the
journal already has: no new data.

## Server jobs that change records

A management command or timer that changes a book, list or term stores it with
`row.store_unedited(data=…)` (shelf/models.py), never `row.save()` or a `modified` of its own:
`modified` is when you last changed the record on a device, and sync keeps the copy with the
later one, so a job that stamps its time makes an edit typed before it, but sent after it, lose
silently. `store_unedited` keeps `modified`, sets `changed` and writes only if nothing stored the
record since the job read it, neither a device (`modified`) nor another job (`changed`) (False:
leave it for the next run). Publishing, which must not
skip, lays its changes over the newer copy instead (`save_row` in shelf/publish.py).

Whatever writes a book, the copy it replaces is kept (a trigger, `BookVersion`, see
[server.md](server.md#earlier-versions-of-books)); the app's *Earlier versions* (openHistory)
brings one back through `asItIsNow`, which keeps the booklog's fields and the Trash as they are
now. A migration that rebuilds `shelf_book` must create the trigger again (HistoryTests).

A job or lookup that fills a detail asks first whether it may (`may_fill` in shelf/sources.py,
`W.mayFill` in the app: empty, and not cleared by hand) and says where it found it (`came_from`,
`W.cameFrom`): an edition's `from`, a book's `workFrom`. A form or bulk edit marks what it
changed as `"you"` (`W.byHand`). `from` travels with the other facts of an edition (works MOVED).

## Releasing

Run the tests, add the version to [release-notes.md](release-notes.md), and bump
`APP_VERSION` in `app.js` and `folio-version` in `index.html` with it: the version is
shown at the bottom of the settings sheet, so you can tell which build is running, and a page
whose version is not the script's is reloaded once (an old page from the cache next to a new
script, while a new version's service worker takes over). `tests/page.test.mjs` and the deploy
both refuse the two apart. The deploy runs both test suites and the three browser scripts first
and copies nothing when one fails; it also refuses a script that doesn't parse (`node --check`
on each `.js` at the top, as a module): it would stop the whole app. How a push reaches the
server, and installed copies, is under [Updating](server.md#updating).
