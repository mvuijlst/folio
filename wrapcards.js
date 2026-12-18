/*
 * Your year in books, shown (docs/plans/year-wrapped-plan.md): the deck of slides that wrapped.js
 * makes, drawn one by one on a canvas at 1080 × 1920 (9:16, a phone's screen) and shown full
 * screen, a tap or a swipe from one to the next. Drawn on the device and kept nowhere; each
 * card can be saved as a picture or shared. Only loaded when asked for, as screensaver.js is.
 *
 * The look is the app's own: its deep dark colours, Fraunces large, Instrument Sans for the text,
 * the real covers. A cover that can't be had (another site that doesn't allow it, or none) is a
 * tile with its title, so a card can always be saved.
 *
 * Some cards carry a picture of their finding (docs/plans/year-visuals-plan.md): a writer's years
 * as a row of dots, the whole year as a shelf of spines. wrapped.js works the numbers out.
 */
import { shelve } from './wrapped.js';

export const WIDTH = 1080, HEIGHT = 1920;
const PAD = 96;
const C = { bg: '#100d2a', tile: '#29235d', text: '#f8f6ff', muted: '#c8c3ea', faint: '#a09ad0', accent: '#fdb563' };
const SERIF = 'Fraunces, Georgia, serif', SANS = '"Instrument Sans", system-ui, sans-serif';

/* ───────────────────────── Drawing ───────────────────────── */

/** A picture by its address, or null: another site's only when it allows it (else the canvas could not be saved). */
function loadImage(src, ms = 8000) {
  return new Promise((resolve) => {
    if (!src) { resolve(null); return; }
    const img = new Image();
    let url;
    try { url = new URL(src, document.baseURI); } catch { resolve(null); return; }
    if (url.protocol !== 'data:' && url.protocol !== 'blob:' && url.origin !== location.origin) img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), ms);
    img.onload = () => { clearTimeout(timer); resolve(img.naturalWidth > 8 ? img : null); };
    img.onerror = () => { clearTimeout(timer); resolve(null); };
    img.src = url.href;
  });
}

const images = new Map();   // one load per address, for the whole deck
const imageOf = (src) => { if (!images.has(src)) images.set(src, loadImage(src)); return images.get(src); };
/** A book's cover, `large` when wanted and there, else the small one. */
async function coverImage(art, large) {
  if (!art) return null;
  return (large && art.large && await imageOf(art.large)) || await imageOf(art.src);
}

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}

/** Lines of `text` that fit in `width` in the current font. */
function linesOf(ctx, text, width) {
  const lines = [];
  for (const para of String(text || '').split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/** Writes `text` from (x, y) down, wrapped to `width`. → the y under it */
function write(ctx, text, x, y, width, { font, color, height }) {
  ctx.font = font;
  ctx.fillStyle = color;
  for (const line of linesOf(ctx, text, width)) { ctx.fillText(line, x, y); y += height; }
  return y;
}

/** The large line, as big as fits in three lines. → the y under it */
function writeBig(ctx, text, y, { max = 150, min = 72, lines = 3 } = {}) {
  let size = max;
  ctx.font = `400 ${size}px ${SERIF}`;
  while (size > min && linesOf(ctx, text, WIDTH - 2 * PAD).length > lines) { size -= 8; ctx.font = `400 ${size}px ${SERIF}`; }
  return write(ctx, text, PAD - 4, y + size * 0.82, WIDTH - 2 * PAD, { font: `400 ${size}px ${SERIF}`, color: C.text, height: size * 1.04 }) - size * 0.82 + size * 0.3;
}

/** A cover filling its tile (cut to it, as object-fit: cover), or a tile with the title. */
function drawCover(ctx, img, title, x, y, w, h, r = 6) {
  ctx.save();
  rounded(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.fillStyle = C.tile;
  ctx.fillRect(x, y, w, h);
  if (img) {
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const sw = w / scale, sh = h / scale;
    ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  } else {
    const size = Math.max(11, Math.min(26, w / 6));
    ctx.font = `italic 400 ${size}px ${SERIF}`;
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'center';
    const lines = linesOf(ctx, title || '?', w - 14).slice(0, Math.max(1, Math.floor((h - 14) / (size * 1.2))));
    lines.forEach((l, i) => ctx.fillText(l, x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.2 + size / 3));
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

/** Covers in rows of `cols`, filling from `top` down to no lower than `bottom`. */
async function coverGrid(ctx, arts, top, bottom, { cols, gap = 14, large = false, alpha = 1 } = {}) {
  if (!arts.length) return top;
  const width = WIDTH - 2 * PAD;
  let n = cols || Math.min(6, Math.max(3, Math.ceil(Math.sqrt(arts.length * 1.3))));
  let w, h, rows;
  if (cols && arts.length <= cols) {
    // One row, chosen: as large as the width and the height allow (a book alone stands tall).
    rows = 1;
    w = Math.min((width - (n - 1) * gap) / n, (bottom - top) / 1.5);
    h = w * 1.5;
    n = arts.length;
    top += ((bottom - top) - h) / 2;   // in the middle of the room it has
  } else {
    for (;; n++) {
      w = (width - (n - 1) * gap) / n; h = w * 1.5; rows = Math.ceil(arts.length / n);
      if (rows * h + (rows - 1) * gap <= bottom - top || n >= 18) break;
    }
  }
  const pics = await Promise.all(arts.map((a) => coverImage(a, large)));
  ctx.globalAlpha = alpha;
  // The last row centred, so a few covers don't hang to the left.
  arts.forEach((a, k) => {
    const row = Math.floor(k / n), inRow = row === rows - 1 ? arts.length - row * n : n;
    const left = PAD + (width - (inRow * w + (inRow - 1) * gap)) / 2;
    drawCover(ctx, pics[k], a.title, left + (k % n) * (w + gap), top + row * (h + gap), w, h, w > 120 ? 6 : 3);
  });
  ctx.globalAlpha = 1;
  return top + rows * h + (rows - 1) * gap;
}

function frame(ctx, kicker, foot) {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (kicker) write(ctx, kicker, PAD, 170, WIDTH - 2 * PAD, { font: `italic 400 40px ${SERIF}`, color: C.faint, height: 50 });
  ctx.font = `400 30px ${SANS}`;
  ctx.fillStyle = C.faint;
  ctx.fillText('Folio', PAD, HEIGHT - 80);
  if (foot) { ctx.textAlign = 'right'; ctx.fillText(foot, WIDTH - PAD, HEIGHT - 80); ctx.textAlign = 'left'; }
}

const star = (n) => `★ ${Number.isInteger(n) ? n : String(n).replace('.', ',')}`;

/* ───────────────────────── Pictures ───────────────────────── */

/**
 * Rows of dots on the years (wrapped.js timelineOf): a dot for each year with a read, larger for
 * more, this year's in amber; the years the sentence names written under their dots. → the y under it
 */
function drawTimeline(ctx, tl, top) {
  const left = PAD + 24, right = WIDTH - PAD - 24;
  const xOf = (y) => (tl.to === tl.from ? (left + right) / 2 : left + ((y - tl.from) / (tl.to - tl.from)) * (right - left));
  // Dots no wider than a year is, so neighbouring years stay apart.
  const yearWide = tl.to === tl.from ? 60 : (right - left) / (tl.to - tl.from);
  const scale = Math.min(1, (yearWide / 2 - 1) / 18);
  const radius = (n) => Math.max(4, (n >= 3 ? 18 : n === 2 ? 14 : 10) * scale);
  let y = top;
  for (const row of tl.rows) {
    if (tl.rows.length > 1 || row.name) write(ctx, row.name, PAD, y + 34, WIDTH - 2 * PAD, { font: `600 34px ${SANS}`, color: C.muted, height: 40 });
    const line = y + 100;
    if (row.years.length > 1) {
      ctx.fillStyle = C.tile;
      ctx.fillRect(xOf(row.years[0][0]), line - 2, xOf(row.years.at(-1)[0]) - xOf(row.years[0][0]), 4);
    }
    for (const [year, n] of row.years) {
      ctx.beginPath();
      ctx.arc(xOf(year), line, radius(n), 0, Math.PI * 2);
      ctx.fillStyle = year === tl.to ? C.accent : C.text;
      ctx.fill();
    }
    // The first year and the named ones, where they don't run into each other.
    ctx.font = `400 30px ${SANS}`;
    ctx.textAlign = 'center';
    // The named years always; the row's first year only where it has room beside them.
    const shown = tl.marks.filter((y) => row.years.some(([x]) => x === y) || y === tl.to);
    const first = row.years[0]?.[0];
    if (first != null && !shown.includes(first) && shown.every((y) => Math.abs(xOf(y) - xOf(first)) >= 110)) shown.push(first);
    for (const year of shown) {
      ctx.fillStyle = tl.marks.includes(year) ? (year === tl.to ? C.accent : C.text) : C.faint;
      ctx.fillText(String(year), xOf(year), line + 66);
    }
    ctx.textAlign = 'left';
    y = line + 90;
  }
  return y;
}

/**
 * The year's curve (wrapped.js rhythm): January to December across, the share of the year's
 * books finished up; the other years faint, this one strong, the part the sentence is about in
 * amber. `months`: their short names. → nothing; it fills `top` to `bottom`.
 */
function drawCurve(ctx, card, months, top, bottom) {
  const { line, others } = card.curve;
  const left = PAD + 78, right = WIDTH - PAD, base = bottom - 56;
  const x = (d) => left + (Math.min(d, 365) / 365) * (right - left), y = (share) => base - share * (base - top);
  // Scale: 0, half and all of the year, and the months beneath.
  ctx.font = `400 26px ${SANS}`;
  for (const share of [0, 0.5, 1]) {
    ctx.fillStyle = C.tile;
    ctx.fillRect(left, y(share) - 1, right - left, 2);
    ctx.fillStyle = C.faint;
    ctx.textAlign = 'right';
    ctx.fillText(`${share * 100}%`, left - 16, y(share) + 9);
  }
  ctx.textAlign = 'left';
  const starts = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  months.forEach((m, i) => ctx.fillText(m, x(starts[i]) + 2, base + 42));
  const path = (curve) => {
    ctx.beginPath();
    ctx.moveTo(x(0), y(0));
    let last = 0;
    for (const [d, share] of curve) { ctx.lineTo(x(d), y(last)); ctx.lineTo(x(d), y(share)); last = share; }
    ctx.lineTo(x(365), y(last));
  };
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(160, 154, 208, 0.3)';
  for (const curve of others) { path(curve); ctx.stroke(); }
  ctx.lineWidth = 6;
  ctx.strokeStyle = C.text;
  path(line);
  ctx.stroke();
  // What the sentence says, in amber: the stretch up to the day, the six weeks, or the silence.
  const m = card.mark || {};
  const [from, to] = m.day != null ? [0, m.day] : [m.from, m.to];
  ctx.save();
  ctx.beginPath();
  ctx.rect(x(from) - 4, top - 30, x(to) - x(from) + 8, base - top + 60);
  ctx.clip();
  ctx.lineWidth = 8;
  ctx.strokeStyle = C.accent;
  path(line);
  ctx.stroke();
  ctx.restore();
  if (m.day != null) {
    // The day: this year's share against the usual one.
    const at = x(m.day);
    ctx.fillStyle = C.tile;
    ctx.fillRect(at - 1, Math.min(y(card.share), y(card.usual)), 2, Math.abs(y(card.share) - y(card.usual)));
    ctx.beginPath(); ctx.arc(at, y(card.usual), 10, 0, Math.PI * 2); ctx.fillStyle = C.faint; ctx.fill();
    ctx.beginPath(); ctx.arc(at, y(card.share), 13, 0, Math.PI * 2); ctx.fillStyle = C.accent; ctx.fill();
    // Each figure on its open side: ahead, this year's above the line it climbed; behind, beneath it.
    const ahead = card.share > card.usual;
    ctx.font = `600 36px ${SANS}`;
    ctx.fillStyle = C.accent;
    ctx.textAlign = ahead ? 'right' : 'left';
    ctx.fillText(`${Math.round(card.share * 100)}%`, ahead ? at - 22 : at + 22, ahead ? y(card.share) - 20 : y(card.share) + 46);
    ctx.font = `400 30px ${SANS}`;
    ctx.fillStyle = C.faint;
    ctx.textAlign = ahead ? 'left' : 'right';
    ctx.fillText(`${Math.round(card.usual * 100)}%`, ahead ? at + 22 : at - 22, ahead ? y(card.usual) + 40 : y(card.usual) - 18);
    ctx.textAlign = 'left';
  }
}

/** The year's ratings: a dot a book across the year, his average a level line, what the sentence says in amber. */
async function drawRatings(ctx, card, { months, level }, top, bottom, arts) {
  const m = card.mark || {};
  const named = m.at || (m.from != null ? [m.from, m.to] : []);
  // The covers the sentence names stand in a strip above the dots, each over its own point.
  const w = 96, h = 144, strip = named.length && arts.length ? h + 50 : 0;
  const left = PAD + 78, right = WIDTH - PAD, base = bottom - 56, high = top + strip;
  // From the lowest rating given (and never above 4) to 10: the empty bottom says nothing.
  const lo = Math.min(4, ...card.points.map(([, r]) => Math.floor(r)));
  const x = (d) => left + (Math.min(d, 365) / 365) * (right - left), y = (r) => base - ((r - lo) / (10 - lo)) * (base - high);
  ctx.font = `400 26px ${SANS}`;
  for (const r of [lo, 10]) {
    ctx.fillStyle = C.tile;
    ctx.fillRect(left, y(r) - 1, right - left, 2);
    ctx.fillStyle = C.faint;
    ctx.textAlign = 'right';
    ctx.fillText(`★ ${r}`, left - 16, y(r) + 9);
  }
  // His own average, across every year: the level the dots rise above or fall below.
  ctx.setLineDash([10, 12]);
  ctx.strokeStyle = C.faint;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(left, y(card.average)); ctx.lineTo(right, y(card.average)); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillText(level, left - 16, y(card.average) + 9);
  ctx.textAlign = 'left';
  const starts = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  months.forEach((mo, i) => ctx.fillText(mo, x(starts[i]) + 2, base + 42));
  const marked = new Set(m.at || (m.from != null ? Array.from({ length: m.to - m.from + 1 }, (_, k) => m.from + k) : []));
  // Books with one rating a few days apart step aside (never up or down: height is the rating), so
  // each stays a dot of its own; in a crowded year the dots are smaller.
  const r = card.points.length > 80 ? 7 : 9, pts = [];
  for (const [d, rating] of card.points) {
    const py = y(rating), free = (px) => !pts.some(([qx, qy]) => Math.abs(qx - px) < r * 2 && Math.abs(qy - py) < 1);
    const px = [0, 1, -1, 2, -2, 3, -3].map((k) => x(d) + k * r * 2.1).find(free) ?? x(d);
    pts.push([px, py, rating]);
  }
  if (marked.size > 1) {
    // The run or the jump joined, so it reads as one stretch.
    ctx.strokeStyle = C.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    [...marked].sort((a, b) => a - b).forEach((i, k) => (k ? ctx.lineTo : ctx.moveTo).call(ctx, pts[i][0], pts[i][1]));
    ctx.stroke();
  }
  pts.forEach(([px, py, rating], i) => {
    ctx.beginPath();
    ctx.arc(px, py, marked.has(i) ? r + 2 : r, 0, Math.PI * 2);
    ctx.fillStyle = marked.has(i) ? C.accent : rating >= card.average ? C.text : 'rgba(160, 154, 208, 0.55)';
    ctx.fill();
  });
  if (m.halves) {
    // The two halves: each half's average as a level of its own.
    const mid = x(181);
    ctx.strokeStyle = C.accent;
    ctx.lineWidth = 6;
    for (const [a, b, v] of [[left, mid - 8, m.halves[0]], [mid + 8, right, m.halves[1]]]) {
      ctx.beginPath(); ctx.moveTo(a, y(v)); ctx.lineTo(b, y(v)); ctx.stroke();
    }
  }
  if (!strip) return;
  const pics = await Promise.all(arts.slice(0, named.length).map((a) => coverImage(a, false)));
  // Side by side when their points are close; never past the edges.
  let xs = named.map((i) => pts[i][0] - w / 2);
  if (xs.length === 2 && xs[1] - xs[0] < w + 24) { const mid = (xs[0] + xs[1]) / 2; xs = [mid - w / 2 - 12, mid + w / 2 + 12]; }
  xs = xs.map((cx) => Math.max(left - 40, Math.min(right - w, cx)));
  named.forEach((i, k) => {
    if (!arts[k]) return;
    ctx.strokeStyle = 'rgba(253, 181, 99, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(xs[k] + w / 2, top + h + 6); ctx.lineTo(pts[i][0], pts[i][1] - r - 4); ctx.stroke();
    drawCover(ctx, pics[k], arts[k].title, xs[k], top, w, h, 5);
  });
}

/** The colour a cover would give its spine: the commonest that is not near white or black. Null when it can't be read. */
export function spineColour(img) {
  if (!img) return null;
  try {
    const c = document.createElement('canvas');
    c.width = 24; c.height = 36;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, 24, 36);
    const px = x.getImageData(0, 0, 24, 36).data;
    const bins = new Map();
    let all = [0, 0, 0, 0];
    for (let i = 0; i < px.length; i += 4) {
      const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
      all = [all[0] + r, all[1] + g, all[2] + b, all[3] + 1];
      if (Math.min(r, g, b) > 225 || Math.max(r, g, b) < 30) continue;
      const k = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
      const bin = bins.get(k) || [0, 0, 0, 0];
      bins.set(k, [bin[0] + r, bin[1] + g, bin[2] + b, bin[3] + 1]);
    }
    const [r, g, b, n] = [...bins.values()].sort((a, b) => b[3] - a[3])[0] || all;
    return n ? [r / n, g / n, b / n].map(Math.round) : null;
  } catch { return null; }   // a picture the canvas may not read
}

const rgb = ([r, g, b], lift = 0) => `rgb(${[r, g, b].map((v) => Math.round(v + (255 - v) * lift)).join(',')})`;
const light = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b > 150;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The year as a shelf of spines (wrapped.js shelfOf, shelve), between `top` and `bottom`; `months`: their short names. */
async function drawShelf(ctx, shelf, arts, top, bottom, months = MONTHS) {
  const layout = shelve(shelf, WIDTH - 2 * PAD, bottom - top);
  // The case as wide as its fullest shelf, in the middle.
  const width = layout.width, edge = (WIDTH - width) / 2;
  const colours = await Promise.all(arts.map(async (a) => spineColour(a && await coverImage(a, false))));
  for (const row of layout.rows) {
    const base = top + row.base;
    ctx.fillStyle = C.tile;
    ctx.fillRect(edge - 16, base, width + 32, 6);
    for (const { i, x, w, h } of row.spines) {
      const s = shelf.spines[i], colour = colours[i], left = edge + x, y = base - h;
      ctx.fillStyle = colour ? rgb(colour) : C.tile;
      rounded(ctx, left, y, w, h, Math.min(3, w / 4));
      ctx.fill();
      // An audiobook: a band near the top, lighter.
      if (s.audio) { ctx.fillStyle = colour ? rgb(colour, 0.45) : C.faint; ctx.fillRect(left, y + h * 0.09, w, Math.max(4, h * 0.025)); }
      // The title up the spine, where there is room for it.
      if (w >= 26) {
        const size = Math.min(24, Math.floor(w * 0.5));
        ctx.save();
        ctx.translate(left + w / 2 + size * 0.36, base - 12);
        ctx.rotate(-Math.PI / 2);
        ctx.font = `600 ${size}px ${SANS}`;
        ctx.fillStyle = colour ? (light(colour) ? C.bg : C.text) : C.muted;
        let title = s.title;
        const room = h - (s.audio ? h * 0.15 : 0) - 24;
        while (title.length > 1 && ctx.measureText(title).width > room) title = `${title.slice(0, -2).trimEnd()}…`;
        // A title cut to a few letters says nothing: then none.
        if (ctx.measureText(title).width <= room && (title === s.title || title.length >= 8)) ctx.fillText(title, 0, 0);
        ctx.restore();
      }
      // The best of the year: amber on the shelf beneath.
      if (s.best) { ctx.fillStyle = C.accent; ctx.fillRect(left, base, w, 6); }
    }
    ctx.font = `400 26px ${SANS}`;
    ctx.fillStyle = C.faint;
    let after = -Infinity;
    for (const m of row.months) {
      if (m.x < after) continue;   // two months on one short stretch: the first one says it
      ctx.fillText(months[m.month - 1], edge + m.x, base + 38);
      after = m.x + ctx.measureText(months[m.month - 1]).width + 16;
    }
  }
  // The comics, lying flat in a pile at the end, with their count.
  if (layout.pile) {
    const { x, w, base } = layout.pile, left = edge + x, b = top + base;
    const slabs = Math.max(1, Math.min(shelf.comics, Math.floor((layout.height * 0.7) / 5)));
    for (let k = 0; k < slabs; k++) {
      const shift = ((k * 37) % 9) - 4;
      ctx.fillStyle = k % 2 ? C.faint : C.muted;
      ctx.fillRect(left + 4 + shift, b - (k + 1) * 5, w - 8, 3);
    }
    ctx.font = `600 28px ${SANS}`;
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'center';
    ctx.fillText(`${shelf.comics} ${shelf.comics === 1 ? 'comic' : 'comics'}`, left + w / 2, b - slabs * 5 - 16);
    ctx.textAlign = 'left';
  }
}

/**
 * Draws one slide. `slide` and its `words` (describe()), `coverOf(key)` → {title, src, large, rating},
 * `foot`: the booklog's address or ''. → a canvas
 */
export async function drawSlide(slide, words, coverOf, { foot = '', kickerOf = (w) => w.kicker } = {}) {
  await Promise.all([`400 150px ${SERIF}`, `italic 400 40px ${SERIF}`, `400 46px ${SANS}`, `600 40px ${SANS}`]
    .map((f) => document.fonts.load(f).catch(() => null)));
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  const card = slide.card || slide;
  const arts = (keys) => (keys || []).map(coverOf).filter(Boolean);
  const bottom = HEIGHT - 170;

  if (slide.kind === 'open' || slide.kind === 'close') {
    frame(ctx, slide.kind === 'open' ? words.kicker : '', foot);
    let y = slide.kind === 'open' ? 300 : 120;
    ctx.font = `400 ${slide.kind === 'open' ? 300 : 220}px ${SERIF}`;
    ctx.fillStyle = C.text;
    ctx.fillText(words.big, PAD - 10, y + (slide.kind === 'open' ? 250 : 180));
    y += slide.kind === 'open' ? 360 : 250;
    y = write(ctx, words.text, PAD, y, WIDTH - 2 * PAD, { font: `400 46px ${SANS}`, color: C.muted, height: 62 });
    if (words.more) y = write(ctx, words.more, PAD, y + 8, WIDTH - 2 * PAD, { font: `italic 400 46px ${SERIF}`, color: C.accent, height: 62 });
    if (slide.kind === 'open') {
      // The year's covers beneath, quiet: what the cards that follow are about.
      await coverGrid(ctx, arts(slide.covers), y + 80, bottom, { alpha: 0.32 });
    }
    if (slide.kind === 'close' && slide.shelf?.spines.length) {
      // The whole year as a shelf: every book a spine, in the order read.
      await drawShelf(ctx, slide.shelf, slide.shelf.spines.map((s) => coverOf(s.key)), y + 90, bottom - 10, words.months);
    } else if (slide.kind === 'close') {
      // The whole year: the best large, the rest small beneath, in the order read.
      const best = arts(slide.best);
      if (best.length) y = await coverGrid(ctx, best, y + 50, y + 50 + 420, { cols: Math.max(3, best.length), large: true });
      await coverGrid(ctx, arts(slide.rest), y + 30, bottom, {});
    }
    return canvas;
  }

  frame(ctx, kickerOf(words), foot);
  if (slide.kind === 'best') {
    const best = arts(slide.books);
    const cols = best.length <= 2 ? best.length : best.length <= 4 ? 2 : 3;
    const top = 290;
    const gap = 40, w = (WIDTH - 2 * PAD - (cols - 1) * gap) / cols, h = w * 1.5;
    const pics = await Promise.all(best.map((a) => coverImage(a, true)));
    best.forEach((a, k) => {
      const x = PAD + (k % cols) * (w + gap), y = top + Math.floor(k / cols) * (h + 110);
      drawCover(ctx, pics[k], a.title, x, y, w, h, 8);
      ctx.font = `600 40px ${SANS}`;
      ctx.fillStyle = C.accent;
      if (a.rating != null) ctx.fillText(star(a.rating), x, y + h + 56);
    });
    return canvas;
  }

  // A finding: the large line, a sentence or two, and its books.
  let y = writeBig(ctx, words.big, 250);
  y = write(ctx, words.text, PAD, y + 50, WIDTH - 2 * PAD, { font: `400 46px ${SANS}`, color: C.muted, height: 66 });
  if (card.timeline) y = drawTimeline(ctx, card.timeline, y + 40);
  if (card.curve) { drawCurve(ctx, card, words.months, y + 110, bottom - 20); return canvas; }
  if (card.kind === 'ratings') { await drawRatings(ctx, card, words, y + 130, bottom - 20, arts(card.books)); return canvas; }
  const books = arts(card.books);

  if (card.kind === 'slide' && books.length) {
    // The covers stepping down with the ratings, as they fell.
    const n = books.length, gap = 18, w = Math.min(200, (WIDTH - 2 * PAD - (n - 1) * gap) / n), h = w * 1.5;
    const hi = Math.max(...card.ratings), lo = Math.min(...card.ratings), room = bottom - (y + 80) - h - 70;
    const pics = await Promise.all(books.map((a) => coverImage(a, false)));
    books.forEach((a, k) => {
      const x = PAD + k * (w + gap), top = y + 80 + (hi === lo ? 0 : ((hi - card.ratings[k]) / (hi - lo)) * room);
      drawCover(ctx, pics[k], a.title, x, top, w, h, 5);
      ctx.font = `600 38px ${SANS}`;
      ctx.fillStyle = C.accent;
      ctx.textAlign = 'center';
      ctx.fillText(star(card.ratings[k]), x + w / 2, top + h + 50);
      ctx.textAlign = 'left';
    });
    return canvas;
  }
  if (card.kind === 'lowest' && books.length) {
    // The two side by side, large, with what they got.
    const two = books.slice(0, 3), gap = 40, w = (WIDTH - 2 * PAD - (two.length - 1) * gap) / two.length;
    const h = Math.min(w * 1.5, bottom - (y + 60) - 80);
    const pics = await Promise.all(two.map((a) => coverImage(a, true)));
    two.forEach((a, k) => {
      const x = PAD + k * (w + gap);
      drawCover(ctx, pics[k], a.title, x, y + 60, Math.min(w, h / 1.5), h, 8);
      ctx.font = `600 40px ${SANS}`;
      ctx.fillStyle = C.accent;
      ctx.fillText(star(card.rating), x, y + 60 + h + 56);
    });
    return canvas;
  }
  // Any other: its books at the foot, as large as they fit (one alone not too large).
  if (books.length) {
    const room = Math.min(bottom - (y + 80), books.length === 1 ? 760 : 1000);
    await coverGrid(ctx, books, bottom - room, bottom, { cols: books.length <= 6 ? books.length : undefined, large: books.length <= 3 });
  }
  return canvas;
}

/* ───────────────────────── Showing ───────────────────────── */

const STYLE = `
.wd { position: fixed; inset: 0; z-index: 9998; background: #07061a; display: flex; align-items: center; justify-content: center;
  opacity: 0; transition: opacity .3s ease; touch-action: none; user-select: none; -webkit-user-select: none; }
.wd.on { opacity: 1; }
.wd-stage { position: relative; height: min(100dvh, 177.78vw); aspect-ratio: 9 / 16; }
.wd-stage canvas { width: 100%; height: 100%; display: block; border-radius: 10px; }
.wd-bars { position: absolute; left: 14px; right: 14px; top: 12px; display: flex; gap: 5px; z-index: 1; }
.wd-bars span { flex: 1; height: 3px; border-radius: 2px; background: rgba(248, 246, 255, .25); }
.wd-bars span.seen { background: rgba(248, 246, 255, .85); }
.wd-btn { position: absolute; z-index: 2; border: 0; color: #f8f6ff; background: rgba(16, 13, 42, .55); border-radius: 999px;
  font: 600 15px "Instrument Sans", system-ui, sans-serif; padding: 9px 16px; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; }
.wd-btn:hover { background: rgba(41, 35, 93, .85); }
.wd-btn svg { width: 18px; height: 18px; }
.wd-tools { position: absolute; z-index: 2; top: 26px; right: 14px; display: flex; gap: 8px; }
.wd-tools .wd-btn { position: static; padding: 9px; }
.wd-wait { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #a09ad0; font: italic 400 22px Fraunces, serif; }
`;

/**
 * Shows the deck full screen. `slides`: wrapped.js slides(); `draw(i)` → Promise<canvas> for slide i;
 * `labels`: {close, save, share, saved(name), name(i)}; `icon(name)` → an svg element; `onExit` is
 * called on the ×, Escape or a tap on the last card's right side. → a function that takes the deck away.
 */
export function openDeck(slides, { draw, labels, icon, onExit, onSaved }) {
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);
  const root = document.createElement('div');
  root.className = 'wd';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  const stage = document.createElement('div');
  stage.className = 'wd-stage';
  const bars = document.createElement('div');
  bars.className = 'wd-bars';
  bars.append(...slides.map(() => document.createElement('span')));
  const button = (cls, label, name, onclick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `wd-btn ${cls}`;
    b.setAttribute('aria-label', label);
    b.title = label;
    b.append(icon(name));
    b.addEventListener('click', (e) => { e.stopPropagation(); onclick(); });
    return b;
  };
  const tools = document.createElement('div');
  tools.className = 'wd-tools';
  const wait = document.createElement('div');
  wait.className = 'wd-wait';
  wait.textContent = '…';
  stage.append(wait, bars, tools);
  root.append(stage);
  document.body.append(root);
  requestAnimationFrame(() => root.classList.add('on'));

  const drawn = new Map();
  const canvasOf = (i) => { if (!drawn.has(i)) drawn.set(i, draw(i)); return drawn.get(i); };
  let at = 0, alive = true;

  const fileOf = async (i) => {
    const canvas = await canvasOf(i);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    return blob && new File([blob], labels.name(i), { type: 'image/png' });
  };
  const save = async () => {
    const file = await fileOf(at);
    if (!file) return;
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    onSaved?.(file.name);
  };
  const share = async () => {
    const file = await fileOf(at);
    if (!file) return;
    try { await navigator.share({ files: [file], title: file.name }); } catch { /* cancelled */ }
  };
  const canShare = (() => { try { return !!navigator.canShare?.({ files: [new File([''], 'x.png', { type: 'image/png' })] }); } catch { return false; } })();
  // Top right: save, share (where the device can share a picture), close.
  tools.append(button('', labels.save, 'download', save), ...(canShare ? [button('', labels.share, 'share', share)] : []), button('wd-close', labels.close, 'x', () => onExit()));

  async function show(i) {
    at = Math.max(0, Math.min(slides.length - 1, i));
    [...bars.children].forEach((bar, k) => bar.classList.toggle('seen', k <= at));
    const mine = at;
    const canvas = await canvasOf(mine);
    if (!alive || mine !== at) return;
    stage.querySelector('canvas')?.remove();
    stage.prepend(canvas);
    wait.hidden = true;
    canvas.setAttribute('aria-label', labels.alt?.(mine) || '');
    if (mine + 1 < slides.length) canvasOf(mine + 1);   // the next one ready before it is asked for
  }
  const next = () => (at + 1 < slides.length ? show(at + 1) : null);
  const prev = () => show(at - 1);

  // A tap on the left third goes back, anywhere else on; a swipe left or right does the same.
  let x0 = null, y0 = null;
  root.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; });
  root.addEventListener('pointerup', (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { (dx < 0 ? next : prev)(); return; }
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) return;
    const box = stage.getBoundingClientRect();
    (e.clientX < box.left + box.width / 3 ? prev : next)();
  });
  const keys = (e) => {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onExit(); }
  };
  document.addEventListener('keydown', keys, true);

  show(0);
  return () => {
    if (!alive) return;
    alive = false;
    document.removeEventListener('keydown', keys, true);
    root.classList.remove('on');
    setTimeout(() => { root.remove(); style.remove(); }, 300);
  };
}
