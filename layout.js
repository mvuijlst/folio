/*
 * How the shelf is shown: as a list, as covers or as cards, or its statistics. A device
 * remembers the first three. Statistics is where you are, not how you like your shelf: another
 * place keeps it, a fresh start doesn't (unless the address names the journal, `?at=`).
 */

/** The layouts a device remembers. */
export const LAYOUTS = ['list', 'covers', 'cards'];
/** What the switch above the shelf offers. */
export const VIEWS = [...LAYOUTS, 'stats'];

/** What a fresh start shows, from what the device remembers (which may be an older version's word). */
export const startLayout = (kept) => (LAYOUTS.includes(kept) ? kept : 'list');

/** What to remember once `mode` is shown: null when that is nothing to remember. */
export const toRemember = (mode) => (LAYOUTS.includes(mode) ? mode : null);
