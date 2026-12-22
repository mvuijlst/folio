# Release notes

What each version of Folio changed, newest first, written from the commit history. A version is
what `APP_VERSION` in `app.js` says (shown at the bottom of Settings); every push to `main`
deploys one. The first number changes when the shape of the data does (2.0: books hold editions),
the second when something is added, the third for a fix or a touch-up. Versions that share a
minor number are folded into one entry. Folio was *Bookscan* until 1.4.

**Old copies can't sync.** The server refuses a sync from an app older than the data it holds:
from before 2.0 (editions), from before 2.33.0 (the Trash, sync schema 3), from before 3.0 (reads, sync schema 4) and from before 3.13.0 (reads kept on the device, sync schema 5). Such a copy says
so under Settings and updates itself the next time it is opened. See [server.md](server.md#updating).

Add an entry here with each release (see [development.md](development.md#releasing)).

## 3.27.8 · 2026-12-22

- **A series taken off one selected book takes its number along.** With *Select* and a single book, the number stayed behind unseen, and came
  back in the next series you gave the book. A number left behind like that goes when the book gets a series there.
- **Number 0 in a series counts as a number.** Give several books a series, make one of them number 0 and take the change back: the series
  went and the 0 stayed. Now both stay, as with any other number. Combining number 0 with a book without a number no longer takes that book's label.

## 3.27.7 · 2026-12-22

- **Combining two books keeps a number in a series with its own label.** Number 6 combined with *4/5* gave a book that showed *4/5* and stood
  at 6. The number and what is shown instead of it now come from one of the two books: the one that stays, or the one whose title you choose.
  The same goes for a book found that is added to one you have as another edition.

## 3.27.6 · 2026-12-22

- **A book you restored isn't overwritten by an old form.** A form that couldn't save, as its book was deleted for good, saved after all once you
  restored the book from a backup: the old title and tags were back, and the book was in the Trash. Such a form never saves now;
  it says to open the book again. A review you were writing does go on the restored book, so no words are lost.
- **The number in a series and what is shown instead of it (*4/5*) stay together.** Changed to 6 on one device and to *4/5* on the other, a book
  showed *4/5* and stood at 6. Folio asks which one was right now, and *Undo* of numbering several books leaves both as you made them since.

## 3.27.5 · 2026-12-22

- **A book deleted for good stays deleted.** With its form, the sheet of one of its editions or a review still open in another tab,
  saving that brought the book back into the Trash. Now the form says that the book was deleted for good meanwhile, and nothing is
  saved. The same goes for the buttons on its page and for an *Undo*. A restore still brings a book back, and so does
  *Undo* right after combining two books.
- **A number in a series never outlives the series.** Take a book out of its series in one tab while you correct its number in
  another, and the number stayed behind, to turn up in the next series you gave the book. The number you corrected now
  brings its series along; between two devices, Folio asks which one was right.

## 3.27.4 · 2026-12-22

- **A form saves only what you changed in it.** With *Edit details* open in one tab and the book changed in another, saving the
  form put the old values back of everything on it: correct a title, and a read begun meanwhile in the other tab was lost,
  a book just finished was back on *Reading*, a tag just added was gone. What you left alone now stays as it is by then;
  what you changed in both places is as the form says. Tags and categories are put together: the ones you add or take off here,
  on the ones the book has by now.
- The same goes for the sheet of an edition, *Add to* the booklog, and the forms of lists, saved searches, roles, tags and
  categories and of your public library, when a sync brings a change from another device while one is open.
- An edition deleted in another tab while its form is open is no longer written to: Folio says it isn't there any more.

## 3.27.3 · 2026-12-22

Three fixes for books you have several copies of.

- **Select remembers which copy you selected.** When a search, a filter or a change in another tab made the row show
  another copy of the book, or hid it, *Edit* changed that other copy: marking a spare copy *Gone* could end the loan of the
  one lent to Jan. A row that shows another copy than the one you selected is no longer marked as selected; tap it to
  select that one instead. If the copy you selected isn't there any more, the book is left alone and Folio says so.
- ***Remove* and *Replace* under *Lists* leave the paper copy alone when the row shows the e-book or audiobook.** What you
  choose with *Replace* goes on the e-book too.
- **A copy is no longer gone and in a place at once.** That happened when you marked it gone in one tab while a form
  with its place was open in another, or did the one on your phone and the other on your computer. A form now saves only what you
  changed in it: choose a place, and a copy marked gone meanwhile is here again; choose none, and it stays gone. For two
  devices, Folio asks which one was right.

## 3.27.2 · 2026-12-22

- ***Remove* and *Replace* under *Lists* (*Select* → *Edit*) change only the copy each row shows.** They took every copy
  of a book off the list, so taking the copy at home off *Lent out* also ended the loan of the other one. The counts
  beside the lists are of the copies shown too.

## 3.27.1 · 2026-12-22

Eight fixes, most of them for books you have several copies of.

- **Moving books with *Select* → *Edit* moves only the copy each row shows.** It took every other copy of
  the book out of its place too, with its note: a second copy lent to Jan was no longer lent to anyone.
- **Lending from there lends the copy shown.** When another copy of the book was lent already, that one got
  the new name instead.
- **Undo of a change to several books leaves a copy in one place.** One you had moved again since ended up in
  both, or gone and in a place at once; now it stays where you put it, and the message says so. The reading
  status is treated the same way. A list you added since no longer keeps Undo from putting the copy back.
- **The day a read started and the day it ended, corrected in two tabs**, could be stored the wrong way round, or one
  was dropped without a word. The form now says what was changed meanwhile and stays open. When it happens on two
  devices, Folio asks whose dates to keep.
- **A phrase between quotes is found within one thing**: *"dune frank"* no longer finds *Dune* by Frank Herbert. A
  phrase that runs over a line break in a review is now found.
- **An export of part of the shelf says what goes in**: every edition of each book (JSON), or a row per read
  with the edition that was read (Goodreads).

## 3.27.0 · 2026-12-22

- **Scan a pile as *Can go* or *Gone*.** The pill at the top of the scanner now also asks about *This copy*.
  Every copy you scan is marked so until you close the scanner. A copy that can go stays where it is, unless you
  choose a place for it too; the next book you add goes where books always went.
- **A copy marked *Gone* that you scan onto a place is here again.** It was put on the list but stayed marked
  gone. Putting it in a place from *Select* does the same. With several copies of one ISBN, a scan is no longer
  taken for the one that is gone.
- **Export what is on screen now**: the place with its filters and its search (the pile that can go, say), or
  the books you selected. Such an export can leave out which lists the books are on, with the notes.
- **What the server does by itself** is under Settings → *About*, for a staff account: when each job last
  worked, and why it failed. When one hasn't worked for too long, the line under *About* in Settings says so.
- In the exports for Hugo and Eleventy, a book on *Read* without a day no longer gets the rating of a review still being written.

## 3.26.0 · 2026-12-22

Six things that make it easier to use.

- **Move a copy from the book's page**: tap the list it is on (*Library*, *Lent out: Jan*) and choose another
  place, without going through *Edit details*.
- **Back in a book's form returns to the book**, as *Cancel* does. So do Back in a review, a copy's details and
  *Where details come from*. It used to close the book too. What you typed is still asked about first.
- **The rating is always there** in the list and on the cards. On a phone a long publisher pushed it off the
  line; now the publisher is cut short.
- **On *Read*, the filters *Year read* and *Rating* come first.**
- **Your latest year** (*Your 2026*) is at the top of the charts of *All books* and *Read*.
- **On a wide screen** covers, cards, the charts, the calendar and *Over the years* use the room there is, up
  to 1,440 pixels. The list and the journal keep a width you can read across.

## 3.25.1 · 2026-12-22

One Dutch word for each thing.

- The Dutch app said some things in two or three ways. Now a review is a *bespreking*, a series a *reeks*, the
  shelf your *boekenkast*, a rating a *score*, an edition a *kopie*, the booklog *het boeklog*, and saving
  *opslaan*. How far you are in a book is a *bladzijde*; a *pagina* is a page of an app or a website.
- The order by length is *Lengte* (an audiobook's own is still *Duur*). *Zo laten*, *Geen dubbel* and
  *Onbekend* replace *Laten zo*, *Niet misschien hetzelfde boek* and *Niet gezegd*.
- Only words: no book, list or address has changed, and neither has the English.

## 3.25.0 · 2026-12-22

Eight things put right.

- **Statistics isn't remembered.** A look at the journal made Folio open in statistics the next time.
  A device now remembers list, covers or cards only. Another place still stays in statistics, and an
  address that names the journal still opens it.
- **A review with a day puts the book on *Read*** when it was on no reading list, so *Start reading* is no
  longer offered for a book you have just reviewed. A book on *To read* stays there, and one you took off
  *Read* stays off when you correct an old review.
- **A change to several books can be taken back until you close Folio**: tap *Select*, and the bar offers
  *Undo the last change*. What was changed in those books since stays, and the message says so.
- **A book found by description is asked its format**: *Paper*, *E-book* or *Audiobook*, where nothing says
  it. *Needs attention* has a new kind, *Without a format*, for the ones added before. One of those that is
  on a list such as *Library* is no longer said to have no copy, and counts as owned in the export for Goodreads.
- **By hand after a scan no catalogue knew** has the language and the format filled in: the ISBN and the
  barcode say them.
- **The cover page** says there are no other covers when none can be shown. It kept saying *Looking in
  the catalogues…*.
- **The page of all series** has no *Order* button any more. It did nothing there, and changed the order of *All books*.
- **A public library speaks to its visitors.** The year is *2025 in books*, not *Your 2025*, and no card or
  discovery says *you* or *your* for the owner. The filter *This copy*, with one choice, is gone there.

## 3.24.0 · 2026-12-22

Slips in series, what you have of a book, and half stars.

- **Numbers and names in series** (*Nummers en namen in reeksen*) is a new kind under Settings →
  *Needs attention*, with a page of its own: two books on one number, books without a number where the
  rest of the series has one, and one series under two names (*Vrouwen in 't Wit* and *Vrouwen in ’t
  Wit*). Choose a name and all its books get it, with Undo. *Right as it is*, *Has no number* and *Two
  different series* are remembered, on your other devices too; a third book on the number is said again.
- **Possibly the same book** also finds a translation held as a book of its own, by its original title:
  *De Silmarillion* beside *The Silmarillion*. *Combine* keeps the title of each edition.
- **Already on your shelf** says what you have: a line for each copy, with its format, where it is, and
  *Can go* or *Gone*. *Only on To read: no copy yet* when there is none. In the scanner and in what a
  description finds; a scanned book that joins one you had says *You also have*.
- **Export for Goodreads, StoryGraph…** gives half stars: a 7 is 3.5, where it was rounded up to 4.
  Nothing else in the file has changed.
- The scanner's buttons at the bottom fit on a narrow phone with enlarged text.

## 3.23.0 · 2026-12-22

The day a read started, and forms that say what is wrong.

- **Started on** (*Begonnen op*) stands in the review form beside *Read on* and the rating: the day a
  read started can be given, corrected, or taken off with *Not known* (*Niet bekend*). Folio takes the
  day a book went to *Reading*, and where that was wrong there was no way to say so. It works on the
  read going on, on one that ended, and in *Mark as read*; never after the day it was read. A day
  taken off stays off: marking the book as read, a sync and the booklog's import leave it so, and a
  post that had it loses it.
- **Why something isn't saved** stands in the bar with the buttons, in every form. It was at the
  bottom of the page, out of view as soon as the cursor went to the field: Save looked dead.
- **The keyboard in a sheet.** What is open has the focus: Tab goes through the sheet and no longer
  through the shelf behind it, and after Escape you are back on the book you opened.
- **Another edition filled in by hand** starts with the format and the language of the one beside it,
  no longer with its ISBN, publisher, year and pages. Those were saved as typed by you, so no lookup
  would ever put them right.
- A day half filled in says so when you save, instead of counting as no day.

## 3.22.0 · 2026-12-22

Finding a book.

- **Words in any order.** *pratchett guards* finds *Guards! Guards!*: every word has to occur
  somewhere in what a book says, not all of them in one run. Words between quotes are still one
  phrase: *"de zee"*. A saved search of several words can find more than it did, never less.
- **Tags, categories and the original title are searched**, tags and categories by their Dutch and
  their English names. *young-adult* is on 115 books, and typing it found none.
- **Why a book was found** is said first on its line where the row can't show it: *in a review*,
  *tag: dragons*, *category: fantasy*, *original title: …*.
- **A tag opens.** On a book's page a tag leads to all the books that have it: a place with its own
  address, order, covers and Statistics, as a writer has.
- **Nothing found here, but on the shelf:** *3 in All books* takes the search there.
- **How many were found** stands beside the chips of the filters, and a screen reader says that
  number instead of the whole list.
- The search box is there in a place with a few books too, and `/` puts the cursor in it.

## 3.21.5 · 2026-12-22

Small things that were wrong.

- **What you are typing stays.** A sync that changed the open book drew its page again, over a page
  number half typed.
- **Quicker with many books.** Drawing the shelf is up to twice as quick, Statistics takes a
  third of the time, typing in the search no longer waits for the shelf, and a second tab no longer
  freezes when many books are changed in the first.
- **Dutch on a phone:** *Vervangen* was off the screen when changing several books at once. With
  enlarged text, buttons that don't fit beside one another now go under one another.
- **Counts say 3.563 everywhere**, not only in Statistics (3,563 in English).
- **The light theme's faint text is darker**, so the line under a title is easier to read.
- **Undo** of *Edition added* and *Edition in the Trash* shows on the open page, and *Book dropped* is
  only said once it is so.
- **Release notes** are always the latest, no longer announce a new version that isn't there, and
  leave no extra step for Back.
- In *More* on a phone the place you are in is marked. Ancient Greek, Old English, Old Norse and
  Classical Mandaic go by their names, not by a code. *All on To read* in the series window adds all
  volumes at once. With reduced motion on, nothing flickers.
- A public library with a backslash in its title opens again.

## 3.21.4 · 2026-12-22

- **Under the bonnet: more is tested before a version goes out.** Among other things the whole
  app is walked through in Dutch, on a phone, on a phone with enlarged text and on a desktop.
- In Dutch *Type the ISBN* is **ISBN typen** everywhere (it was *Typ het ISBN*), and 25 sentences
  the app no longer says are out of the dictionary.

## 3.21.3 · 2026-12-21

- **Reading a book again can't cost you the review of the first time.** When one of the server's
  own jobs (a cover brought in, tags, page counts) saved a book you had finished and started
  again in Folio, both reads could end up with one id, and the devices then wrote the second over
  the first, review and all. Every read now has an id of its own and keeps it, and a job that
  changes something else leaves your reads exactly as they were. No book on the shelf had been
  hit: every earlier version the server keeps was checked, and no review was lost.
- **Read twice, neither day known**, stays two reads on the server too; a reread with a rating but
  no day no longer gets an empty read beside it.

## 3.21.2 · 2026-12-21

- **An audiobook's length in English is 20h 27m**, not the booklog's Dutch *20u 27m*: on its
  page, its editions, the time left and the public website. It is still kept as the booklog has
  it. The length and the time left can be typed as *20h 27m*, *20u 27m* or *20:27*.

## 3.21.1 · 2026-12-20

- **In one go says where the runs fall**, not when a habit began (the reviewer's wording): "23 of
  24 times you read at least four books of a series in one go were since 2021. The only earlier
  time was in 2012. You went furthest with Shatter Me: 10 books in 5 days." Up to three other
  years are named; a run's books are counted as books, not volumes.

## 3.21.0 · 2026-12-20

- **In one go** (*In één ruk*), a new discovery in Over the years: series read straight through,
  four books or more of one series with at most two days between each, from the year your log is
  kept and never on a day of logging in one go. Said once there are eight such runs, with the
  years most of them fall in ("23 of 24 … since 2021") or, spread evenly, as a habit of long
  standing; the run with the most books in the fewest days is named. Its picture is a square for
  each run in the year it began; the books behind it come per run. Books only, as every discovery
  (the reviewer's suggestion; Michel chose books only).

## 3.20.1 · 2026-12-20

- **A comic or a book under 150 pages** is likely read in a day, so finishing several on one day
  is no sign of logging afterwards: they no longer count toward the five that make a day
  *possibly logged afterwards*, and their dots stay solid. The same rule holds for On this date,
  the year deck and Over the years, which leave such days out.

## 3.20.0 · 2026-12-20

- **Hollow dots in the calendar.** A read that says only the day it ended, on a day you marked
  five or more books as read, is a hollow dot: *possibly logged afterwards*. Pointing at it, or
  the month's list, says how many were marked as read that day and that it may have been read
  on another day. The day stays as you recorded it, and a dot stays hollow however the filters
  narrow the books shown. (The outside reviewer's suggestion.)

## 3.19.1 · 2026-12-20

What a retest of 3.19.0 by the outside reviewer found:

- **A review saved in one tab put back the edition** another tab had switched to meanwhile (and
  could do the same to a rating). The review form now saves only what you changed in it; what
  was changed elsewhere stays.
- **Delete for good, refused by the device's storage,** said *Deleted for good*, emptied the
  Trash until a reload, and left a deletion waiting for the server. Now a deletion happens on
  the device first; refused, Folio says so and the book stays in the Trash. *In the Trash* and
  the scanner's *Undo* wait the same way.
- **Around this date with a journal set to one kind** could go to another day of the read (its
  start instead of its end), and choosing a kind afterwards seemed to do nothing. It now goes to
  the day it names, showing *Everything* if needed, and a kind chosen there stays.
- **On this date** showed a book begun and finished on the same day twice; it is one entry now,
  *Started and finished*.

A correction to 3.18.1's note: a change is shown at once and taken back if the storage refuses
it, rather than shown only once stored. Nothing refused stays shown, or goes to the server.

## 3.19.0 · 2026-12-20

- **Around this date** (*Rond deze datum*): under each read on a book's page, and under each
  book in On this date, a way into the journal at that read, lit for a moment, to see what you
  read before, after and alongside it. A book read twice has one for each read. *Back* comes to
  where you were; *In the calendar* shows the read's month. (An idea of the outside reviewer.)

## 3.18.1 · 2026-12-20

What a follow-up outside review of 3.18.0 found:

- **"Saved" means saved.** A change this device's storage refused said *Progress saved* (or
  closed its form) all the same, and showed the change until a reload took it away. Now every
  change is shown only once it is stored; refused, Folio says so, shows what is stored, sends
  nothing to the server that wasn't stored, and a form keeps what you typed.
- **A review written while another tab marks the book as read** kept no day and became a draft
  again. Saved now, it is the finished read's review, with the day it ended.
- **I'm reading this one**, in an edition's sheet, changed the book's edition but not the read's:
  *Mark as read* recorded the other one. It now does what *Another one* does, also for a book
  on *To read*.
- **Back from Type the ISBN** left an empty scanner. It now goes back where you were.
- **On this date** showed a read going on on 29 February of a year without one, and could miss
  a day of five or more marked as read until a reload.
- Browser tests for all of these, run by the deploy (tests/e2e/regressions.mjs).

## 3.18.0 · 2026-12-20

- **On this date.** At the top of the journal (Statistics → Journal): what you finished, gave
  up, started or were in the middle of on this day in other years, newest first, with the
  first sentence of what you wrote. Move to another day with the arrows. It names only days
  your reads said: a read you were in the middle of shows only when both its days are known,
  and a day on which five or more books were marked as read (the day the log was caught up) is
  left out. It follows the filters and search, as the journal does.
- Underneath, one rule for what Folio may say about when, written down in development.md:
  `whenKnown` in journal.js, which new features ask.

## 3.17.0 · 2026-12-20

Five things wrong, found by an outside review of 3.16.1, and one thing missing:

- **Start reading on any book.** A book on no reading list (just added, or on the shelf for
  years) has **Start reading** and **To read** on its page. It had no way to start it there.
- **Two tabs no longer undo each other.** With Folio open in two tabs (or the installed app and a
  tab), saving progress in one undid a review saved in the other. A save now puts the other
  tab's change together with its own, and the other tabs take each change as it is made.
- **A restore the device couldn't store says so.** It said *Restored* and showed the books,
  which were gone after a reload. Now nothing shows as restored before it is stored; when the
  storage refuses, the page says how much was written, with *Try again*.
- **Exports leave out what you leave out.** Hugo and Eleventy named every list a book was on,
  also the ones not chosen. And a review begun while reading went into every export; it stays
  out now, words and rating, unless you tick *Include reviews still being written*.
- **Another one changes the read too.** Saying you are reading another edition changed the
  book's edition but not the read's, so *Mark as read* recorded the first one. Now the read,
  the progress box and the finished read agree. A finished book no longer shows how far along
  its last read got (*27% read*).
- **Type the ISBN doesn't start the camera.** It asked for the camera and, refused, showed the
  form over a warning that the camera was off.

## 3.16.1 · 2026-12-20

Four things that happened to a read, found by testing what must always hold for one (the four
invariants of the outside review of 3.14.0, now run as property tests):

- **A reread marked as read with nothing said and no day** stays a read of its own, with the day
  it began and the edition it was read in. It used to give that start day to the earlier read,
  and to be left out or taken for the next read when the book was started again.
- **The first words of a review begun while reading** go into the read going on: it keeps its
  start day and its edition, instead of a new read taking its place.
- **A read without a day keeps its start day** when the book leaves its list (given up, then put
  on *Read*, it lost it).
- Folio never gives a read a start day after the day it ended, also in books kept the way they
  were before 3.13 (the booklog's import, old exports).

## 3.16.0 · 2026-12-20

- **Release notes in the app.** Settings → *About* → *Release notes* (so called in Dutch too) shows
  this page: the latest ten versions, then *Show earlier versions*. It is read from
  `docs/release-notes.md`, which the deploy now copies to the server (the rest of `docs/` still
  stays behind), so it is always the notes of what is live. In English, as written.

## 3.15.2 · 2026-12-20

- **A book taken off Reading (or To read) and put on no other list stays off it.** Its booklog
  post still said *reading*, so the next import put the book back on Reading, however often it
  was unticked (The Ancient Mind). Publishing now deletes the post that says the book is to be
  read or being read when the book is on no reading list any more, as it does for a read that
  was deleted; posts of reads that ended stay. To keep a read, mark it *Read, I don't know when*
  or *Did not finish* instead.

## 3.15.1 · 2026-12-20

- In Over the years, the discovery that a category is rated higher lately is called **Higher
  ratings** (*Hogere scores*), and lower **Lower ratings** (*Lagere scores*), instead of *Kinder*
  and *Harder* (*Milder*, *Strenger*): a higher average may as well mean better chosen books, so
  it says what happened, not why. Its sentence says how many books each side rests on: "on
  average for science fiction: 206 books before 2024, 49 since". From the outside review of 3.14.0.

## 3.15.0 · 2026-12-20

**Over the years shows what it found.** Every discovery opens the books behind it (asked for by
the outside review of 3.14.0: "12 of 15" should show the fifteen):

- Under each, *The 15 books behind it* (*De 15 boeken erachter*); a click on the large figure
  opens it too. Each book comes once with every read it had: its day and rating, one after the
  other for a book read again, the format or language where that is what the discovery says.
- The books come in groups that say what they show: the same rating and another; before and
  since with how many books and the average of each (so a category rated higher lately shows
  how many books that rests on); each writer or series with the years between; the books by a
  writer new to you in the first years and the last; a category in the first era and the
  latest; each era with its paper, screen and ear; the books not in your usual language.
- Opened, the discovery takes the whole width, its sentence and picture keeping their size.
  Groups with many books stay folded until opened, and nothing is drawn until it is. A book opens
  on a click; what was open stays open when you come back from it or change the view.

## 3.14.1 · 2026-12-20

Four things found by an outside review of 3.14.0, three of them about reads:

- **A review begun, finished on one device while you went on writing it on another**, no longer
  comes together as the new words with the ending: a review nobody finished, which a public list
  would show. Both changed that read, so Folio says so on the book's page and you choose (*Use
  mine* or *Keep the newer one*); either way the read is one device's, whole.
- **A read without a day stays.** *Read, I don't know when*, then *To read* (or *Edit → Reading
  status*), then *Start reading*: the first read is kept as *Read, not when*, as it already was
  when you started the book straight from *Read*. Words given to such a read stay its own:
  *Mark as read* on the reread no longer opens on them and gives them the new day. Taking the
  book off the reading lists, or from *Read* to *Did not finish*, is still how you say a read
  wasn't one.
- **A read keeps its edition.** A read given up without a review is of the edition you were
  reading; before, starting another edition later made it look like a read of that one (in the
  charts and the filters). A planned read that starts is of the edition you start.
- **The calendar on a phone** opens on the latest month of the year with a read, its books listed
  under it, instead of on an empty December.

## 3.14.0 · 2026-12-20

Stage 5 of the plan for the app on reads ([app-on-reads-plan.md](plans/app-on-reads-plan.md)):
the booklog on reads. Publishing no longer guesses which words are your note and which a review
you have begun: the server reads each book from its reads, where that is said. Words begun while
reading are never published. Before, a book added to the booklog while you were reading it took
them for its note and published them as the post's text, and words begun on a read that already
had a post of its own could reach that post. What publishing and the nightly import change is
written onto the reads as your devices stored them: a read's post and the book's booklog state,
nothing renamed or moved.

Checked on a copy of the whole shelf against a copy of the booklog: the import gives every book
(4,117) the same as 3.13.0; 200 books edited on the copy (reviews changed, rereads added)
published to two copies of the booklog, by 3.13.0 and by this, made the same 135 commits, byte
for byte. No book on the shelf has words begun waiting, so nothing was published that shouldn't
have been.

## 3.13.0 · 2026-12-19

Stage 3 of the plan for the app on reads ([app-on-reads-plan.md](plans/app-on-reads-plan.md)):
the app keeps each book with its reads, as the server does, and the sync carries them as they
are. On opening, the books on the device are copied as they were into a store of their own (kept
for one version) and stored as reads; the reading list a book is on is the read it speaks of.
Backups are written with reads (format 2: 3.12 can't restore them; older files still restore
here). An older copy of Folio is told to update before it syncs (sync schema 5), since it can't
keep what this one stores.

What you see stays as it was, with one fix: words written into a read with no day (*Read, not
when*, through its pencil) are that read's review, no longer taken for the book's *Note*. Words
with no day and no rating written as a new review on a book with no note, or into the note itself,
are the note, as before. Checked on a copy of the whole shelf (4,026 books): every book the same
through the change and back; the lists, counts, charts, Statistics forms, both exports and twelve
book pages the same as 3.12.0; starting, progress, giving up, Mark as read, reviews, the Trash, bulk
edit, adding a book, restoring an old backup and Undo tried on it; and the two-device journey.

## 3.12.0 · 2026-12-19

Stage 2 of the plan for the app on reads ([app-on-reads-plan.md](plans/app-on-reads-plan.md)),
nothing to see again: what looks at a book's history now reads its reads, the shape the server
keeps, worked out once for each version of a book: the reading lists, *Year read* and the other
filters on a read, the charts, Your year in books, Over the years, the journal and the calendar,
the book's page and the exports. Checked on a copy of the whole shelf against 3.11.0: every list,
count, chart, export and book page tried came out the same.

## 3.11.0 · 2026-12-19

Stage 1 of the plan for the app on reads ([app-on-reads-plan.md](plans/app-on-reads-plan.md)),
nothing to see: what happens to a read (start, progress, words begun, Mark as read, Did not
finish, editing a review, Read I don't know when, back on Read) is now done on the book's reads,
the shape the server and the sync keep, and comes back to the app as before. Tested against the
earlier code on every sequence of up to three steps, on the shapes a book can have.

- A book given up before anything was written, when the day isn't known, keeps that read through
  the sync; it used to be lost there.
- Starting a book read again starts from the edition last read, as it did, now also on reads.

## 3.10.0 · 2026-12-19

The first cases of the plan for the app on reads ([app-on-reads-plan.md](plans/app-on-reads-plan.md)):

- **Read, I don’t know when** on a book's page puts a book you have read, but never logged, on
  *Read* without a day: counted in no year, published nowhere. Its pencil can give it a day later.
- **Only the year** in the review form, for a read remembered by its year alone: it counts in that
  year under *Year read* and in *Over the years*, never on a day (calendar, year deck), and the
  booklog doesn't get it. Adding a book read without a day to the booklog asks for the day first.
- **Reference work**, a mark for books to look things up in (cookbooks, dictionaries): in the
  book's form and in *Edit* for many, shown beside its categories, a filter under *Other*, and
  *Maybe reference works* in *Needs attention* for those tagged so, or cooking, language and
  computing books without a read, until you say yes or no.
- A book's page with no reads says *No reads logged*, not *No reads yet*.

## 3.9.2 · 2026-12-19

- In English, a category's name is English even without the booklog's names (signed out, or
  before they arrive): Over the years said *geschiedenis + religie* for *history + religion*.
- The README shows Over the years, with a picture of the page (`docs/screenshots/over-the-years.webp`).

## 3.9.1 · 2026-12-19

- Over the years counts a writer's books, not their reads: a book read twice is one book (Terry
  Pratchett was 37, is 35), and the writer read over the longest stretch needs five books, not
  five reads.

## 3.9.0 · 2026-12-19

- **Over the years** (*Door de jaren*): a fourth choice in Statistics, beside the charts, the
  journal and the calendar, when the reads shown span ten years or more and hold a hundred books.
  It tells what all your dated reads say together that no single year does, each as a sentence
  with a small picture: how you rate first (books read again that kept their rating, a category
  rated higher or lower lately), then the writer read over the longest stretch, writers and series
  you came back to after years, fewer new writers than you used to read, a pair of categories
  that belonged to a few years, a category's share then and now, from paper to a screen to your
  ears, and years whose languages differed. Writers, series and books named open their pages.
  It follows the place and its filters (on fantasy, it is about your fantasy). Comics count in
  none of it; the line at the top names them apart. A gap between two reads counts only from the
  year your log is kept (before it, a writer missing is one read but not logged), and nothing is
  said from tags, which date a word, not a taste. Worked out in `lifetime.js`.

## 3.8.1 · 2026-12-19

- **The calendar under one Year read has no year to go to.** With *Year read* on a single year,
  the calendar is that year without its title or arrows (the filter already says which); with a
  span it goes only between the span's years that have reads, as 3.8.0 made it. A shelf with
  reads in one year only shows that year without arrows.

## 3.8.0 · 2026-12-19

From an outside review of 3.7.0: three things it found wrong with reads, and the calendar on a phone.

- **The calendar's months can be chosen.** Tap a month's name above the bars: the books read in
  it are listed under the year, with their covers, their days and how long they took, and their
  bars stand out from the rest of the year (on a phone, a read of a few days was a sliver too
  small to read or tap). Pointing at a book in the list lights its bar; tapping it opens it.
  Tapping the month again lets it go.
- **Mark as read finishes the review you began, not the book's sentence.** A book with its
  sentence (from the assistant, or its booklog page) whose review you began while reading opened
  the review form on the sentence; *Mark as read* now finishes what you wrote, as it does for a
  book without a sentence (the sentence stays the book's note). The way a book becomes reads (for
  the sync and the server) had the same muddle and takes the review begun as the read going on.
- **Giving a book up without a word about it keeps that read.** *Did not finish* with no review
  begun left nothing but the list entry, so the journal didn't show it given up, and starting the
  book again took that read away. It is now a read of its own, given up that day, with when it
  started. Starting again a book given up before 3.8 in the same way keeps that read too (with its
  day when Folio ended it; one put on *Did not finish* otherwise keeps no day, not a made-up one).
- **The journal and the calendar follow *Year read* and the filters of a copy as the charts do**:
  by the read, not the book. A book read in 2020 and in 2026 shows, under 2020, only what happened
  in 2020; the calendar offers only the years of the span, and a filter on format or language
  keeps only the reads of an edition that passes it.

## 3.7.0 · 2026-12-18

- **The journal and the calendar are part of Statistics**, not a view of their own: they are only
  about reads. A switch at the top of Statistics chooses *Charts*, *Journal* or *Calendar*, and it
  is there only when the books shown include one read or given up (on *To read*, say, it is just
  the charts). The calendar says "1 day", not "1 days".

## 3.6.1 · 2026-12-18

- **What happens to a read is one module of its own** (`reading.js`; section 7 of the outside
  review of 3.0.1). Starting a book (or reading it again), saying how far you got, beginning its
  review, finishing it, giving it up and changing a read are each one operation on one read, found
  by its id, which leaves the others as they were; the book page, *Mark as read*, *Did not finish*,
  the progress form and the review form call them. Nothing works differently: tested on their own,
  with the reread and Did-not-finish cases of that review, and in the app.
- In Dutch the journal said a finished book was *Afgelopen* (as a series is); it says *Uitgelezen*.

## 3.6.0 · 2026-12-18

- **A journal of your reads, and a calendar of them** (ideas from the outside review of 3.0.1).
  A fifth view, beside Statistics, of what the place shows: *Journal* lists what happened, newest
  first and by month (started, finished with its rating, given up); *Calendar* draws a year of
  reads from the day each started to the day it ended, overlapping ones one above the other. What
  is not known is not drawn: a read that says only when it ended is a dot on that day, apart.

## 3.5.0 · 2026-12-18

- **See your public library as a visitor would, before sharing it** (an idea from the outside
  review of 3.0.1). Under Settings → Public library, *See it as a visitor* opens the library as
  it would be, worked out by the server exactly as for visitors, for you alone; it says so at the
  top, with the way back to your shelf.

## 3.4.2 · 2026-12-18

- The README and the guide show Your year in books: four cards of a 2024 deck (the pace as a
  curve, a good run among the ratings, old friends, and the year as a bookshelf), drawn from
  Folio's own data. Nothing in the app changed.

## 3.4.1 · 2026-12-18

- **A change made offline no longer overwrites another device's because its time is later.**
  Each change to a book now says which copy of it the device started from. When another device
  changed the book in between, the server keeps its copy and says so, and the device puts the
  two together as it already did the other way round: your review and the tag added elsewhere
  both stay, or, where both changed the same thing, yours is kept aside to choose. Before, this
  only worked when the other device's change was the later one, so it depended on the order of
  events and on the devices' clocks (found by an outside review of 3.0.1). The earlier copy
  stayed in the book's history.

## 3.4.0 · 2026-12-18

- **Ups and downs.** A new card in Your year in books puts every rated book of the year as a dot
  across the months, its height the rating, against a dashed line at your own average, and says
  the strongest of three things in amber: a run of books at ★ 8 or more (or ★ 6 or less) as long
  as any year's (*12 op rij*: 2026, 10 May to 15 July), a jump of 8 points or more from one book
  to the next (*★ 9 → ★ 1*), or a second half of the year a point better or worse than the first.
  The covers of the books it names stand above their dots. Books only, 12 rated at least; not
  beside a slide card about the same books.
- **Old friends.** A card for the year's writers you were already reading ten years or more
  before, three at least, each with their years as a row of dots (*6 schrijvers van dit jaar las
  je al vóór 2016. Terry Pratchett al sinds 1988.*). A writer the long wait already tells of is
  left out of it.
- A year's deck now holds up to ten findings instead of seven.

## 3.3.1 · 2026-12-18

Five fixes from an outside review of 3.0.1.

- **Add review while rereading** writes about the read going on. It used to open an earlier read
  that had only its date, so a reread's review went to the read of years before (and would have
  been published to that read's post). Each earlier read that ended without a review now has its
  own pencil to add one.
- **Did not finish with a review begun** keeps one read: the review becomes that of the read you
  gave up, with its start and end day, as *Mark as read* finishes one. It used to leave a
  finished read with the review beside the one given up. *Undo* puts the review back as it was.
- **A rating in a review still being written stays home**: the public library works out a
  book's rating from the reviews visitors are shown, so a provisional rating no longer shows
  there on its own.
- **A read starts on the day it started where you are.** The start day was the day in UTC, so a
  book started before one in the morning in Belgium (two in summer) started the day before.
  *Start reading* now keeps the calendar day with the read.
- **An edition added to a book gets an id of its own** (not *e2*, *e3*, …), so two devices that
  each add an edition to the same book keep two editions when their changes are put together,
  instead of one made of both. Existing editions keep their ids.

## 3.3.0 · 2026-12-18

- **Your pace, as a curve.** A new card in Your year in books draws the year's share of its
  books finished by each day, January to December, with every other year (15 books or more)
  faint behind it, and says the strongest of three things in amber: the day this year was
  further ahead or behind than any other year (*69% van je boeken had je al uit op 16 april.
  Meestal is dat dan 22%.*), a sprint of six weeks, or a long silence. It replaces the separate
  sprint and silence cards, which were seldom strong enough to be shown. Books only; days with
  five or more finished are left out, as are years logged only in part (all in a few months),
  and a year says nothing about its pace before December.

## 3.2.0 · 2026-12-18

- **Your year in books, drawn** (first of [the year visuals](plans/year-visuals-plan.md)). The
  year now ends on a **bookshelf**: every book a spine in the order read, as thick as its pages
  (an audiobook as its hours, about 30 pages an hour), in the main colour of its cover, with its
  title up the spine where there is room. The months stand beneath the shelves, audiobooks have
  a light band near the top, the year's best are marked in amber on the shelf, and comics lie in
  a pile at the end with their count. The shelves are as full as each other, the case centred.
- **A row of dots** on the cards about returning: the long wait shows the writer's or the book's
  years (a reread with its writer's years beneath it: *Thief of Time* among 37 years of
  Pratchett), and *to the day* the series'.
- *1 comic*, not *1 comics*.

## 3.1.0 · 2026-12-18

- **The booklog holds when a read started.** A read's start day is published as `started` on
  its post, and imported back from there: the booklog is the record of what was read, and the
  import no longer has to keep a day the post doesn't hold. The 429 start days already in Folio
  (from the booklog's history and from Goodreads) are published once, like any other change.
- 391 reads got their start day from Goodreads (all but five whose start lay more than half a
  year before the end).

## 3.0.1 · 2026-12-18

- **The booklog import keeps the day a read started.** The post doesn't hold it, and importing
  the booklog again would have dropped it from the review and from the list entry (found right
  after 3.0.0, before any import ran: the 43 start days filled on production stayed).
- **A read's dates as one span**, saying only what differs: *16–17 December 2026*, *16 November –
  2 December 2026*, *26 December 2026 – 2 January 2027*.

## 3.0.0 · 2026-12-18

- **Reading records.** A book is now kept as its reads ([plan](plans/reading-records-plan.md)):
  each time you meant to read it, are reading it, finished it or gave it up, with its edition,
  the day it started and the day it ended, how far along it got, its page on the booklog and
  its review; the book's sentence is apart from them. The server stores books so (migration
  0007, which changes no book: every book on production comes back exactly as it was), and sync
  carries them so (schema 4).
- **A book's page lists its reads**, newest first: *Reading since 3 December*, *1–10 December
  2026 · ★ 8*, *Did not finish*, each with its edition when there are several and its review; a
  review begun while reading says so. The sentence stays at the top as a *Note*.
- **When a read started is kept.** *Mark as read* and *Did not finish* keep the day the book went to
  *Reading* with that read (until now it was forgotten). Past reads get theirs from the booklog's
  git history (`manage.py fill_started`), from July 2026 on, when that history begins.
- **A reread starts at the beginning**: *Start reading* clears how far an earlier read got
  (*Undo* brings it back).
- **Copies of the app from before 3.0 can't sync** until they update, as after 2.0: they say so
  under Settings and update the next time they are opened.

## 2.58.0 · 2026-12-18

- **Reading records, stage 1 (nothing changes yet).** The first step to 3.0
  ([plan](plans/reading-records-plan.md)): `toReads` and `fromReads` in works.js, and
  `to_reads` / `from_reads` in works.py, turn a book's reviews and reading lists into reads
  (planned, reading, finished, abandoned; each with its edition, dates, the day it started,
  progress, its booklog post and an optional review, a draft while unfinished) and the book's
  sentence into its `synopsis`, and back. Tested on fixtures of the cases that went wrong
  before (a to-read post's text, a review begun while reading, a reread, a read without a
  review, a book given up) and on a whole copy of production with `manage.py check_reads`:
  every book comes back the same, and the app and the server agree on every read.

## 2.57.0 · 2026-12-18

- **Needs attention.** Settings → *Needs attention* counts what could be better on the shelf, a
  kind at a time: books without a cover, copies without a page count or a language, unknown
  original languages, books without a category, books that may be the same, books no catalogue
  found, books that failed to publish to the booklog, reviews begun and not finished, and what
  waits on syncing (copies kept aside, changes the server refused). A tap shows those books on
  the shelf, where the tools for them are; *Later* hides a kind for a month, *Don't check* until
  it is checked again (word records `kind: "attention"`, synced). The four kinds that weren't
  filters yet are under *Filter → Other* now too: *No page count*, *Not found by the
  catalogues*, *Not published to …*, *Review begun*.

- **Where details come from.** An edition notes where its publisher, year, pages and language
  came from (`from`: Open Library, Google Books, KB, BnF, Hardcover, the ISBN…), a book where
  its original language and categories did (`workFrom`: Wikidata, the assistant, the shelf…).
  A book's page shows them under *Where details come from*, covers included. What you change by
  hand is marked *set by you*, and no lookup or server job fills it again, even emptied, until
  it is unlocked there: the lookups that came back for a failed catalogue, the original
  language, categories from the shelf, and `fill_pages`, `pages_by_title`, `fill_languages`,
  `fill_from_national`, `fill_original` and `set_categories` (`shelf/sources.py`). From the
  outside review of 2.52.2.

## 2.56.0 · 2026-12-18

- **Saved searches.** With a filter on, *Save search* keeps the place, its filters and the
  search text under a name; they are under the lists, under *Searches*, with how many books
  each finds now, and keep themselves up to date. Open, the name is the first chip: a tap
  renames or forgets it. They are word records (`kind: "search"`, with `address` and `q`),
  synced like the others and never on a public library. The counts are made a moment after the
  shelf is drawn, not on every key typed. From the outside review of 2.52.2.

## 2.55.0 · 2026-12-18

- **A book changed on two devices keeps both changes.** Until now the later change won and the
  other device kept its copy aside, so *Use mine* brought back a review written offline and lost
  the tag the other device had added meanwhile. Now the two are put together against the copy
  both started from, which the server keeps since 2.54.0 (`/api/history` with `at`): reviews
  and editions matched by id and merged field by field, tags and categories as sets, one
  reading status. With nothing changed on both sides, that is all: Folio says both changes are
  kept, and nothing waits aside. Where both changed the same thing, the copy stays aside and
  says what (*both changed: review*); *Use mine* then takes yours there and keeps everything
  else of both. Each device remembers which copy its waiting changes started from
  (`sync.bases`). New module merge.js with tests (tests/merge.test.mjs); the journey test now
  replays a review and a tag put together, and a review both devices changed taken back with
  *Use mine* while the other device's tag stays. From the outside review of 2.52.2.

## 2.54.0 · 2026-12-18

- **Earlier versions of a book.** Signed in, a book's page has *Earlier versions* under *Edit
  details*: what the book was before each change the server stored (the last 20, and all of the
  last 30 days), whether a device or the server made each, what it differs in from now, and the
  text of a review that has changed since; *Bring this back* makes one the book again, with Undo,
  keeping its booklog post and links as they are now. The server keeps them with a trigger in
  the database (`BookVersion`, migration 0006), so every writer is covered, also the server's own
  jobs. (It covers what reached the server: a change the server never stored, as with Spread Me
  in 2.51.1, is kept aside on the device since 2.52.0.) From the outside review of 2.52.2. Tests in shelf/tests.py (HistoryTests); checked in the browser with a review
  written over by a booklog import, brought back and synced.

## 2.53.0 · 2026-12-18

Four fixes from an outside review of 2.52.2, each with a test that fails without it, and in
2.53.1 a fifth.

- **An export leaves out the lists you left out (2.53.1).** A book on *Library* and *Lent out*,
  exported with only *Library* ticked, still carried *Lent out* and its note ("Lent to …") into
  the JSON and the Goodreads CSV. The ticked lists now decide what of the lists goes in, not only
  which books; the website exports already did. Checked in the browser with both files.

- **A device that can't read its storage no longer deletes books on the server.** A book with a
  change waiting (a review written offline) was sent as deleted when the device started without
  being able to read its storage: an empty shelf looked like deletions. Now nothing syncs after a
  start that couldn't read the device (*reload Folio before syncing*), and only a record deleted
  here goes up as deleted (`sync.gone`, kept apart from the booklog's `drops`); one that just
  isn't there stays waiting until it can be read. Deletions waiting from before are marked once,
  at the first start that reads the device. And a copy read back after a write that failed goes
  up with its own, older time, so it can't pass for the newer change that never reached storage.
- **The server's jobs no longer write over each other.** `store_unedited` checked only that no
  device had saved the record since the job read it; two jobs that read the same copy (a cover
  and a publish) could each store theirs, and the booklog link went. It now checks `changed` too,
  and publishing lays its changes over what another job stored meanwhile.
- **A review begun while reading stays off the public library** until the read is finished;
  earlier reviews of the book still show.
- **A review brought back after a closed tab has its rating, date and edition too**, not only its
  text, also when the text is the same as the saved one; and Save lets the draft go only once
  text, date and rating are all stored.

## 2.52.2 · 2026-12-17

- **A book finished from To read keeps its reading date on the booklog.** When a book whose post
  on the booklog was on *To read* with a note went to *Read* with that note dated as its review
  (*Light from Uncommon Stars*, read in 2021, brought over from Goodreads), the post was
  finished with the day it was published instead of the reading date, and the import then
  carried that day back into the app. Publishing now uses the date of the review that belongs to
  the post, and a post whose month changes keeps its old address as an alias, as moving a read's
  date already did. Tests in test_publish.py.

## 2.52.1 · 2026-12-17

- **Mark as read opens the book's sentence instead of finishing it as the review.** The one dry
  sentence a book gets when it is added (from the assistant, or typed for the booklog) is stored
  as an undated review, like a review begun while reading, so since 2.49.6 *Mark as read* took
  it for one and finished it as it was: *Spread Me* went to Read with the assistant's sentence
  as its review and no form to change it. Now only a review begun in the review form while
  reading (marked `begun`) is finished as it is; otherwise the form opens on the sentence, to
  make it your review and rate it, or save it as it is (Cancel leaves the book on Reading). The
  booklog import keeps the mark while the read is undated. Tests in test_boeken.py.

## 2.52.0 · 2026-12-17

- **A change overruled by another device is kept aside, never dropped.** When two devices change
  the same book (or list, or series), the later change wins, as before; but what you changed on
  the device that lost is no longer thrown away without a word. Before the newer copy takes its
  place, the app keeps its own aside and says so (*… was also changed on another device, later.
  What you changed here is kept aside.*). The book's page then says what yours differs in (a
  review, a rating, a reading date, …) with *Use mine*, which makes yours the latest change (also
  when the other device's clock runs ahead), and *Keep the newer one*, both with Undo; every copy
  kept aside is also listed under *Account*, and *Sign out & clear* waits for them. What a sign-in
  only offers to fill the server, unchanged here, is still just replaced. The rule is in sync.js
  (`overruled`), asked before a sent change counts as kept: the server answers a stale change
  with its newer copy, which is how the *Spread Me* review went. An open book page also shows a
  book as a sync left it. Tests in sync.test.mjs, and the journey test replays it on two
  devices. See [using.md](using.md#good-to-know).

## 2.51.1 · 2026-12-17

- **The server's own jobs never write over what you saved.** A review of *Spread Me*, edited
  and rated on the phone right after *Mark as read*, was lost: the booklog published the book
  seconds later, and its import stored the book back with its own time as the book's
  `modified`. The phone's edit, saved before that but sent after it, then counted as the older
  change, and the phone took the server's copy in its place. A job of the server's own (the
  booklog import, covers, the monthly series check, the hand-run fixes) now keeps a record's
  `modified`, as nobody edited it, and stores what it did only if no device saved the record
  since the job read it; otherwise it leaves it for its next run (`Record.store_unedited`).
  Emptying the record of a book dropped from the booklog checks the same. Tests replay the
  afternoon. See [server.md](server.md#accounts-and-sync-optional).

## 2.51.0 · 2026-12-16

- **A book shared from Goodreads is the book on that page.** Sharing *Spread Me* from Goodreads
  gave the assistant its title and a line of the share text, and what came back often lacked
  the cover, the publisher or the page count that Goodreads shows, because the book is newer
  than Open Library's record of it or the assistant's knowledge. The server now reads the
  Goodreads page itself: title, writers, translator and narrator, publisher, year, pages,
  format, language, series, ISBN and cover, with Open Library and the national catalogue
  filling the gaps. The assistant still adds categories, tags and the sentence, and is shown
  the page's blurb and genres, so a book it doesn't know gets them too, from the blurb. See
  [using.md](using.md#sharing-to-the-app).

## 2.50.0 · 2026-12-15

- **Page counts by title.** `manage.py pages_by_title` proposes page counts for editions without
  an ISBN, which the ISBN lookups can't reach: a comic gets the count its series' albums share
  (Jommeke 48), anything else is looked up by title and writer at the KB, Hardcover and Open
  Library. The proposals go to a list to check, and only what is ticked is filled in. See
  [server.md](server.md#filling-in-what-a-shelf-lacks). On the same day `fill_pages` filled 52
  editions by ISBN on the live shelf.

## 2.49.13 · 2026-12-14

- **No second edition, note or cover after adding a book.** *How to Stop Time* went to the
  booklog with a note; the import brought that note back under an id of its own. The device,
  which had not synced meanwhile, then sent the book as it knew it (with the page reached), so
  the note lost its link to the post, and the next run added the booklog's edition and note a
  second time and put the same cover up again as `how-to-stop-time-2.jpg`. A published read
  now keeps its id when it is imported, and a picture one of the book's posts already has is
  named again rather than filed twice. *How to Stop Time* was put right on the server.

## 2.49.12 · 2026-12-06

Two follow-ups from the same outside review.

- **A deletion from another device always reaches this one's storage.** When deleting a book
  sent from the server failed on the device, the next sync found it already gone from the screen
  and skipped it, so the book came back after a reload. A deletion is now always made on the
  device's storage, also when only the storage still has the book (lists and terms likewise).
  The end-to-end journey test now fails that deletion once, retries, reloads, and checks the book
  stays gone.
- **A refused book stays named while it waits.** In a sync of several batches, a book refused in
  the first was rightly kept waiting, but the next batch's answer cleared the refusal, so
  *Sync now* could end with *Shelf synced*. A refusal now holds until that change is kept or
  changed.

## 2.49.11 · 2026-12-06

- **Syncing's rules in a file of their own.** What goes up in which batch, what counts as kept
  by the server, and when the app may say it has the server's changes now live in `sync.js`,
  out of `app.js`, with tests that play a server and a device: a refused book, a device that
  can't save, a shelf of 5,001, an upload broken off halfway. Each of 2.49.8–2.49.9's fixes
  fails a test when it is undone. Nothing changes in what the app does.

## 2.49.10 · 2026-12-06

- **A test of the whole journey.** A reader's journey now runs in Chrome before every deploy,
  against a sync server of its own: an ISBN typed while offline, the app reloaded while still
  offline, back online, and the book on a second device. It checks what the other tests can't:
  the page, the device's storage, the service worker and the server together.
- **Signing in no longer asks to throw away what you typed.** Closing Settings after signing
  in asked *Throw away what you wrote?*: the username and password counted as unsaved text. The
  journey test found it.

## 2.49.9 · 2026-12-06

- **A large shelf goes up in batches.** Signing in sent everything on the device at once, and
  the server takes at most 5,000 books in one sync: above that, nothing reached it, at every try.
  Changes now go up 500 at a time (and at most about 4 MB), each batch kept as it is
  acknowledged, so an upload broken off halfway carries on where it stopped.

## 2.49.8 · 2026-12-06

From an outside review of 2.49.7: *Shelf synced* could be said before it was true.

- **A change the server refuses stays waiting.** The server dropped a book above 300 kB (or one
  it couldn't read) without a word, and the device took it as kept. The server now says what it
  refused and why; the device keeps it waiting, names it under *Account*, and *Sign out & clear*
  waits for it.
- **A sync no longer moves past a change it couldn't save.** When writing a book from the server
  to the device's storage failed, the sync still moved its cursor on and said it was done; after
  a reload that book could be missing for good. Now the sync stops there, says so, and the next
  one brings the book again.
- **Signing out says what happened.** A failed sign-out on the server and a device that couldn't
  be emptied were both passed over with *Signed out and cleared this device*. Each is now said,
  with *Try again*, and a sign-out the server didn't hear is sent again once online.
- **The tests run before every deploy.** Both suites, the app's and the server's, must pass
  before anything is copied to the server.

## 2.49.7 · 2026-12-05

- **Covers no longer ride inside the books.** A cover of your own was kept twice: as files on the
  server and as a small picture inside the book, 26 of the shelf's 37 MB. With an account the copy
  inside goes once the server keeps the cover (`drop_thumbs` did the books from before); syncs,
  backups and the public library get that much lighter. Without an account nothing changes. See
  [server.md](server.md#covers-inside-books).

## 2.49.6 · 2026-12-05

- **Mark as read no longer asks for a review you already wrote.** Michel wrote his review while
  the book was still on *Reading*, then pressed *Mark as read* and got the review form again.
  A review written while reading is now finished as it is: it gets today as its reading date, the
  book goes to *Read*, and a toast offers Undo. With no review yet, the form still opens.

## 2.49.5 · 2026-12-05

- **The database is about 40 MB again, not 1.3 GB.** Each change to the shelf left a whole copy of
  the public library (37 MB) in the server's cache, never removed. It now keeps one copy per
  library; the old ones were deleted and the database compacted. Backups shrink with it. See
  [server.md](server.md).

## 2.49.4 · 2026-12-05

- **A new version no longer throws away what you are typing.** Michel lost a review half written:
  *A new version is ready* came up and its *Reload* reloaded without asking. The offer now waits
  until the form you typed in is closed; a *Reload* pressed once you have typed asks *Throw away
  what you wrote?* first; and anything else that would leave the page (a reload, closing the tab)
  gets the browser's own question.

## 2.49.2 · 2026-12-05

- **A review you write is never lost.** Michel's finished review of The Fisherman was saved as the
  text it had before. The review form now saves into the book as the shelf holds it at that moment
  (by the review's id), reads it back, and stays open with the text and a warning if it isn't
  there. What is typed is kept on the device until then, and comes back when the review is
  opened again.
- **The booklog publisher no longer overwrites newer saves.** A book saved in the app while a run was
  publishing it was written back as the run had read it. Its changes now go on top of the newer
  copy. See [booklog.md](booklog.md).

## 2.49.1 · 2026-12-05

- **A review begun while reading no longer finishes the book.** Writing a review of a book on
  *Reading* leaves out the reading date: the review stays with the read in progress, *Mark as read*
  opens it again to finish it, and the booklog gets it only then. The booklog no longer takes a dated
  review on a book still on *Reading* as finished (The Fisherman showed up under both *gelezen* and
  *lezende*). See [booklog.md](booklog.md).

## 2.49.0 · 2026-12-05

- **Your year in books.** Statistics narrowed to one year open **Your 2025** (*Jouw 2025*): the year as
  a deck of cards, full screen, with what it says that you might not notice, chosen from all your reads
  and set against your other years (a series picked up again on the day it was left, the long wait,
  a binge whose ratings slid, a thread through separate books, no paper, where the hours went…), then
  the best books and the whole year as one picture. Drawn on the device; each card saves or shares as
  a picture. Comics are counted apart. See [using.md](using.md) and [the plan](plans/year-wrapped-plan.md).

## 2.48.5 · 2026-12-05

- **A post keeps its cover when its edition changes.** Publishing a change to a read's edition (2.48.4's
  languages, say) also filed the server's copy of the cover again and pointed the post at that copy,
  though the cover was the booklog's own and unchanged: 86 posts moved to 43 duplicate pictures. A
  cover that is the booklog's own picture is now named where it is.

## 2.48.4 · 2026-12-05

- **Every book has a language.** A book or an edition is no longer saved without one (*Say which
  language it is in*). `manage.py fill_languages` now fills every edition without one, booklog books
  included, from the catalogues, the ISBN or, under the book's own title, its original language; an ISBN
  of another language under an original title is reported as probably another edition's.

## 2.48.3 · 2026-12-05

- **A quote of several paragraphs keeps its paragraphs.** In a review, paragraphs that start with
  `>`, with a `>` line between them, made one quote but were shown run together; they now have
  the same space between them as the review's own paragraphs.

## 2.48.2 · 2026-12-04

- **Nothing you typed goes without asking.** Cancel, the ×, Escape and Back on a sheet you have
  typed in (a review, a book's details) first ask *Throw away what you wrote?*: *Keep writing*
  (or Escape again) goes back to it as it was, *Throw away* closes it. Save never asks.

## 2.48.1 · 2026-12-04

- **A tap beside a form no longer throws it away.** Once you have typed in a sheet (a review,
  a book's details), tapping or clicking beside it leaves it open; Save, Cancel, Escape and Back
  close it as before. A sheet you have only looked at, or only ticked boxes in, still closes.

## 2.48.0 · 2026-11-27

- **Hardcover sync.** `manage.py sync_hardcover` sends the books with a reading status to your
  Hardcover library every night, one way: status, rating, the edition and each dated read.
  Books are matched by ISBN or ASIN, or else by title and writer against the books already in
  your Hardcover library (never its whole catalogue); a book already there (an old Goodreads
  import) is updated, never deleted, and only what the sync added goes again when it leaves the shelf.
  Reviews stay home. Goodreads, StoryGraph and LibraryThing can't be written to by a program
  and keep the CSV export. See [Running Folio](server.md#hardcover-sync).

## 2.47.2 · 2026-11-25

- **The website's authors A to Z.** The letters at the top of Authors, and the sections under
  them, go in the order of the alphabet; a name that starts with a hyphen or a bracket
  (*Mitric -Nicolas*) is under its first letter, not before A, and one that starts with no
  letter at all is under # at the end. Titles likewise: *’Salem’s Lot* is under S.

## 2.47.1 · 2026-11-25

- **Why a cover isn't on the server.** `server/check-covers.sh` (run as root, changes nothing)
  says whether the server can fetch covers at all, how many each account has there, and for
  each cover still elsewhere what its address answers now. See [Running Folio](server.md).

## 2.47.0 · 2026-11-25

- **The HTML export is a website to browse.** A home page (reading now, read lately, your
  lists), all books as pages of covers, a page of covers for every list you exported, a page
  for every book (its reads and reviews, editions, series, people and lists, all linked), and
  pages for every author, series, category and tag. Covers in the zip are made 600 pixels wide;
  one that doesn't load shows the title. See [Using Folio](using.md#as-a-website).

## 2.46.0 · 2026-11-25

- **Your reading as a website.** Settings → *Your shelf, as a file* → *As a website*: a zip of
  plain web pages (what you read, what you are reading, what is to read, each a page), or the
  Markdown content for a Hugo or Eleventy site of your own, a page per read with everything in
  its front matter. The covers go in the zip, or the pages link to them. See [Using
  Folio](using.md#as-a-website).
- **Every cover on the server.** Signed in, the server now keeps a copy of a cover from
  anywhere on the web (a bookshop, a page you shared), not only from the catalogues it knew,
  and never of an address on its own network. An hourly job
  (`server/setup-cover-fetch.sh`, installed once) fetches whatever is still elsewhere, also
  when nobody syncs.

## 2.45.0–2.45.3 · 2026-11-22 to 2026-11-25

- **Export asks which lists, and whether reviews' text, go in.** Export as JSON and for
  Goodreads show your lists, all ticked, with how many books each has; the file holds the
  books on the ticked lists. Ratings and the dates of reads always go in.
- **Words is one row under Settings.** Lists, Categories, Tags and Roles are on a page of their
  own under it, and Back from one of them returns there; the row says what wants seeing to.
  (2.45.2 didn't start: a bracket was missing. 2.45.3 puts it back.)

## 2.44.1 · 2026-11-21

- **Back returns to the list, not to the book.** From a book's page to its author or series,
  and Back: the list you opened the book from, with its filters, order, layout and place on
  the page, rather than the book's page again. A layout chosen on the author's page (covers,
  say) is not carried back to it.

## 2.44.0 · 2026-11-21

- **A series asks about books that look like a volume.** A volume you seem to lack whose title
  is much like one of your books' (*Witch Storm* for *Wit'ch Storm*) asks *Maybe your Witch
  Storm?*: *Yes, make it #2* numbers your book, with *Undo*; *No* is remembered. *All on To read*
  leaves such a volume out until you have answered.

## 2.43.0–2.43.1 · 2026-11-21

- **Back returns to the screen you left, as you left it.** Each view keeps its search, how far
  down it was and the book whose page was open; Back from an author or series reached from a
  book's page opens that book again.
- **A series knows your books by more of their titles.** A volume Hardcover or Wikidata names
  *Wit'ch Fire* is your *Wit'ch Fire (Banned & the Banished)*: what is in brackets is left out
  when titles are compared, and your editions' titles count too.

## 2.42.0 · 2026-11-21

- **Numbers for books in a series that have none.** Where Hardcover or Wikidata places a book of
  yours in a series by its title, the series' window says so (*No number yet; Wikidata has it as
  #1*) with *Make it #1*, and *Number them (n)* does all of them at once, with one *Undo*.

## 2.41.0–2.41.3 · 2026-11-21

- **Filters with many values are one chip.** More than three values of a filter, chosen or left
  out, show as one chip under the search box (*Category: 17 left out*) that names them when
  pointed at and takes them all off at once.
- **Another Wikidata item for a series.** When Wikidata's match for a series is the wrong item (a
  franchise, a character), *Another item on Wikidata* lists what the name finds, each with the
  number of works numbered in it, to choose from.
- **The header stays within reach on phones and tablets.** Header, search and filter slide away
  while you scroll down and come back when you scroll up.

## 2.40.0–2.40.2 · 2026-11-21

- **Look up a series.** One quiet *Look up* on a series page asks Hardcover and Wikidata what the
  series has and opens it number by number: your books in their places, the rest as the sources
  name them, to put on *To read* one by one or all at once. The series' length never shows below
  your own highest number, and can be marked *Finished* or *Done with it*.
- A series page counts a `#0` (a prequel) in *n in the series*.
- **Propose categories** is back: it comes with any selection of books, those without a category
  first, instead of only books that have none (every book has a category now).

## 2.39.0–2.39.1 · 2026-11-20 / 21

- **Series from Hardcover.** A series page can look itself up on Hardcover (by name, or chosen
  among what it proposes, your name staying); the strip's dots get names and open the volume
  with *Want it*. Checked monthly for series not marked finished, with what is new said quietly
  at the head of *Series*. Needs `HARDCOVER_API_TOKEN` on the server.
- 2.39.1: a series' books are asked from their side, most-read first, so box-set flags no longer
  hide volume 1 of a series (*Every Heart a Doorway*) and long series aren't cut short.

## 2.38.0 · 2026-11-20

- **The cover queue.** With the *No cover* filter on, *Go through them* shows the copies without a
  cover one at a time, in the view's order, with the catalogues' covers, *Take a photo* and
  *Paste*; *No cover exists* takes a copy out of the queue for good.

## 2.37.0–2.37.3 · 2026-11-20

- **Page counts where the catalogues have none.** After a scan, if Google Books and Open Library
  give no pages, the app asks Hardcover through the server, then takes the median of the Open
  Library work. `manage.py fill_pages` does the same for a shelf (2.37.1 and 2.37.2 make it say
  what it is doing and fix a crash on a book Open Library has no median for).
- A typed ISBN has an *X* key beside the field, for ten-digit ISBNs ending in X.
- 2.37.3: selecting on a wide screen no longer makes the toolbar jump; the selection bar has a
  row of its own.

## 2.36.0–2.36.1 · 2026-11-20

- **A publication line in words.** An edition can say its publication in a line of its own, for
  what publisher, year and pages can't say (a run spread over publishers and volumes, who drew
  which issues). Published to the booklog as `publication:` and imported back.
- 2.36.1: a new cover in the booklog is named apart whatever the case (`bone-2.jpg` instead of
  `bone.jpg` next to `Bone.jpg`, which are one file on Windows and a Mac).

## 2.35.0–2.35.1 · 2026-11-20

- **National catalogues.** A Dutch or Flemish ISBN (978-90, 978-94) is also looked up in the KB,
  a French one (978-2, 979-10) in the BnF, on the device and on the server; their publisher, year,
  pages and language win. A scan says which catalogues don't know the ISBN or didn't answer,
  with *Try again*. `manage.py fill_from_national` fills what a shelf lacks.
- 2.35.1: a comic run from the booklog (`issues`) counts as its issues times the pages of one, in
  *Length* and in the statistics.

## 2.34.0 · 2026-11-20

- **Selecting across searches.** The selection bar says how many selected books the search or a
  filter hides, and a tap shows only the selected ones under a *Selected* chip.

## 2.33.0–2.33.2 · 2026-11-20

- **Trash.** Deleting a book, a copy or a review puts it in the Trash with all it had, kept until
  emptied (Settings → Trash: *Put back*, *Delete for good*, *Empty*, *Empty what is older than 90
  days*). Deleting no longer touches the booklog, except dropping a book on *To read*, whose page
  goes while it is in the Trash. A read that has a booklog page must have it taken off first.
  Sync schema 3.
- 2.33.1: *Straighten* gives a cover photographed at a slant its own shape instead of one too
  wide.
- 2.33.2: on a wide screen *Add a book* is a quiet row at the top of the sidebar, not a gradient
  button over the covers.

## 2.32.0–2.32.1 · 2026-11-20

- **Keep, can go, gone.** A paper copy says whether it is still here. *Can go* shows a soft amber
  bookmark (a tag in the list and cards views); *gone* fades the cover with a small ghost and
  takes the copy off its places. A gone copy keeps its reads and its page in the booklog.

## 2.31.0–2.31.8 · 2026-11-20

- **A screensaver** of the covers on the shelf (the place, filters and search as they are), as a
  wall seen from above that the camera drifts over, with covers turning over to other books. Full
  screen where possible, keeps the screen awake, ended by a key, a click or a touch. It is hidden;
  nothing in the interface points to it.

## 2.30.0 · 2026-11-20

- **Nightly copies on the server.** The database is copied every night (checked, compressed, 14
  kept; none on a night when nothing worth keeping changed) together with the photographed covers;
  Settings → About says when the last copy was made. A script on a PC fetches them.

## 2.29.0 · 2026-11-20

- **Backup and restore.** Settings → *As a file*: *Back up* saves every book, list and word on
  the device; *Restore* shows what it would add, replace or leave before writing anything, lets
  you choose between the newer, this device's or the file's, keeps what was deleted since deleted
  unless asked, and has one *Undo*.

## 2.28.0–2.28.2 · 2026-11-19

- **Settings → Paper copies.** Paper copies without a cover whose book has another copy with
  one, with those covers to choose from; and paper copies read in the booklog that have no ISBN,
  grouped by where they are, to scan again.

## 2.27.0 · 2026-11-19

- A barcode scan fills in a copy of that format that said nothing yet (the paperback added from
  an order) instead of adding a second one. In a bulk edit, a list of where a copy is goes on
  the edition each row shows.

## 2.26.0 · 2026-11-19

- **Propose categories.** For selected books it looks up what kind of book each is (your shelf,
  the assistant, your shelf less strictly, the catalogues' subjects), says which way it went,
  ticks the sure ones, and gives the ticked books their categories with *Undo*.

## 2.25.0 · 2026-11-19

- A scanned book gets its categories from the shelf where it is clear: those of the other books of
  its writer, when at least three share them and three in four agree.

## 2.23.0–2.24.0 · 2026-11-19

- **The series strip.** A series is drawn book by book on its page and on a person's page: a
  square per book at its number, bluer the better it was rated, a dot for a number you lack.
- 2.24.0: it shows what you lack before your first book and after your last, once you say how many
  books the series has.

## 2.22.0–2.22.3 · 2026-11-19

- **Two more statistics**: *Published per year* (paper above the line, e-books and audiobooks
  below) and *In translation* (ribbons from the language written in to the language of the
  edition). The list of writers with the most books is gone.
- 2.22.1: the selection bar no longer cuts its count beside the Dutch labels.
- 2.22.3: two categories more, *koken* and *informatica*; `manage.py add_tags`.

## 2.21.0–2.21.2 · 2026-11-19

- **Straighten covers.** A photo's frame starts on the book's edges, found by itself
  (`corners.js`); selected books with photographed covers can be straightened at once, each shown
  first, with *Undo*. The straightened cover keeps the photo it was made from and the frame, so
  a frame too tight can be put right (2.21.1). 2.21.2 finds the faint edges of a pale cover.

## 2.20.0–2.20.3 · 2026-11-18 / 19

- *Written in* becomes **Original language**: one dropdown on the edit screen and checkboxes in
  the filter; languages are named in the language of the app everywhere (2.20.1).
- 2.20.2: started at *Photograph the cover*, the scanner stays there for the next book.
- 2.20.3: a book the assistant sees on a cover that is already on your shelf can be ticked after
  all, as another copy of that edition.

## 2.19.0–2.19.4 · 2026-11-18

- The three-pane layout (2.17, 2.18) is gone again. Instead, a book's dialog on a wide screen keeps
  its top at one height, so turning from one book to the next doesn't make it jump.
- 2.19.1: opening a sheet no longer shifts the books behind it sideways.
- 2.19.3–2.19.4: every cover is kept large on the server too; a visitor of a public library taps
  a cover to see it large, in a lightbox.

## 2.16.0–2.18.1 · 2026-11-18

- **A public library.** With an account, allowed in the admin, Settings → *Public library* shares
  a read-only page of the lists you choose at `/u/<name>`, with a name, title and introduction in
  two languages. Visitors see only what the public lists say (never the notes). Search engines are
  asked not to list it.
- 2.17.0 and 2.18.0 tried three panes on desktop, for a public library and then for your own
  shelf; both were reverted in 2.19.0.
- 2.18.1: a title with one very long word wraps instead of pushing Close off a phone's screen.

## 2.15.0 · 2026-11-18

- The open book is in the address (`book=…`): a reload comes back to it, a link opens it, Back
  closes it and turning to the next book replaces the step.

## 2.14.0 · 2026-11-18

- On a wide screen a sheet is a dialog in the middle of the window, not a sheet from the bottom.

## 2.13.0 · 2026-11-18

- **ISBN / ASIN**: one field for an edition's ISBN or Amazon number (Audible, Kindle), kept apart
  as `isbn` and `asin`.

## 2.12.0 · 2026-11-18

- **By author** puts a writer's series together and in their own order, series by their first book
  and books on their own by date, after any series still running when they came out.

## 2.11.0 · 2026-11-17

- **Not the same book.** A possible duplicate can be told apart, on the book's page or in
  *Combine*, and stays apart.

## 2.10.0–2.10.1 · 2026-11-17

- **Lists in two languages**: a list's name, its set's and its note's, each in English and Dutch.
- 2.10.1: a tag merge or removal shows at once; a tag that repeats a category or series comes off
  only the books that have it.

## 2.9.0–2.9.2 · 2026-11-17

- **Settings as a list of pages**; categories and tags in two languages; tags to tidy: merge,
  take off, name.
- 2.9.1: a barcode is a paper copy, so an audiobook or e-book with the same ISBN becomes another
  edition; two volumes of a set are never one book. 2.9.2: two different Open Library works are
  two books, even with one title.

## 2.8.0–2.8.1 · 2026-11-17

- **Original language and original title**: a book says which language it was first written in
  and what it was called then, looked up when it is added (Open Library, Wikidata, the assistant).
  Kept in Folio, not published. `manage.py fill_original` fills a shelf.
- 2.8.1: on a phone the shelf starts higher, with the name, count, filter, order and views each on
  one line and adding a book as a plus in the corner.

## 2.7.0–2.7.2 · 2026-11-17

- **Filters can leave books out**: a second tap on a choice is *not* (struck through), a third lets
  it go. 2.7.1: the filter sheet holds still while it is open.

## 2.6.0 · 2026-11-17

- *Year read* is one span, from–to, chosen with a slider over a column per year.

## 2.5.0 · 2026-11-17

- Reads per year in clearly different format colours, and as a stream beside the columns.

## 2.4.0 · 2026-11-17

- **Roles in two languages**: Settings → *Words* → *Roles* tidies how roles are written, sorts out
  words that are no role, and shows each role in the app's language.

## 2.3.0–2.3.1 · 2026-11-17

- **Statistics**, a fourth view, counting what a place shows with its filters and search.

## 2.2.0–2.2.6 · 2026-11-16 / 17

- A content security policy, a privacy note and an as-is line; text recognition reads only the ISBN
  printed beside a shop barcode (2.2.0).
- A page loaded as an old copy next to a newer script reloads once, so a new service worker taking
  over no longer leaves the app blank (2.2.1).
- The assistant gives a book it only read the title of no made-up sentence or tags (2.2.2), and a
  proposal can be put right with *Edit before adding* (2.2.3).
- *Find a better cover* is offered for a cover photographed in the scanner (2.2.4); combining a
  translation keeps each copy's title (2.2.5); *Also add to the booklog* starts unticked (2.2.6).

## 2.1.0–2.1.2 · 2026-11-16

- A translation is a reread with a title of its own; books combined or split in the app are
  regrouped in the booklog.
- A scanned or typed ISBN brings the edition's language along, from the catalogue or else from the
  ISBN's registration group.

## 2.0.0 · 2026-11-16

- **Books and their editions.** A book holds the editions of it you have or read (hardcover,
  paperback, audiobook with its voice, translation), each with its own facts, cover, people and
  the lists of where that copy is. A read is of one edition. Reading status belongs to the book,
  every other list to an edition. A second edition found by scanning is added to the book it
  belongs to (*Keep separate* if not). The app and the server upgrade old records the same way,
  tested against shared fixtures; the shelf was converted once with `manage.py to_works`. This
  replaces 1.26's "another version is a book of its own". See
  [work-edition-plan.md](plans/work-edition-plan.md) and [cutover-2.0.md](plans/cutover-2.0.md).

## 1.29.0 · 2026-11-16

- **Export for Goodreads, StoryGraph and the like**: a CSV in Goodreads' layout that StoryGraph,
  BookWyrm, Hardcover, LibraryThing and Goodreads import. A free way to put your reading online.
- On a wide screen the search, filter and view controls stay at the top while the books scroll;
  Escape is Cancel everywhere; series sort without their article (*The Expanse* under E).

## 1.28.0–1.28.1 · 2026-11-16

- **Bulk edit.** *Select* books (Shift-click for a range), then one sheet changes reading status,
  lists, authors, series, publisher, format, language, categories and tags for all of them, with
  *Undo*. Language, categories and tags are published to the booklog.
- A short README, `server/.env.example`, the MIT license.

## 1.27.0 · 2026-11-15

- A cover opens large, with every way to replace it in one place; deleting a book reaches the
  booklog.

## 1.26.0–1.26.2 · 2026-11-15

- **An Audible link adds that audiobook**, from Audible's catalogue, without the assistant.
- Another version of a book you have is a book of its own (replaced by editions in 2.0); books
  found by the assistant get categories.

## 1.25.0–1.25.3 · 2026-11-15

- A book has a *Format* instead of "Read as": you may have it and not have read it. A review's
  edition says its format too. Install is offered only on a phone or tablet.

## 1.24.0 · 2026-11-15

- A new book starts on the lists the last book added went on. The assistant has no hourly limit;
  the spending cap on its key is enough. Another copy of a book you have is a book of its own
  (replaced by editions in 2.0).

## 1.23.0–1.23.1 · 2026-11-15

- **Places, filters, order**: a new way round the shelf. The booklog's *audiobook* and *kindle*
  categories are gone: format says it.

## 1.22.0 · 2026-11-15

- Each book is paper, e-book or audiobook; covers stand on one base line.

## 1.21.0–1.21.3 · 2026-11-15

- **People with roles**: writers, voices, artists, translators, each per read. A book edited in
  the app loses the booklog's last refusal; a book taken off its reading list is no longer on its
  way to the booklog.

## 1.20.0 · 2026-11-15

- The assistant reads a photographed cover; authors are matched to the booklog's; a cover tint;
  cover search.

## 1.19.0 · 2026-11-15

- Add a book in whichever way (scan, photograph, describe, type, by hand); a calmer, squarer look.

## 1.18.0 · 2026-11-14

- A new look and icon, from one picture: indigo ground, amber for the main button, a deeper dark
  mode.

## 1.12.0–1.17.0 · 2026-11-14

- Every read has its own edition and cover (1.12). Folio is in the phone's share menu: a cover, a
  booklog page, a book to add (1.13). The reading lists are part of the app and each offers the
  book's next step (1.14). A book opens by the slug of its page in the booklog (1.15). Turn from
  one book to the next; empty lists leave the menu (1.16). Progress as a percentage too (1.17).

## 1.9.0–1.11.0 · 2026-11-14

- **Publishing to the booklog**: what changes in the app is written back to boeken.tsuk.org as
  commits (1.9), and a book can be added to it from the app (1.10). **The assistant**
  (boeggn's intake, behind an OpenAI key) proposes books from a description; Back works the same
  everywhere (1.11).

## 1.3.0–1.8.0 · 2026-11-14

- **Lists** of books: library, to read, reading, read, lent out, and your own (1.3). Renamed
  **Folio**, in English or Dutch (1.4). **Import of the boeken.tsuk.org booklog** (1.5). Reviews, three
  views, covers in their own shape and kept on the server (1.6). Series (1.7). A cover replaced by
  pasting, dropping or choosing a picture (1.8).

## 1.2.0 · 2026-11-14

- **Optional accounts** that sync the shelf to a Django server; deploys to the VPS from GitHub
  Actions on every push.

## 1.0–1.1.0 · 2026-11-14

- **Bookscan**: a PWA that catalogues books by the ISBN barcode on the back cover, looked up in
  Open Library and Google Books. Older paperbacks with only a shop barcode work too: the printed
  ISBN beside it is read with text recognition (tuned for OCR-A and OCR-B), looking above and
  below the barcode.
- 1.1.0: installed copies pick up a new deploy by themselves.
