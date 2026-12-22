# Using Folio

What the app does and how, screen by screen. For running it yourself see
[server.md](server.md); for the booklog at boeken.tsuk.org see [booklog.md](booklog.md).

## Adding books

1. **Scan** the ISBN barcode on the back cover. The book is looked up in Open Library and
   Google Books and added to your shelf with title, author, publication date, publisher, language and
   page count. Keep scanning — each hit is added straight away, with *Undo* and *Edit* on the card.
   A Dutch or Flemish ISBN (978-90, 978-94) is also looked up in the Dutch national library, the
   KB, and a French one (978-2, 979-10) in the BnF; what they say of the publisher, year, page
   count and language wins. Title and writers stay as Open Library and Google Books write them
   (the national catalogues write names in full), unless those don't know the book. Their year
   is that of the printing they have for the ISBN, sometimes a later one than yours. Flemish
   publishers are thinner at the KB (on 2026-11-20 it knew 53 of 77 of yours).
   No catalogue says what kind of book it is, but your shelf often does: when you have at least
   three other books by its writer and three in four of them have the same categories, the
   scan gets those too. The card says them; *Edit* puts them right.
   When a catalogue doesn't answer, the card says which; a book found without it is asked again
   later, for what it still lacks. When neither says how many pages the edition has, the app
   asks Hardcover (signed in, where the server has its token), then takes the median of the
   Open Library work's editions (which is the work's figure, not the edition's own).
2. **No match?** The card says which catalogues don't know the ISBN, and which didn't answer
   (then *Try again*). Photograph the front cover. Where the server has an assistant (see [The assistant](#the-assistant)) it
   looks at the photograph and names the book, for you to confirm.
3. **Still nothing?** Without an assistant (no account, or offline), or when it cannot tell,
   the photograph becomes the cover of a book you fill in by hand. *By hand* on the card has the format
   and the language filled in, as the ISBN says them.

Older paperbacks (mostly American) carry a shop barcode (UPC) instead of an ISBN one, with the
ISBN only printed above or below it. The scanner notices this and reads the printed number
instead, on the phone (the only text recognition the app does; about 7 MB, fetched the first
time it is needed).

You can also type an ISBN or enter a book entirely by hand. *Add a book → Type the ISBN* never
starts the camera: the scanner opens without it, for the card of what is found (and *Type ISBN*
for the next); leaving it without looking anything up (Back, ×) closes that scanner too. Books scanned without a connection are saved by ISBN and completed automatically
once you are back online.

Adding never asks whether it is a book you already have:

- **The same ISBN is the same edition.** The card says it is already on your shelf (and puts
  it on the lists you are scanning to), with *Another copy* for a second copy of that edition
  in the same book. Under it is what you have of the book, a line per copy: its format, the lists of
  where it is (and lent to whom), *Can go* or *Gone*. A paper copy that is on no such list isn't known
  to be there: *Only on To read: no copy yet*, or *no copy noted*. *Describe a book* says the same.
- **Another edition of a book you have** (the same Open Library work, or the same title by the
  same first author, unless both say where they stand in a series and that differs) becomes an
  edition of that book: *Added to “Equal Rites” as another edition*, with *Undo*, *Edit* and
  **Keep separate**, which makes it a book of its own after all. A title with a subtitle is
  the same as the title without (*Ash* and *Ash: A Secret History*). Put on *To read* or
  *Reading* while adding, the book goes there and that edition is the one to be read.
- **Anything else** is a new book.

While adding, a translation is never recognised by its title (*Needs attention* finds it afterwards, by its
original title, as *Possibly the same book*): add it with *Add another edition*, at the
bottom of its book's details or in its *Editions* (every way of adding then puts what is found into that book, without matching), or
join two books afterwards (*Combine with another book…*, see [Books and their
editions](#books-and-their-editions)).

## Lists

Every book can be on any number of lists. The app starts with *Library*, *To read*, *Reading*,
*Read*, *Did not finish* and *Lent out*; *Edit lists* adds, renames, reorders and deletes them.

- **The reading lists are part of the app.** *To read*, *Reading*, *Read* and *Did not finish*
  are always there, always one either-or set, and cannot be renamed or removed (they can be
  moved). That is what lets a book offer what comes next, on its page:
  - on none of them (just added, or on the shelf for years): **Start reading**, or **To read**.
    A reference work offers neither;
  - on *To read*: **Start reading**, or **Drop** it. Dropping puts the book in the
    [Trash](#trash) and is asked first; for a book in the booklog its page there is deleted
    too, the one deletion that touches the booklog (put back, it is published again). A book you have read before
    and mean to read again offers **Not after all** instead, which puts it back on *Read*;
  - on *Reading*: how far along you are, **Mark as read** (which asks for the reading date, a
    rating and a review, all optional; a review you already wrote while reading is simply finished,
    dated today, with Undo; the book's sentence opens in the form, to make it your review or leave
    it) or **Did not finish**. Progress is the page reached (for
    an audiobook: the time left, as *3h 12m* or *3:12*) or a percentage. The two fields follow each other through the
    book's length, and the one you typed in is the one that read goes by from then on: it comes
    first, and its figure is kept exactly as typed. The booklog always gets pages or time left;
    a percentage for a book without a page count stays in Folio.

- **Either-or sets.** Lists in the same set exclude each other: putting a book on *Read* takes
  it off *To read* and *Reading*. A list on its own (*Library*, *Lent out*) can hold any book,
  whatever else it is on. Which set a list belongs to, if any, is chosen when editing the list.
- **Reading status is the book's; every other list is an edition's.** *To read*, *Reading*,
  *Read*, *Did not finish* (and any list of yours in that set) say where you are with the book.
  *Library*, *Lent out* and your own lists say where a copy is, so with more than one edition
  each edition has its own (the paperback in the library, the e-book nowhere). A book shows on
  a list when it, or one of its editions, is on it.
- **A book you have read stays under *Read*** while you plan or do another read of it: it is on
  *To read* (or *Reading*) and still under *Read*, shown there as the edition you read.
- **Notes.** A list can ask for a note per book. *Lent out* asks who it was lent to; the note
  shows on the book and is searchable.
- **Putting books on lists.** On a book's page, tap the list its copy is on to put it somewhere else (*Where
  it is*; with several copies on that list, each has its own). A copy on no list yet gets one under *Edit
  details*, where its reading status is too. Or scan: the pill at the top of
  the scanner says which lists scanned books go on. A new book, however it is added (scanned,
  photographed, described, typed in), starts on the lists the last book added went on, since a
  pile of books mostly goes to the same place. Scanning a book you already have puts it on
  those lists too, so scanning onto *Lent out* or *Read* is the quick way to move a pile of
  books.
- **Moving books is scanning them onto where they go.** Lists in one set exclude each other, so
  scanning a book onto *Bibliotheek* takes that copy off *Bureau* or *Te klasseren*. Put *Lent
  out* in the same set as the places and lending is a move too: a book scanned back onto its
  shelf comes off *Lent out*. (There is no scanning *off* a list, on purpose.) A pile that can go, or is
  gone, is [scanned as that](#keep-can-go-gone).
- Each list has its own address (`#/list/read`), so it can be bookmarked or opened directly.
  Every list or series you open is a step in the browser's history: Back returns to the one
  before, as you left it: each view keeps its search, its filters, its order, its layout
  (list, covers, cards) and how far down it was. Back from an author or series reached from a
  book's page returns to the view the book was opened from, not to the book's page.
  *All series* and the other links open a view afresh. What you open from a book's page (its details, a
  review, where a copy is) is a step too: Back returns to the page, and Back again closes it.

## Keep, can go, gone

A paper copy is one of three things (e-books and audiobooks are none of them):

- **Keep**, as every copy is until you say otherwise. Nothing is shown.
- **Can go**: you mean to give it away or sell it. In the covers view a small amber bookmark
  hangs over the top left of its cover, and when the book is open over its page's; in the list
  and cards views it is a tag, *Can go*, beside the lists it is on.
- **Gone**: given away, sold or lost. Its cover is faded, with a small ghost on it. Marking a
  copy gone takes it off where it stood (the lists of any set but reading status: Bibliotheek,
  Bureau…); *Lent out* and lists on their own stay.

A copy that is gone stays on your shelf, with its reads and its page on the booklog: a book you
read is a book you once had. Deleting a book is for a mistake, or for a book on *To read* you no
longer want.

It is set under *This copy*: on a book's *Edit details* when it has one copy, on a copy's own
sheet (under *Editions*) when it has more, and for many at once in [bulk
edit](#changing-many-books-at-once). Or scan a pile: in the scanner, tap the pill at the top and choose
*Can go* or *Gone* under *This copy*. Every copy you scan is marked so until you close the scanner. One that
can go stays where it is, unless you choose a place there too (the kitchen table); one that is gone comes off
its place. *Keep* takes the mark off again. A copy marked gone that you scan onto a list of where it is, or put
in a place with *Select*, is here again, and the scanner says so. The filter *This copy* finds them; *Format: paper* with a
place set to *None* finds the paper copies that stand nowhere, to sort out. In the JSON export a
copy says `"have": "go"` or `"gone"`.

## Finding your way: places, filters, order

What you see is decided in three steps.

1. **Where you are.** The reading lists (*Reading*, *To read*, *Read*), *All books*, the
   *Series*, and the lists you keep by hand (*Lent out*, a wishlist). On a wide screen they are
   a menu beside the books; on a phone a bar under the thumb with the four you go to most, and
   the rest behind *More*.
2. **Narrowed by filters.** *Filter* opens what the books of that place can be told apart by,
   each with how many it would leave: reading status, read as (paper, e-book, audiobook),
   category, language, year read, rating, the lists you keep, and a few odd ones (no cover,
   on the booklog). A set of lists of your own is a filter too: lists that share a set
   (the places your books stand in, say: *Bureau*, *Bibliotheek*) are not in the menu but
   narrow whatever you are looking at. A tap on a choice shows only the books that have it; a
   second tap leaves those books out instead (the choice is struck through, with ⊘), and a
   third lets it go. Within one filter any wanted value will do and no left-out one may hold
   (on *Library* and not on *Mag weg* or *Van Sandra*); between filters all must hold. For
   where a copy is, its format and language, it is a copy that must pass: a book with one copy
   on *Mag weg* and another not is shown as the other. *Year read* is a span instead, from one
   year to another: a slider with a handle at each end, over a small column per year of how
   many books were read in it. On *Read*, it and the rating come first. Reading status, lists, category, language and original
   language each also have a choice for books that have none of it (*No category*, *No
   language*, *Not known*…), shown while some book has none. What is chosen shows under the
   search box ("Lists: not Mag weg"), to be taken off again; more than three values of one
   filter are one chip (*Category: 17 left out*, *Category: 5 selected*), which names them when
   you point at it and takes them all off at once. It is all in the address
   (`#/list/read?format=audiobook&on=-magweg&year=2015-2024`; a single year is `year=2024`;
   none is `category=none`).
3. **In an order.** The button beside *Filter* names it and changes it: date added, date read,
   last changed, author (by surname), title (without its article), rating, year published,
   length, series. Choosing the same one again turns it round. Each place keeps its own, and
   starts with the one that suits it: *Reading* by what you last touched, *Read* by when you
   read it, *Lent out* by who has had a book longest, an author's books by series. Books that
   share what they are ordered by share a heading (a month, a letter, a rating), and books
   without it come last.

Books scanned before lists existed count as being in the *Library* (their edition is).

**Searching.** The search box looks through the place that is open, with its filters on: titles
(the original one too), everyone on the book, series, publisher, year, ISBN, notes on lists,
reviews, and tags and categories by their names in both languages. The words can come in any order
and each has to occur somewhere (*pratchett guards*); between quotes they are one phrase
(*"the last hero"*), found within one title, name or review, which helps when the words are common. Capitals and accents don't matter. The
order stays the one you chose. A book found by something its row doesn't show says so first on its
line: *in a review*, *tag: dragons*, *category: fantasy*, *original title: …*. How many were found
stands under the search box, beside the chips. When nothing is found, a link says how many the
whole shelf has (*3 in All books*, or *3 without the filters*) and takes the search there. On a
keyboard, `/` puts the cursor in the search.

**A tag is a place.** Tap one on a book's page for all the books that have it, with their own
filters, order, covers and statistics (`#/tag/<tag>`). The address of a tag merged into another
leads to the other.

**Saved searches.** With a filter on, *Save search* (beside the chips under the search box)
keeps the place, its filters and what is typed in the search under a name of your choosing
(*Paper, English*, as the chips say, until you change it). They are under your lists, under
*Searches*, each with how many books it finds now: a saved search is not a list of books but a
question asked again, so a book read, moved or added since is in it or out of it by itself.
Open, it shows its name first among the chips; a tap there renames it or forgets it (with
*Undo*). The order is the place's own. Saved searches are kept like the words of Settings →
Words: on the device, and with an account on your other devices too; a public library doesn't
show them.

**A row is always a book**, shown as the edition that fits where you are: in *Library* the
edition that is in the library, under a filter on format the edition in that format, on *Read*
the edition you read last, elsewhere the edition the book is about (see *main edition* below).
Filters on where a copy is, its format, its language and its cover test the editions: a book
passes when one edition is there and passes all of them. Filters on reading status, category,
year read and rating test the book; a book is within a span of years read when it was read in
any year of it, so a book read in 2015 and again in 2020 is among the books of both. Counts
are always books. *Filter → Other → Possibly the
same book* shows books that share an Open Library work or a title and first author with
another: the way to find books that should be one (*Combine with another book…*). A book's
page lists the books it may be the same as, each with *Combine* and **Not the same book**
(with *Undo*): the two then stay apart and are no longer proposed to each other.

On a phone, and on a tablet up to the width where the lists become a sidebar, the header,
search and filter stay at the top of the window: they slide away while you scroll down through
the books and come back as soon as you scroll up, or reach the top, or type in the search.

## Changing many books at once

*Select* (the square beside the order) starts selecting books: a tap then selects a book
instead of opening it, and Shift-click takes in every book in between. A Ctrl-click (⌘ on a
Mac) on a book, or a long press on a phone, starts selecting with that book. While you select,
*Add a book* makes way for a bar: how many are selected, *All* (every book the view shows) or
*None*, and *Edit*. What is selected stays selected while you search and filter, so books can
be picked from all over the shelf. Of a book with several copies, the one its row showed is selected, and stays
the one selected: a row that shows another copy later isn't marked, and a tap on it selects that one instead. When the search or a filter hides some of what is selected,
the bar says so (*2 not shown*, an eye and the number on a phone), and a tap on it shows only
the selected books under a *Selected* chip; taking the chip off, or searching or filtering again,
returns to the view as it was. Back, Escape or the × end it, and so does going elsewhere.

*Edit* opens one sheet for all of them:

- **Reading status**, and every set of lists of your own (*Bureau*, *Bibliotheek*): choose one
  and they all go on it (and off the others of that set); a set of your own also has *None*.
  Reading status, series, authors, categories and tags change the book; lists of where a copy
  is, publisher, format and language change the copy you selected. Another copy of the
  book stays where it is, and the counts beside such a set are of the copies selected. Only a place and *This
  copy* go to the paper copy when you selected the e-book or audiobook: a shelf holds paper.
- **Lists** you keep by hand, **authors**, **categories** and **tags** can be *added* to what
  each book has, *removed* from it, or *replace* it. For the lists that is the copy you selected; the
  book's other copies stay on theirs, the paper copy of an e-book too. (*Add* leaves a book alone that has another copy on the list, but
  for a list that asks for a note, such as *Lent out*.) *Replace* leaves translators, voices and
  others with a role where they are. Authors and tags are typed, a comma between them; those
  the selected books already have are offered beneath, to tap.
- **Series** and **publisher**: what they share is filled in; where they differ the field says
  how ("Earthsea, on 2 of them"). ⊘ empties it for all of them. A series can number the books
  1, 2, 3… in the order they are shown.
- **Format** and **language**: choose one for all of them.

A book whose copy you selected isn't there any more (deleted in another tab, say) is left alone, and Folio says so.

Each part starts out changing nothing and shows, with a count on each choice, how many of the
books have it now. A part that would change something says so (its name lit, with *Reset*),
and only those parts are applied. *Undo* in the message afterwards puts every book back. The message
goes, the Undo stays until you close Folio: tap *Select* again and, with nothing selected yet, the bar
offers *Undo the last change* (on a phone an arrow and the number of books). What was changed in those
books since stays (a copy moved again stays where it is now), and the message says of how many. It is there for *Categories* (below) too.

With books selected, the bar also has *Categories* (the sparkles). It looks up what kind of
book each of them is and shows what it would get, the
surest way first:

1. your shelf: the categories of its series, or the ones the other books of its writer agree
   on (as a scan gets them);
2. the assistant, with an account and where the server has one (see
   [The assistant](#the-assistant)), twenty books at a time;
3. your shelf again, less strictly (two other books by the writer, most of them alike);
4. what Open Library and Google Books say the book is about.

Each book says which of these it goes by. A book is ticked where that is clear (your shelf,
or the assistant where it knows the book) and unticked where it is a guess to check; a tap
ticks or unticks it. *Categorise* gives the ticked books their categories and leaves the
others as they are; *Undo* takes them back. Nothing is published by it: a book only goes to
the booklog when you say so.

A book that has categories already is shown with them (*Now: …*) and is never ticked by itself:
it keeps them unless you tick it, and then the proposal replaces them; where the proposal is what
it has, it says *As it is now*. *Undo* gives them back what they had.

## Views, covers and reviews

- **Four views** of every list, chosen with the buttons beside the search box: the *list*
  (as it always was), *covers* (a shelf of covers with their ratings, grouped by year),
  *cards* (larger cover, details, lists and the start of the latest review, grouped by month)
  and *statistics*. The device remembers list, covers or cards for the next time; statistics stay on
  while you go from place to place, and a fresh start is without them. On a wide screen covers, cards
  and statistics take the room there is; the list and the journal keep a width you can read across.
  In the list and on the cards a line that doesn't fit is cut in the publisher; the rating always shows.
- **Statistics** count what the place shows with its filters and search on, so an author's
  books, *Read* in Dutch or one year each get their own: how many books and reads, pages read,
  hours listened, writers and the average rating; reads per year by format, in books or in
  pages (an audiobook counts forty pages an hour, as the booklog reckons), as columns or as a
  stream (each format a band flowing through the years); a dot per read of
  the year the edition came out against when it was read (a dot opens the book); the books by
  the year their edition came out, paper above the line and e-books and audiobooks below it;
  the books in translation, as ribbons from the language each was written in to the language
  of its edition; categories,
  languages and ratings. Tapping a year read, a category, a
  language (also at either side of the translations) or a rating narrows the place by it, as the filter would (tapping it again lets it
  go; a span of years is chosen with the filter's slider). A read counts in the year it is dated, of the edition it was of: with a filter
  on copies (format, language) only reads of an edition that passes it count, and with a span
  of years only the reads within it. Reads given up are counted apart and are in no chart.
- **The journal and the calendar** are in Statistics, chosen at the top (*Charts*, *Journal*,
  *Calendar*) when the books shown include one read or given up; they tell your reads in time, of
  what the place shows with its filters and search, as the charts do. *Journal* lists what happened, newest first and
  by month: a book started, finished (with its rating) or given up, each opening its book;
  *Everything* or only one of the three. *Calendar* draws a year of reads as bars from the day
  each started to the day it ended, so reads that overlapped stand one above the other, with
  how many ran at once at most and the longest. A read that only says when it ended is a dot
  on that day in a row of its own, never a span made up for it; one still going (on *Reading*)
  fades out at today and is left out of the counts. A dot is hollow when five or more books
  were marked as read that day (counted on your whole shelf, whatever the filters show; a comic
  or a book under 150 pages doesn't count, and is never hollow: it was likely read in a day): it was
  *possibly logged afterwards* (*mogelijk achteraf geregistreerd*), and may have been read on
  another day. The day stays as you recorded it; pointing at the dot, or the month's list,
  says how many were marked as read that day. A read that says only a year or a month is
  in the journal under it, but not in the calendar. Tapping a month's name in the calendar lists
  the books read in it under the year, with their covers, days and how long they took, and holds
  back the bars of the other months; pointing at a book in the list lights its bar. On a phone,
  where the year scrolls, the calendar opens on the latest month with a read, chosen. Both count by
  the read, as the charts do: with *Year read* on 2020, a book read in 2020 and again in 2026 shows
  only what happened in 2020, and the calendar only the years of the span (on a single year,
  just that year, without a title or arrows).
- **On this date** (*Op deze dag*) is at the top of the journal: what you finished, gave up,
  started or were in the middle of on this day in other years, newest year first, each book
  with its cover, rating and the first sentence of what you wrote; tapping one opens it. The
  arrows move to another day and *Today* comes back (the day isn't remembered: it opens on
  today). It follows the place, filters and search, and the journal's choice of *Everything*
  or one kind; with nothing on today, it isn't there. It only names a day a read said: a read
  you were in the middle of shows only when both its days are known, a read that says only a
  year or a month is on no day, and neither is a day on which five or more books were marked
  as read (the day the log was caught up, not the days they were read). A book begun and
  finished on the same day is one entry, *Started and finished* (*Begonnen en uitgelezen*).
- **Around this date** (*Rond deze datum*), under each read on a book's page (a book read twice
  has it under each read) and under each book in On this date, opens the journal of all your
  books at that read, lit for a moment: what you read just before and after it, and alongside.
  From there, open another book and its own reads, and so on; *Back* comes to where you were,
  the book's page open again if you came from it. *In the calendar*, beside the read, shows its
  month in the calendar. The journal opens on *Everything*, unless the kind you chose shows that
  day of the read; choose another kind there and it stays chosen. Filters and search are left
  behind, so that everything around it shows. A read with no
  day or year has none, and neither has a book in someone else's library.
- **Over the years** (*Door de jaren*) is the fourth choice in Statistics, offered when the reads
  shown span ten years or more and hold a hundred books (comics apart). It says what your whole
  log says that no year does, each discovery a sentence and a small picture, how you rate first:
  books read again and whether they kept their rating, a category rated higher or lower lately
  (*Higher ratings*, *Hogere scores*, with how many books each side rests on),
  the writer you have read over the longest stretch, writers and series you came back to after
  ten and five years, series read in one go (*In één ruk*: four books or more of one series, at
  most two days apart, said when there are eight such runs, with the years most of them fall in
  and, when they are few, the years of the others;
  a square for each run in the year it began), how many of your books are by writers new to you then and now, categories
  (or two together) that belonged to a few years, a category's share then and now, paper, screen
  and ear over the eras, and years whose languages differed. Names open their writer, series or
  book. Under each, **The 15 books behind it** (*De 15 boeken erachter*), or a click on its large
  figure, opens the books it speaks of, each with every read: the day and the rating (one after
  the other for a book read again; the format or language where that is the point). They come in
  groups that say what they show: the same rating and another, before and since with how many
  books and their average, each writer or series with its gap, the books by a writer new to you
  in the first years and the last, each era's formats. Large groups stay folded until opened.
  The discovery then takes the whole width; a book opens on a click, and what you opened stays
  open when you come back. It follows the place and its filters, as the journal and the calendar do. It is about
  dated reads only, and a gap between two reads counts only from the year your log is kept: a
  writer missing from a thin early log was most likely read, just not logged.
- **Your year in books.** Statistics narrowed to one year (the *Year read* filter on a single year)
  begin with **Your 2025** (*Jouw 2025*; to visitors of a public library *2025 in books*): that year as a deck of cards, full screen, of your whole
  shelf whatever the place. The charts of *All books* and *Read*, with no filter or search on, lead to your
  latest year: this one once you have finished five books in it, until then the one before. It opens on the year (books, comics apart, pages, hours, the writer
  read most), then tells what the year says that you might not notice, chosen from all your reads
  and set against your other years: a series picked up again on the day it was left, years
  later; the longest wait between two reads; a binge of one series, and whether the ratings slid
  as you went; your pace against your other years, drawn as the year's curve with every other
  year faint behind it (ahead or behind them all on some day, a sprint of six weeks, or a long
  silence; only once the year has reached December, and never from days when many books were
  logged at once); your ratings across the year, every rated book a dot against your own
  average (a run of books at 8 or more, or 6 or less, as long as any year's; a jump of 8 points
  or more from one book to the next; or a second half a point better or worse than the first),
  with the covers of the books it names; your old friends, the year's writers you were already
  reading ten years before, each with their years as a row of dots; a subject running through
  separate books, and where your lowest ratings meet; no paper; where the listening hours went;
  your kindest or hardest year of all. Only what is surprising that year gets a card, so a quiet
  year has fewer, and a full one up to ten. A return or a long wait shows the
  writer's, series' or book's years as a row of dots, so the gap is seen (a reread shows its
  writer's years beneath it). It ends on the best books and the whole year as a bookshelf: every
  book a spine in the order read, as thick as its pages (an audiobook as its hours, about 30
  pages an hour), in its cover's colour, the months beneath the shelves, an audiobook with a
  light band near the top, the best of the year marked in amber on the shelf, and the comics in a
  pile at the end. Tap the right side or swipe left for the next card, the left side for
  the one before (arrow keys and Space too); Back, Escape or the × close it. Each card can be
  saved as a picture or shared; nothing is sent anywhere. Comics are counted apart and only count
  in the cards about time and series.

  ![Four cards from a 2024 deck: the year's pace as a curve, a good run among the ratings, old friends as rows of dots, and the year as a bookshelf](screenshots/year-deck.webp)

- **Covers keep their own proportions**: a square audiobook cover is square, everywhere.
- **Tapping a book opens its page**: cover, details, the lists it is on and its reads: each
  time you read it or are reading it, newest first, with when it started and ended (*Reading
  since 3 December*, *1–10 December 2026*), whether you gave it up, its edition when there are
  several, its rating and review. The book's sentence, or a note of yours without a date, is at
  the top as a *Note*. *Add review* writes about the read going on when you are reading the book
  (again), else about the latest read that has only its date; a read that ended without a review
  has its own pencil to add one. *Mark as read* and *Did not finish* keep the day the book went to
  *Reading* (the calendar day where you were), and a review begun while reading becomes that
  read's review (*Mark as read* finishes it as it is, even where the book has a sentence); a book
  given up without a review is still a read of its own, given up that day, of the edition you were
  reading, and so is one marked as read with nothing written and no day (it keeps the day it
  began). That day is the one the book went to *Reading*; where it is wrong, **Started on** in the review
  form (*Add review*, or the pencil of a read) corrects it, or takes it off with *Not known*, and it
  stays off. The first words of a review begun while reading belong to that read: its start day and
  edition stay. *Start reading* a book read before starts again at the first page, and its earlier
  reads stay as they were, also when the book went by *To read* first.
  A book you have read but never logged, and can't say when, takes **Read, I don’t know when**
  beside *Add review*: it goes on *Read* with a read of no day (*Read, not when*), counted in no
  year and published nowhere (*Reading status → Read* in *Edit* does the same for many). Its
  pencil, or *Add review*, can still give that read a day, or **Only the year** when that is
  all you remember (words alone, through its pencil, are that read's review, not a *Note*): such a read (*in 1995*) counts in its year under *Year read* and in *Over the
  years*, never on a day (the calendar, the year deck), and isn't published to the booklog, whose
  posts are of a day. A book to look things up in, a cookbook or a dictionary, is a **Reference
  work** (*Edit details*, or *Edit* for many): it says so beside its categories and doesn't offer
  *Read, I don’t know when*. *Filter → Other* has *Reference work*, and *Maybe a reference work*
  for those not yet said either way: tagged *kookboek*, *woordenboek*, *encyclopedie*,
  *naslagwerk*, *natuurgids*, *game-guide* or *recepten*, or in *koken*, *taal* or *informatica*
  without a read.
  *Edit details* leads to the form with its fields and lists. From there, swiping left or
  right (on a desktop: the arrow keys, or the two arrows on the page) goes to the next or previous book
  of the list it was opened from.
- **A book's page takes a little of its cover's colour**, as its page in the booklog does: the
  first of the cover's main colours that is neither nearly white nor nearly black. Only that
  sheet is tinted.
- **Paper, e-book or audiobook.** Each edition says what format it is in: *Format* in a book's
  details, or on an edition's sheet. An audiobook is measured in time (a length such as
  *11h 36m*, and its progress in time left); the others in pages. A length is said in the
  app's language (*11h 36m* in English, *11u 36m* in Dutch) and kept as the booklog has it
  (`11u 36m`); it can be typed either way, or as *11:36*. A book scanned or
  photographed is a paper book. In the booklog a post says so under `format`; a post that
  doesn't is an audiobook if it has a length, and otherwise isn't said to be anything. A comic
  run in the booklog that gives its `issues` (*84 × 28 blz.*) is counted as the issues times the
  pages of one (*84 × 28 pp*): it sorts by *Length* at its whole length and adds that to the pages
  read in the statistics.
- **Authors and others.** A book's writers are the book's own; everyone else (who drew,
  coloured, lettered, translated or read it, each with what they did: *beeld*, *kleur*,
  *stem*, *vertaling*, the booklog's own free words) is on an edition. No role means an author.
  A book's page shows its writers, then those who are on every edition by role (a comic's
  artist); a voice or a translator of one edition is named with that edition. They are edited
  as rows of name and role, in a book's details and on an edition's sheet. Any name leads to
  all of that person's books (`#/author/<name>`), whatever they did on them.
- **Original language, and the original title.** A book (not an edition) can say which
  language it was first written in and what it was called then: *Kafka on the Shore*, written in
  Japanese, 海辺のカフカ. Its page then says *English, translated from Japanese*, with the
  original title under its own; the filters have *Original language*. When a book is added, the app looks it up by
  itself: Open Library's record of the edition (when it says it is a translation) and Wikidata,
  through the Open Library work, which knows it for many well-known books. With an account and
  the assistant, the server is asked for the rest, and a book the assistant proposes comes with
  it. What nobody knows stays empty; it is set under *Edit details* (*Original language*, *Original
  title*). These stay in Folio: the booklog doesn't have them. `manage.py fill_original` (see
  [server.md](server.md)) fills them in for books already on the shelf.
- **Settings** is a short list: *Account*, *Language* and *Words*, then *Your shelf*: *Public
  library* (once your account may share), *Paper copies*, *Lookups*, *As a file*, *Trash* and
  *About*, which opens *Release notes* (in Dutch too): what each version changed, the
  latest ten first, in English as written. Each row opens a page of its own with Back (and Escape, and a phone's back gesture)
  to the list, and Close. *Words* is a page with *Lists*, *Categories*, *Tags* and *Roles*, each
  a page of its own from which Back returns to *Words*; its row in Settings says what wants
  seeing to (lists without a name in both languages, tags to tidy, roles to sort out).
- **Lists, in two languages.** Settings → *Words* → *Lists* (or *Edit lists* beside them) has every
  list, in its order. A list's form has its name, the name of its either-or set and the label of
  its note each in English and in Dutch, the app's language first; with an account and the
  assistant, *Suggest the other* fills in the second from the first, and the page can suggest
  every missing name at once. A list keeps the name it was made with (its other devices and an
  older copy of the app show that one); the names are shown in the app's language wherever the
  list, its set or its note appears. The reading lists are part of the app and named by it.
- **Categories and tags, in two languages.** Both stay on books as the booklog writes them
  (`geschiedenis`, `belgie`); what is shown is a name in the language of the app: in Dutch the
  title of its page in the booklog (*België*), in English a name of its own (*Belgium*).
  Settings → *Words* → *Categories* lists the booklog's categories (D-055, D-057) with both names; they can be named, not
  added or merged, which is the booklog's business. *Tags* lists every tag with how many books
  have it, to search and order by use or name, and *To tidy*: tags spelled two ways
  (*vampiers*, *vampieren*), tags that say what a category or a series says, and, with an
  account and the assistant, tags that mean the same thing in two languages. Each group has
  one button for the lot and the items folded inside, each to merge, remove or leave. A tag's
  page has its names, *Merge into another tag*, its books, and the bin to take it off every
  book. Every merge and removal says how many books it changes, how many of them are in the
  booklog, and can be undone from its toast. Tags are typed by name, in either language, and
  stored as the booklog writes them. In the booklog a merged tag's page goes and its address
  leads to the one it was merged into, a tag taken off every book loses its page, and a Dutch
  name changed here becomes its page's title: one commit, *Woorden uit Folio*, once no post
  has the old tag any more.
- **Roles, in two languages.** Settings → *Words* → *Roles* lists every role with its English
  and its Dutch name; a book shows a role in the language of the app, and a role can be typed
  in either (*narrator* or *stem*). Books keep the Dutch word, as the booklog has it, so
  several roles are written *tekst, beeld*, whatever was typed (*tekst en beeld*, *tekst &
  beeld*). The page shows what the shelf writes otherwise (*Written differently*, with one
  button to write them all the same way) and the words on books that are no role yet: tap one
  to make it the same as a role (it is then remembered as another way of writing it) or a role
  of its own. Renaming a role's Dutch word changes the books that have it. Each of these says
  how many books it changes, and how many of them are in the booklog, where it is published;
  its toast can undo it. Roles of your own sync like lists. With an account and the assistant,
  a missing name can be suggested (in a role's form, or for all missing names at once); a
  suggestion is kept only when you save or accept it. Without them everything else works the
  same.
- **Language, categories and tags.** A book's details say what language its edition is in
  (always: a book or edition is not saved without one), which of the booklog's categories it
  belongs to, and its tags (a comma between them). Its
  page shows them quietly under the other details. For a book in the booklog they are
  published like the rest.
- **A book without a cover**, or whose cover is the photograph you took of it in the scanner,
  offers *Find a (better) cover*, which opens the cover (see *The cover, large*). So does a
  picture you chose while it is only on this device. Once you choose another cover, the
  link goes.
- **Going through the copies without a cover.** Filter on *No cover* (under *Other*) and
  **Go through them** shows them one at a time on the cover's own page, in the order of the
  view, so a shelf can be done at a time: *3 of 120*, the book and its copy, the covers the
  catalogues have (Amazon's by ISBN among them), and *Take a photo*, *Paste*. Then *Use this
  cover* (on to the next), *Skip*, or **No cover exists**, which is kept on the copy: it leaves
  the queue and the *No cover* filter for good, so the count can reach zero, and is found again
  under *Other: No cover exists*. Closing the page ends the queue. Settings → *Paper copies* has
  the same for the paper copies listed there. A chosen cover is copied to the server at once
  (signed in), whatever catalogue it came from: no book points at another site for its cover.
- **Paper copies.** Settings → *Paper copies* has two lists to work through. *Without a cover*:
  paper copies with no cover whose book has another copy with one;
  tap the cover the paper copy should get, or *The first one for each*, then *Copy n covers*.
  For a book in the booklog the new cover goes there too. *To scan again*: paper copies read
  and logged in the booklog that have no ISBN, grouped by the list they are on, so a shelf can
  be done at a time; a scan of the barcode fills in what the copy doesn't say yet, and the
  booklog page gets the ISBN.
- **The menu shows the lists that have books on them.** An empty list is still there to put
  books on, and under *Edit lists*.
- **In the covers view the covers stand on one base line**, whether or not a book has a rating
  or a date under it.
- **Reviews.** A book can have any number, each with an optional reading date, an optional day it was
  started and an optional rating from 0 to 10, written in Markdown (emphasis, links, quotes, lists, images). The rating
  shown in lists is that of the latest review that gives one. Reviews are searched too.
  A review with a day it was read puts a book that is on no reading list on *Read*.
  When the other of its two days was changed in another tab meanwhile and the two don't go together, the form
  says so, shows both and stays open.
  A review written while the book is still on *Reading* has no reading date: it stays with that
  read, *Mark as read* finishes it (dated today, with Undo) without asking again, and only then
  does it go to the booklog. The book's sentence (from the assistant, or typed when it was added
  to the booklog: the text of its page until it is reviewed) is not such a review: *Mark as
  read* opens the form on it, to change it into your review and rate it, or save it as it is.
  Once you have typed in a review (or any other form), a tap beside it leaves it open, and
  Cancel, ×, Escape or Back first ask *Throw away what you wrote?*; only Save closes it straight away.
  A form that can't be saved says why beside its buttons. While a sheet is open, Tab stays in it, and
  closed with Escape it gives the focus back to the book it was opened from.
  A new version of Folio never reloads over it: the offer to reload waits until the form is
  closed, a *Reload* pressed after you started typing asks the same question, and reloading or
  closing the tab makes the browser ask whether to leave.
  What you type in a review is kept on this device as you type it, until Save has stored it and
  read it back: open the review again after a closed tab or a crash and it is brought back, with
  its rating, date and edition (and says so). If a save does not take, the form stays open with
  your text and says so.
- **Series.** Books that share a series name form a series: *Series* in the navigation lists
  them all, and a series page shows its books in order. Set the series and its number in a
  book's details; a number such as 4.5 sorts between 4 and 5. Under the head of a series page,
  and under each series' title on a person's page (in the order of their series), the series is
  drawn book by book: a square per book at its number, bluer the better you rated it (orange for
  a 4 or lower, grey without a rating), a dot for a number that isn't on the shelf and "+n" for a
  longer run of them, also before your first book, and after your last one when the series'
  length is known. A square opens its book; on a person's page the books of the series that
  aren't theirs are outlines.
- **Look up a series.** Beside the count on a series page, **Look up** asks Hardcover (signed
  in, where the server has a Hardcover token) and Wikidata (always, from the device) what the
  series has, and opens it number by number: your books in their places, the rest as the
  sources name them (a title in the language of your books where Wikidata has one, else
  Hardcover's; Hardcover's cover). **What I lack** and **All** switch between the missing ones
  and the whole series; a long series comes 40 at a time (*Show 40 more*), covers as they come
  into view. **To read** puts a volume on *To read*, in no place, with the series and its
  number; *All on To read* does them all with one *Undo* (above 10 it asks once more). Beside a
  book of yours, **Take this cover** gives your copy Hardcover's cover, if you want it: book by
  book. At the top: **Length** (found as the highest number anyone knows, yours included, and
  never shown below your own highest; *n in the series* counts a #0, a prequel, too), **Finished**
  (no more volumes are coming) and **Done with it** (what you lack isn't offered any more: the
  strip's dots stay plain). The page then says *finished* or *done with it* (done with it wins:
  whether it is finished no longer matters) in place of *Look up*; the word looks it up all the
  same. A series that is neither is asked again on Hardcover once a
  month; what is new is said quietly, at the head of *Series* (*New on Hardcover: Discworld (1)*)
  and on the series page, until you have seen it. No notifications. **Your numbers win**: where a
  source numbers a book you have differently, that is said (*Hardcover has it as #3*); nothing is
  renumbered. A book of yours with no number that a source places by its title says so (*No
  number yet; Wikidata has it as #1*) with **Make it #1**. A title is recognised with or without
  what is in brackets after it or a subtitle (*Wit'ch Fire (Banned & the Banished)* is *Wit'ch
  Fire*), and by any of its editions' titles. A volume you seem to lack whose title looks much like
  one of your books' (*Witch Storm* for *Wit'ch Storm*: of the series and not yet placed, or in no
  series and by the same writer) asks *Maybe your Witch Storm?*: **Yes, make it #2** gives your
  book the number and the series, with *Undo*; **No** is remembered for the series. Such a volume
  is left out of *All on To read* until you have answered, and **Number them (n)** above the
  books does all of them at once, with one *Undo*; a book in another series is left alone. Where Hardcover names the series otherwise (*Kiekeboe* for *De Kiekeboes*), *Choose
  on Hardcover* (or *Another series on Hardcover*) searches it, and your name stays; *None of
  these* stops asking Hardcover about it. Wikidata takes, of the items the series' name finds,
  the one with most works numbered in it; where that is the wrong one (a franchise, a
  character), *Another item on Wikidata* lists what the name (or another you search) finds,
  each with how many works are numbered in it, to choose the series; *None of these* stops
  asking Wikidata about it. After a source chosen or dropped by hand, its length is worked out
  again from what is left (unless the series is marked finished). Measured on 2026-11-20/21: Hardcover is strong on
  English novel series and weak on Flemish comics (Thorgal in French, half of Suske en Wiske, 7
  Jommeke albums, 4 Kiekeboes); Wikidata has Dutch titles and years for novels and Thorgal (41)
  but numbers few Flemish albums (Suske 39 of 400, Jommeke 4, Kiekeboes 1). Covers are copied to
  the server, like every other.
- **The cover, large.** Tap a cover (on a book's page, in its details, or on an edition's
  sheet) and it opens over everything at the best size there is: the picture you supplied,
  the booklog's own original, or the catalogue's large size. Tap it again for its real size.
  Everything to replace it with is right there: the covers Open Library and Google Books have
  of its ISBN and of its other editions (by title and author), *Take a photo*, *Choose a
  picture*, *Paste* (also Ctrl+V, or drop one), and *Search the web* (large pictures, in a new
  tab: copy one and paste it). A photo can be **straightened**: drag the four corners onto the
  book's corners and it is pulled out into an upright rectangle. *Use this cover* sets it (on
  a book's page at once, with Undo; in a form when you save). Whatever is chosen, the server
  keeps a large copy (it fetches a catalogue's cover itself) and a small one, and the large
  one is what goes to the booklog. A cover photographed in the scanner is kept at 1500 pixels,
  so it can be straightened later. The straightened cover keeps the photo it was made from and the
  frame it was made with, so *Straighten* opens again on the whole photo, to put a frame that
  was too tight right. The frame starts on the book's edges, found by itself (`corners.js`), and
  the cover comes out in the book's own proportions, also when it was photographed at a slant.
  With books selected, **Straighten covers** (in the selection bar) does a pile at once: each
  photographed cover is shown first, ticked where the edges were clearly found, and *Undo*
  puts them back.
- **The booklog holds what you read.** Deleting a book in Folio leaves its pages on the booklog
  (see [Trash](#trash)); only dropping a book on *To read* takes its page off. A page published
  by mistake is taken off on purpose, quietly at the bottom of the book's *Edit details*:
  **Remove from boeken.tsuk.org** takes all its pages (one per read), with covers and author,
  tag and series pages nothing else uses; on a read's own form, **Remove this read from
  boeken.tsuk.org** takes that read's page. The book and its reads stay in Folio, and those
  reads are never published again. When the first read of a book goes, the next one becomes
  the first (the others become rereads of it). The booklog's history keeps a copy of everything.
- **Covers are kept on the server.** For signed-in users the server keeps a copy of every
  cover, wherever it came from (a book catalogue, a bookshop, a picture on the web): at once
  when you choose it, otherwise a few per sync and every hour (`setup-cover-fetch.sh`), as a
  320-pixel WebP and a large JPEG in `covers/web/`, and the book then points at that copy.
  `manage.py fetch_covers` does a whole shelf at once. Covers you photographed yourself already
  travel with the book.

## Books and their editions

A book is the work you know by its title and writers; its **editions** are the copies of it you
have or read: the hardcover, two softcovers, the audiobook with its voice, the e-book, the
translation. Almost every book has one edition, and then there is nothing to see of this: the
book looks and works as it always did, and its details hold everything, field for field. The
only addition is *Add another edition*, quietly at the bottom of its details.

With more than one edition:

- **The book's page** shows the book (its title, writers, series, reading status, progress)
  with the cover and details of its **main edition**, and a section **Editions**: a row per
  edition with its cover, a line about it (*Audiobook · 11h 36m · Audible · 2018 · stem: Roy
  Dotrice*; its own title and language first when it has another title), the lists it is on
  and when it was read. While the book is on *To read* or *Reading*, the edition being read
  says *reading this one*. Each read on the page shows its edition's cover and line.
- **The main edition** is the one the book is about: the edition you are reading or mean to
  read while the book is on *To read* or *Reading*; otherwise the one you read last. *Start
  reading* reads it; the progress box names it, with *Another one* to say you are reading
  another; an edition's sheet has *I'm reading this one*. Both change the read going on
  as well (and a read planned on *To read*) (the audiobook taken up halfway, or the wrong edition said at the start): the read,
  and the review begun for it, are of that edition from then on, and *Mark as read* records it.
  Pages read are counted against that edition. How far along a book is shows only while it is
  being read.
- **Edit details** holds what is the book's: title, writers (and whoever is on every
  edition), series, categories, tags and reading status. Changing the writers changes them on
  every edition; a voice or translator of one edition stays. A form saves only what you changed
  in it: what you did to the book in another tab, or on another device, while it was open stays.
  Where you changed the same thing in both, the form's is kept. If the book itself was deleted for
  good meanwhile, the form says so and saves nothing, also when you restore the book after that: open the
  book again to change it.
- **An edition's sheet** (tap its row) has its facts: format, publisher, year, pages or
  length, ISBN, language, cover, everyone on it, a title of its own when it has one (a
  translation), and the lists of where that copy is. Where publisher, year and pages can't say
  it (a run spread over publishers and volumes, who drew which issues), the quiet pen at the
  end of the *Published* and *Pages* row (*Say it in words*) opens **In words**: a line of your own that stands in
  their place on the book's page and in the line about the edition; lists keep the short
  line. It is searched, and published to the booklog as `publication`. A book with one edition
  has the same pen in its details. At the bottom, quietly: *Make it a book of
  its own* (it goes with its reads; *Undo* in the message), and the bin, when the book has
  another edition. An edition that was read says first that its reads go with it, and for
  reads in the booklog their pages there too.
- **A read is of one edition.** In a review, *Edition read* chooses among the book's editions
  (a new read starts with the main one), or *Another edition…* adds one and comes back to the
  read with it chosen; filled in by hand, it starts with the format and language of the edition beside
  it and nothing else. Its facts are changed on its sheet (*Edit this edition*), so correcting a
  publisher changes it for every read of that edition.
- **Combine with another book…** at the bottom of a book's details moves another book's
  editions and reads into this one, and that book goes (*Undo* in the message). The one in the
  booklog stays, if only one of them is; otherwise the one whose page was open. Its place in a
  series stays too (the number and what is shown instead of it, *4/5*), or is the other book's
  where it has none or you choose that book's title.
- **In the booklog** a book is one group of posts, one per read: a book's reads in other
  editions are rereads of its first post, each with its own edition's facts. Combining two
  books, or making an edition with reads there a book of its own, regroups those posts with the
  next publish (*Samengevoegd: …*, *Gesplitst: …*): the earliest post is the first read. Two
  books that were both waiting to be read keep one post waiting.
- **A translation** is an edition with a title of its own (*Title of this edition* on its
  sheet). A read of it is a reread of the book in the booklog, a second page there and not a
  second book, under that title; the book itself keeps its own.

## The assistant

*Add a book* offers the ways there are: scan the barcode, photograph the cover, describe the
book, type its ISBN, or fill it in by hand. In the scanner, *No barcode?* offers the same
without the barcode.

Where the server has an assistant (see [Running Folio](server.md#accounts-and-sync-optional)), *Describe it* adds
books from a description: a title, an author, a series, in your own words (*the new Kuang*,
*Commonwealth Saga*, *Piranesi van Susanna Clarke*). The assistant answers with proposals:
title, authors, series and number, publisher, year, pages, the language, categories from the
booklog's own list, a few tags and one dry sentence about the book. A book it doesn't know,
only the title and author of (read off a cover, or in your words), gets no sentence and no tags,
rather than ones guessed from the title; the proposal says so. For each, Open Library is
asked for the ISBN and cover, and only believed when title and author really match; series,
tags and authors are matched with what the booklog already has. You tick the ones you want,
choose the lists they go on, say the format where the proposals don't (*Paper*, *E-book* or
*Audiobook*; it can be left open), and they are added like any scanned book; with a reading status
they can go to the booklog in the same move.

A photographed cover goes the same way: the photograph (made no larger than 1024 pixels) is
shown to the assistant, which names the book or books on it, and its proposals open as *Is
this the book?*, with a field to say it in words if it got it wrong. When it is nearly right
(the number in the series, say), *Edit before adding* under a proposal opens it in the book form
with everything filled in, to put right and add; Cancel goes back to the proposals. `manage.py try_covers
/path/to/boeken` tries this on covers of books the booklog knows and reports how many it got
right, how long it took and what it cost in tokens, per model (`--models a,b`) and per
thinking effort (`--effort low`). On 30 covers made to look like phone photographs, the
server's model named 27 exactly and none wrongly, whether it thought long (7.7 s a cover) or
briefly (2.6 s); so covers are read with little thinking (`OPENAI_COVER_EFFORT`, default `low`).

The same assistant sits behind *Suggest* in
[*Add to boeken.tsuk.org*](booklog.md#adding-a-book-to-the-booklog): it fills in language,
categories, tags and the sentence for a book you already have. Nothing it proposes is saved
or published until you say so. This is boeggn's intake, with its prompt.

## Sharing to the app

Installed, the app is in the phone's share menu:

- **A picture** becomes a cover: you pick the book it belongs to, and for a book with more
  than one edition which edition.
- **A page of the booklog** opens that book.
- **An Audible page** (from the Audible app's share menu, or its address pasted into *Describe
  it*) is that audiobook: Audible's catalogue is asked for it by the number in the address (the
  ASIN), without the assistant. It comes with its author, its narrator (as `stem`), publisher,
  year, length, series, language and the square audiobook cover, as an audiobook. The
  assistant, where there is one, adds categories, tags and the one sentence, as it does for a
  book found by its ISBN. Each Audible store has its own numbers, so the link's own store is
  asked first and then the American one (audible.nl is the German store).
- **A Goodreads page** (from the Goodreads app's share menu, or its address pasted into
  *Describe it*) is the edition that page shows: the server reads the page itself, not the
  assistant, and takes its title, writers and the others who made it (a translator as
  `vertaling`, a narrator as `stem`), publisher, year, pages, format (paper, e-book,
  audiobook), language, series and number, ISBN and cover. Where the page has an ISBN, Open
  Library and the national catalogue fill in what it leaves out (and give the work's Open
  Library number). The assistant then adds categories, tags and the one sentence, and it is
  shown the page's blurb and genres, so it can also do that for a book too new for it to know.
  Goodreads now and then answers with an empty page; it is asked once more, and after that the
  assistant gets the shared words as before.
- **Anything else** (a bookshop's page, a line of text) is looked up and
  proposed for adding, like a description. An ISBN in the text or on the shared page settles
  which book and edition it is, with Open Library; the assistant then only adds categories,
  tags and the sentence. Without an ISBN the assistant is asked for the whole book. The
  server fetches a shared page only over https from the public internet.

The service worker receives what is shared (`share_target` in the manifest posts it to
`share`, which no server answers) and opens the app with it, so sharing works offline up to
the point where something has to be looked up. A phone may need the app reinstalled, or a
day, before it shows up in the share menu.

## A public library

With an account, and once the person who runs the server allows it, you can show your library
to anyone, read-only: **Settings → Public library**. Choose which lists are public, tap *Share
my library*, and send the address (`/u/<name>`). The name in it, a title and a line of
introduction (each in English and Dutch) are yours to choose on the same page.

Visitors see a book when it, or one of its copies, is on a public list, and only what public
lists say: reviews, ratings and read dates when *Read* or *Did not finish* is public, progress
when *Reading* is (a review begun while reading stays home until you finish the book, and so
does its rating: a book's rating there is worked out from the reviews visitors see). A list that is not public does not exist for them, a copy that is only on
private lists is left out, and the notes on lists ("lent to …") never go along. They can search,
filter, order, see the statistics (worded for them, not for you) and the series, author and tag pages, and with *Add to my own
Folio* a book is proposed for their own shelf. Tapping a book's cover shows it large.

Search engines are asked not to list a public library, but it is not secret: anyone with the
address can open it. *Stop sharing* takes it offline at once. Visitors see what the server has,
so a change shows once it has synced.

**See it as a visitor** before sharing it: once a list is public, the page shows the library as
it would be, worked out by the server exactly as for visitors, in a tab of its own that only you
can open (signed in); a line at the top says so, with the way back to your shelf.

## Needs attention

Settings → *Needs attention* is where the shelf's loose ends are, for five minutes at a time.
It counts, a kind at a time: books without a cover, paper and e-book copies without a page count,
copies without a language, copies without a format (select them, then *Edit*), books whose original language isn't known, books without a category,
books that may be the same (a translation and what it is of too, by the original title), numbers and
names in series, books scanned that no catalogue knew, books whose publishing to the
booklog failed, reviews begun while reading and not finished, books that may be reference works
(select them, then *Edit*: reference work or not), and, with an account, copies kept
aside after a change on two devices and changes the server wouldn't take. Each kind is a filter,
so a tap shows those books on your shelf, filtered (*Filter → Other* has the ones that weren't
filters before: *No page count*, *Not found by the catalogues*, *Not published to …*, *Review
begun*), with the tools to put them right: *Go through them* for covers, selecting and *Propose
categories*, *Combine* and *Not the same book*, *No cover exists*. *Later* hides a kind for a
month; *Don't check* hides it until you choose *Check again* under *Not now*. That choice goes
to your other devices too. The line under it in Settings says how many kinds there are to see to.

*Numbers and names in series* opens a page instead, as it is about a series, not a book:

- **One series, two names**: names that differ only in capitals, accents, spaces or punctuation. Tap the
  right one and every book gets it, with what was known of the series under the other name; *Undo*
  takes it back. For books on the booklog the change is published.
- **Two books on one number**: tap the one that is wrong and change its number under *Edit details*. Two
  that may be one book are under *Possibly the same book* instead.
- **Without a number**, where other books of the series have one. The name of the series leads to it,
  where *Look up* knows many numbers.

*Two different series*, *Right as it is* and *Has no number* take away what is right after all. That holds
for what was there then: another book on the same number is shown again.

## Where details come from

*Where details come from*, under *Edit details* on a book's page, says for the book where its
original language and categories came from, and for each edition where its publisher, year,
pages, language and cover did: Open Library, Google Books, the KB or the BnF, Hardcover, the
ISBN itself (for the language), Wikidata, the assistant, your other books by the same writer,
or you. What you change by hand, in a book's or an edition's details or in bulk, is *set by
you*: from then on no lookup and none of the server's jobs fills it again, not even when you
emptied it on purpose (a page count that was wrong and isn't known). *Unlock* beside it lets them
fill it when it is empty. A cover says where it is from by itself: your photograph, a picture you
chose, or the site it came from. Details from before 2.57.0 say *not recorded*.

## Earlier versions

Signed in, the server keeps what a book was before each change it stored: the last 20 versions,
and every version of the last 30 days. *Earlier versions*, under *Edit details* on a book's page,
lists them, newest first: until when each was the book, whether a device saved it or the server
changed it (publishing, the booklog import, covers), what it differs in from the book now, and the
text of any review that has changed since. *Bring this back* makes it the book again, as a change
made now, with Undo. What the book has from the booklog (its post, the links of its reads) and
whether it is in the Trash stay as they are now: bringing back a version doesn't publish it again.
A change that never reached the server isn't there; nor is anything without an account.

## Trash

Deleting a book (the bin on *Edit details*), a copy (on its sheet) or a review puts it in the
Trash, with everything it had: lists, notes, reads, covers, its links to the booklog. Settings →
*Trash* shows what is there and when it went, newest first, each with **Put back** and **Delete
for good**; **Empty the Trash** deletes them all, and when some are older than 90 days, *Empty
what is older than 90 days* only those. Nothing goes by itself. Deleting for good asks first.
If the device's storage refuses a deletion, Folio says so and the book stays where it was.

- **What deleting is for:** a mistake, or a book on *To read* you no longer want (*Drop*). A
  copy you gave away, sold or lost is not deleted but marked [Gone](#keep-can-go-gone): it stays,
  with its reads.
- **The booklog keeps its pages.** A book you delete keeps its page on boeken.tsuk.org, in the
  Trash and after it is deleted for good; the import leaves it deleted. Only a dropped book's
  page goes, while it is in the Trash, and it is published again when it is put back.
- **A read with a page on the booklog can't be deleted** until that page is taken off (*Remove
  this read from boeken.tsuk.org*, on the read; a few minutes later it can be deleted). Folio
  says so when you try.
- It syncs: a book deleted on one device is in the Trash on the others, and can be put back
  from any of them. A copy of the app from before the Trash can't sync any more until it updates.
- Scanning a book that is in the Trash says so and offers *Put back*; adding it again some other
  way puts it back and adds to it, rather than making a second one.
- A backup file holds the Trash too.

## Backup and restore

Settings → *Your shelf, as a file* → **Back up** saves one file
(`folio-backup-<date>.json`) holding everything this device has, as it keeps it: every book
with its editions, reads, reviews, notes and the lists it is on; every list; every word you
named in two languages (roles, categories, tags, lists) and what you said about a series (how
many books it has). The file says which version of Folio made it and when.

Covers go as the books hold them: an address (Folio's own server, or a catalogue's), or a small
copy of a picture taken on this device. The large cover files the server keeps are not in the
file.

**Restore** reads a backup back. Nothing is written until you have seen what it would do:

- for books, lists and words, how many are new, the same, different, deleted since the file
  was made, and only on this device;
- of those that differ, which to keep: *the newer one* (changed last, the default), *this
  device's* or *the file's*; *Which books differ* lists them;
- what was deleted after the file was made, here or (signed in) on another device, stays
  deleted unless you tick *Bring them back too*. Signed in, the server says what was deleted;
  if it can't be reached, everything not on this device counts as deleted since.

Restoring adds and replaces; it never deletes what is only on this device. One *Undo* (in the
toast, and on the page for as long as it is open) puts everything back as it was. What it writes
syncs like any other change: a book taken from the file keeps its own date when that is the
newer, so a later change on another device still wins; one chosen over a newer copy, or brought
back after it was deleted, counts as changed now.

Nothing is shown as restored before the device has stored it. When this device's storage
refuses (it is full, or the browser won't write), the page says so, with how much was written:
what was written stays (and syncs), the rest is as it was, and *Try again* shows what is still to
restore. An *Undo* the storage refuses says so too.

Every other change does the same (3.18.1): a change the device's storage refuses says *Could not
save to this device's storage*, never that it saved. The book is shown as it is stored, nothing
waits to sync that wasn't stored, and a form keeps what you typed, so you can try again.

A file made by a newer Folio than this one is refused, with a word to update first. The JSON
export below can't be read back; only a backup can.

## Export

Settings → *Your shelf, as a file* has two exports of data and three of a website. Each asks
which books go in, and whether the text of reviews does; the file can then be saved or shared
(the data ones copied too). The books are one of:

- **the whole shelf**;
- **what is on screen now**: the place you were in, with its filters and its search. For the pile that
  can go, filter on *This copy: Can go* and export that. Offered when the view shows only part of the shelf;
- **the selected books**, while you are selecting;
- **the books on these lists**, which you tick.

Your choice is of books, not of copies, and for part of the shelf the sheet says what goes in of each: in the
JSON all its editions, in the Goodreads file a row per read with the edition that was read.

The first three can also leave out which lists the books are on, with the notes: untick *Say which lists
they are on*. With chosen lists only those are named. A list left out is left out of the file altogether: a book that goes
in because it is on another list doesn't carry its name or its note (*Lent to …*) along, in
every format, Hugo and Eleventy included (before 3.17 those two named every list).

A review begun while reading is still being written: it stays out of every export, its words and
its rating, as it stays out of the public library and the booklog, unless you tick *Include
reviews still being written* (offered when there is one). A backup always has everything.

**Export for Goodreads, StoryGraph…** writes a CSV file laid out like a Goodreads export,
which other reading sites import: [StoryGraph](https://app.thestorygraph.com),
[BookWyrm](https://joinbookwyrm.com) (open source; pick any instance),
[Hardcover](https://hardcover.app), [LibraryThing](https://www.librarything.com) and Goodreads
itself, all free. It is the way to give your reading a public page without running a server.
On Folio's own server, Hardcover needs no file: a nightly sync sends it the books with a
reading status, their ratings and reads ([server.md](server.md#hardcover-sync)). Goodreads,
StoryGraph and LibraryThing have no way for a program to write to them, so they take the CSV.

- One row per read, with the edition that was read: its format, publisher, pages, ISBN, the
  date read, that read's rating and review. A book not read yet (or being read again) has a
  row for where it stands, as its main edition.
- *To read*, *Reading*, *Read* and *Did not finish* become the shelves `to-read`,
  `currently-reading`, `read` and `did-not-finish`. A book on none of them goes on `to-read`,
  as every book on Goodreads is on one of its shelves. The other lists become shelves of their
  own (`library`, `lent-out`), and their notes private notes.
- Ratings go from 0–10 to stars, by halves: 7 is 3.5, 0 and 1 are half a star (no stars says *not
  rated* there). The series goes in the title,
  *A Wizard of Earthsea (Earthsea, #1)*, as Goodreads writes it. Translators, voices and
  others go under *Additional Authors*, without their role.
- Reviews go as they were written, in Markdown.

**Export as JSON** saves the whole shelf as JSON: each book with its reading status, its
editions (each with its facts and the lists it is on) and its reviews (each saying which
edition it was of):

```json
[
  {
    "title": "The Name of the Rose",
    "author": "Umberto Eco",
    "added": "2026-11-14T12:27:54.748Z",
    "lists": [{ "list": "Read", "since": "2026-11-30T20:00:00.000Z" }],
    "rating": 9,
    "editions": [
      {
        "id": "e1", "format": "paper", "publisher": "Harcourt Brace", "date": "1994",
        "pages": 536, "isbn": "9780156001311", "language": "en",
        "cover": "https://folio.example.org/covers/web/….webp",
        "lists": [
          { "list": "Library", "since": "2026-11-14T12:27:54.748Z" },
          { "list": "Lent out", "since": "2026-11-20T18:02:11.000Z", "note": "Jan" }
        ]
      }
    ],
    "reviews": [
      { "date": "2026-11-30", "rating": 9, "text": "Markdown, *as written*.", "edition": "e1" }
    ]
  }
]
```

### As a website

**Export as web pages (HTML)** makes a whole website to browse, in a zip; **Export for Hugo**
and **Export for Eleventy (11ty)** make the content for a site of your own.

- **HTML** needs nothing: put the folder on any web server, or open `index.html` straight from
  the disk (every link is relative). It speaks the app's language, and is light or dark as the
  reader's device is.
  - *Home*: what you are reading, what you read lately, your lists (each with a few covers), and
    the first of all books.
  - *Books*: every book, A to Z (a leading *The*, *De*, *Le*… left out, and a quote mark), as
    pages of covers, 48 to a page, with a pager.
  - *Lists*: one for each list you exported that has books on it, as pages of covers: *Read*
    and *Did not finish* newest read first, the others newest on the list first, with the note
    of a list that has them (*Lent out*: to whom).
  - *Authors*: everyone on a book, A to Z by surname (*Le Guin* under L; a name in another
    script under # at the end), each with their books; someone who translated or read a book
    has those under that role.
  - *Series*: each with its volumes in order, numbered.
  - *Categories* and *Tags*, when your books have them.
  - A page for **every book**: its cover large, title and original title, who wrote it (and
    translated it, and so on, each linked), where it stands in its series with the volumes
    before and after it, its status and rating, the lists it is on, its categories and tags,
    every read (the day, the rating, the edition when it has several, the review), a note
    written before reading, and the facts of each edition.
  The pages of covers show the small picture, a book's own page the large one. A cover that
  doesn't load shows the book's title instead.
- **Hugo** and **Eleventy** get the content only, to go into a site of your own: a Markdown page
  per read (`content/books/` for Hugo, `books/` for Eleventy), the review as its text and
  everything else in YAML front matter: `title`, `date` (the day read; for a book not read, the
  day it was put where it is), `authors`, `contributors` (name and role), `series`,
  `series_number`, `original_title`, `original_language`, `status` (`read`, `reading`,
  `to-read`, `did-not-finish`), `reread_of` (the page of the first read), `rating` (0–10),
  `stars` (0–5, halves), `format`, `publisher`, `year`, `pages` or `duration` and `minutes`,
  `isbn`, `language`, `categories`, `tags`, `lists` (your other lists) and `cover`. Hugo pages
  also get their `slug`; on Eleventy every page is tagged `books`, so `collections.books` holds
  them all. A `README.txt` in the zip says how to switch on author and series pages in Hugo,
  and the covers in Eleventy.
- **Covers**, asked each time: *In the archive* puts the pictures in the zip (`covers/`, for
  Hugo `static/covers/`) and the pages point at them there; *Only linked* leaves them out and
  the pages point at where they are. Signed in, that is always the copy on the server: before
  the zip is made, every cover still at a catalogue or elsewhere is fetched by the server
  first. For Hugo and Eleventy what goes in is the large copy; for HTML, the large copy made
  600 pixels wide, enough for both the pages of covers and a book's page. Without an account,
  a cover is linked at its catalogue (a cover you photographed, at its small copy inside the
  page, as a `data:` address); one a catalogue won't hand over to the app is linked even when
  the pictures go in the zip, and the export says how many.

## Language

The app is in English or Dutch: settings → *Language*. By default it follows the device. The
standard lists are shown in that language too (*Te lezen*, *Lezende*, *Gelezen*, …) until you
rename them.

## Good to know

- Your shelf is stored on the device (IndexedDB: one database for books, one for lists), and
  on the server while you're signed in. The server keeps each book and each list as the app
  sent it; a book's editions, and the lists it and its editions are on, travel inside the book.
  A copy of the app from before editions (before 2.0) can no longer sync: it says it is out of
  date under Settings, and updates itself the next time it is opened.
  *Synced* means the server kept every change: one it refuses (a book too large, above 300 kB)
  stays waiting on the device and is named under *Account*, and *Sign out & clear* waits for it.
  When two devices change the same book, list or series, the later change wins, but nothing you
  changed is dropped without a word: the device whose change lost keeps its copy aside and says
  so. For a book, the two are first put together against the copy both started from (the server
  keeps it, see [Earlier versions](#earlier-versions)): a review written on the phone and a tag
  added on the computer are both kept, and Folio says so, with nothing to choose. Only when both
  changed the same thing (the same review, the reading status, a title; a review begun, finished
  on one device while it went on on the other; a copy marked gone on one and moved on the other) does the copy stay aside: the book's page (and *Account*, for all of them) says what both changed, with *Use mine*,
  which takes yours there and keeps the rest of both, and *Keep the newer one*; *Sign out &
  clear* waits until you have chosen. Lists and series, and a book whose first copy the server no
  longer has (after 30 days and 20 versions), are taken back whole.
  Signing out tells you if the server couldn't be reached or the device couldn't be emptied,
  with *Try again*.
  When Folio starts and can't read the device's storage, it doesn't sync until it is reloaded:
  an empty shelf must not reach the server as every waiting book deleted.
  Back it up now and then to keep a copy of your own ([Backup and restore](#backup-and-restore)). Once there is a shelf, Folio asks the browser
  to keep it when space runs low (Chrome and Safari decide by themselves, Firefox asks you);
  settings → *About* says whether it agreed. Without that, a browser may clear it, and Safari
  does after a few weeks unused unless Folio is installed on the home screen.
- Google Books' keyless quota is shared and often exhausted. Open Library still answers, but
  for the best hit rate add a free Google Books API key under the settings icon.
- Nothing about you is collected: no analytics, no advertising, no cookies but those that
  keep you signed in. Lookups go from your device to Open Library and Google Books (for a
  Dutch, Flemish or French ISBN also the KB or the BnF, and Wikidata for a series or an
  original language), which see what is looked up; a cover's picture comes from where it is
  (a catalogue, Amazon for the one it has by ISBN) unless the server keeps a copy. With an
  account, what you describe or photograph for the assistant goes through the server to
  OpenAI, a series or page count it asks Hardcover goes through the server too, and the
  server keeps the usual log of visits (address, time, page).
- Barcode scanning uses the browser's built-in detector on Android and falls back to a
  bundled WebAssembly one elsewhere.
