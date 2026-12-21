# Working on Folio

## Pushing

When a change is uncontroversial (a fix or small feature that does what was asked, tests
pass, nothing open to debate), push it straight to `main` as well as to the session branch,
without asking first. When it is a judgement call (a design choice, a behaviour change the
user may not expect, something that could break data), push to the session branch only and
ask before it goes to `main`.

Before pushing, bump the version in `app.js` (`APP_VERSION`) and `index.html`
(`folio-version`) together, and run the tests with `node --test tests/*.test.mjs`.

With the version, add an entry to `docs/release-notes.md` and bring the docs along in the
same commit: `docs/using.md` for what the app does, `docs/server.md`, `docs/booklog.md` and
`docs/development.md` for their side of it, and the README's feature list for anything new.

## New work

A rule that decides what is stored, sent, published, exported or listed is written in a module
with a node test and called from `app.js`, never inside a sheet's closure.

A CSS modifier that must beat its component is written as a compound selector under that
component's banner, not at the end of the file.

`docs/development.md` says how things are now, never since when.

## Decision log

`docs/decisions.md` records what was decided, when and why, including what was later
reversed or dropped. Keep it current: when Michel makes a decision, add the next F-entry at
the end in the same commit as the change. That covers a choice between options, a rule he
states, something he turns down or drops, and a reversal; a plain bug fix is not a decision.
A decision that changes nothing in the code (a plan dropped, a "no") gets a commit of its
own, with no version.

Follow the entries already there: the date, a title that states the decision, the status
and version, a short paragraph on what and why, then what was rejected, his words quoted
exactly, and the commits. Mark a choice that was yours rather than his as *Claude's call*.
Add its row to the index. When it changes an earlier decision, set that entry's status (and
its index row) to point to the new one. The booklog keeps its own log
(`boeken/docs/decisions.md`); a booklog decision Folio makes or causes is noted here with its
D-number.
