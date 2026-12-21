// Reading the app's own source, for the tests that check it: which strings it has, and its code
// without them. Not a parser: enough of one to know a string, a template, a comment and a regular
// expression from the code around them.

/** → { strings: [{ value, at }], code }: `code` is the source with every string, comment and regular
    expression blanked (same length, same lines); what a template has in `${…}` stays code. */
export function readSource(source) {
  const out = source.split('');
  const strings = [];
  const blank = (from, to) => { for (let i = from; i < to; i += 1) if (out[i] !== '\n') out[i] = ' '; };
  const templates = [];   // for each `${` open: how many braces are open inside it
  let i = 0, before = '';   // `before`: the last bit of code, which says whether a / divides
  const literal = (raw) => { try { return Function(`"use strict"; return ${raw}`)(); } catch { return null; } };

  const template = (start) => {
    let j = start;
    while (j < source.length && source[j] !== '`' && !(source[j] === '$' && source[j + 1] === '{')) j += source[j] === '\\' ? 2 : 1;
    blank(start, j);
    if (source[j] === '`') { out[j] = ' '; before = '`'; return j + 1; }
    templates.push(0);
    before = '{';
    return j + 2;
  };

  while (i < source.length) {
    const c = source[i], next = source[i + 1];
    if (c === '/' && next === '/') { let j = source.indexOf('\n', i); if (j < 0) j = source.length; blank(i, j); i = j; continue; }
    if (c === '/' && next === '*') { const j = source.indexOf('*/', i + 2) + 2; blank(i, j); i = j; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (source[j] !== c) j += source[j] === '\\' ? 2 : 1;
      strings.push({ value: literal(source.slice(i, j + 1)), at: i });
      blank(i, j + 1);
      before = "'"; i = j + 1; continue;
    }
    if (c === '`') { out[i] = ' '; i = template(i + 1); continue; }
    if (c === '/' && !/[\w$)\]'`]$/.test(before) || c === '/' && /\b(return|typeof|case|in|of)$/.test(before)) {
      let j = i + 1, set = false;
      while (source[j] !== '/' || set) { if (source[j] === '\\') j += 1; else if (source[j] === '[') set = true; else if (source[j] === ']') set = false; j += 1; }
      j += 1;
      while (/[a-z]/.test(source[j])) j += 1;
      blank(i, j);
      before = "'"; i = j; continue;
    }
    if (templates.length) {
      if (c === '{') templates[templates.length - 1] += 1;
      else if (c === '}') {
        if (templates.at(-1) === 0) { templates.pop(); i = template(i + 1); continue; }
        templates[templates.length - 1] -= 1;
      }
    }
    if (!/\s/.test(c)) before = /[\w$]/.test(c) && /\w/.test(source[i - 1] || '') ? before + c : c;
    i += 1;
  }
  return { strings, code: out.join('') };
}
