/*
 * Your year in books, shown (docs/plans/year-wrapped-plan.md): the deck of slides that wrapped.js
 * makes, drawn one by one on a canvas at 1080 × 1920 (9:16, a phone's screen) and shown full
 * screen, a tap or a swipe from one to the next. Drawn on the device and kept nowhere; each
 * card can be saved as a picture or shared. Only loaded when asked for, as screensaver.js is.
 *
 * The look is the app's own: its deep dark colours, Fraunces large, Instrument Sans for the text,
 * the real covers. A cover that can't be had (another site that doesn't allow it, or none) is a
 * tile with its title, so a card can always be saved.
 */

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
    if (slide.kind === 'close') {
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
