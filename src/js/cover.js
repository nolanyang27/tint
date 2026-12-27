// Works out how large the cover must be. A glow or a chat bubble left beside the cover shows how
// long the secret is, so we look outward from the text until every trace of it has ended.
const CLEAN_ROWS = 3;   // this many untouched rows in a row mean the text has ended
const UP_DOWN = 16;     // how far to look above and below, in letter sizes
const GLOW_SIDE = 8;    // how far a glow is followed sideways
const SHAPE_SIDE = 5;   // edges this close on both sides belong to a shape wrapped around the text
const TALL = 5;         // a shape that ends this close above and below gets covered whole
const LAYOUT = 6;       // a slow change that runs on this far up or down is the page's background, not glow
const LETTERS = 0.85;   // from the middle of a line to beyond its tallest and lowest letters, in letter sizes
const TAIL = 4.2;       // a blurred line fades out within this many standard deviations
const RULE = 2.5;       // an upright line that runs this far past the middle isn't part of a letter
const FAINT = 3;        // a color this close to the page's is the last of a glow
const NEIGHBOR = 16;    // another line of text changes the page's color by at least this much
const CUT = 1.2;        // this much changing color along the cover's edge, in letter sizes, means it cuts through a line

// strict: every pixel counts, right for PNG. Otherwise allow for the speckle JPEG adds.
export function coverArea(picture, box, options) {
  const x = Math.floor(box.x), y = Math.floor(box.y), mark = { x, y, w: Math.ceil(box.x + box.w) - x, h: Math.ceil(box.y + box.h) - y };
  const { lines, from, to } = linesIn(picture, mark, options.lossy), H = picture.height;
  // Several lines in one box: cover each of them and everything between. The first and last lines decide how the cover ends.
  const parts = (lines.length > 1 ? lines : [mark]).map(line => coverLine(picture, line, lines.length > 1 ? { ...options, shape: "line" } : options)), seen = parts.filter(p => !p.blank);
  if (!seen.length) return parts[0];
  const first = seen[0], last = seen.at(-1), some = key => seen.some(p => p[key]);
  // Whatever the lines turn out to be, everything in the drawn box is covered, except a neighbor that only pokes into it.
  const ends = [Math.min(...seen.map(p => p.y)), Math.max(...seen.map(p => p.y + p.h))], top = Math.max(0, Math.min(ends[0], from)), bottom = Math.min(H, Math.max(ends[1], to));
  return { ...first, y: top, h: bottom - top, sure: first.sure && last.sure, framed: some("framed"), cut: first.cut || last.cut, shaped: some("shaped"), more: some("more") || top < ends[0] || bottom > ends[1], lines: lines.length };
}

// The lines of text a box was drawn around. One that only pokes into the box, with less than two fifths of its height
// inside, is a neighbor and is left out. Rows count by how much they change from left to right, which a rule or a plain background doesn't.
export function linesIn({ data, width: W, height: H }, mark, lossy) {
  const x0 = Math.max(0, mark.x), x1 = Math.min(W, mark.x + mark.w), y0 = Math.max(0, mark.y), y1 = Math.min(H, mark.y + mark.h), tall = y1 - y0;
  const none = { lines: [], from: y0, to: y1 };
  if (x1 - x0 < 8 || tall < 8) return none;
  // Compared 5, 15 and 40 pixels apart, so a soft blur counts nearly as much as sharp text beside it.
  const from = Math.max(0, y0 - tall), rows = [], apart = 5, least = lossy ? 6 : 2;
  for (let y = from; y < Math.min(H, y1 + tall); y++) {
    let s = 0;
    for (let x = x0 + apart; x < x1; x++) {
      const i = 4 * (y * W + x); let d = 0;
      for (const n of [apart, 3 * apart, 8 * apart]) if (x - n >= x0) { const j = i - 4 * n; d = Math.max(d, Math.abs(data[i] - data[j]), Math.abs(data[i + 1] - data[j + 1]), Math.abs(data[i + 2] - data[j + 2])); }
      if (d > least) s += d;
    }
    rows.push(s);
  }
  const inside = rows.slice(y0 - from, y1 - from), base = Math.min(...rows.slice(Math.max(0, y0 - from - (tall >> 1)), y1 - from + (tall >> 1))), most = Math.max(...inside) - base;
  if (most <= 0) return none;
  const level = base + Math.max(lossy ? 40 : 10, (lossy ? 0.004 : 0) * most), bands = [];
  rows.forEach((s, i) => { if (s <= level) return; const b = bands.at(-1); if (b && i === b.end) { b.end++; b.peak = Math.max(b.peak, s); } else bands.push({ start: i, end: i + 1, peak: s }); });
  // The glow or speckle of two lines can touch. Part them at the lowest row between two peaks.
  for (let i = 0; i < bands.length; i++) {
    const { start, end } = bands[i], up = [], down = []; let best = null;
    for (let y = start, m = 0; y < end; y++) up.push(m = Math.max(m, rows[y]));
    for (let y = end - 1, m = 0; y >= start; y--) down[y - start] = m = Math.max(m, rows[y]);
    for (let y = start + 5; y < end - 5; y++) { const side = Math.min(up[y - start], down[y - start]) - base, share = (rows[y] - base) / side; if (share < 0.4 && (!best || share < best.share)) best = { y, share }; }
    if (best) bands.splice(i--, 1, { start, end: best.y, peak: up[best.y - start] }, { start: best.y, end, peak: down[best.y - start] });
  }
  // The dots of an "i" or a comma can stand apart from their line. Put pieces that are close together back into one.
  for (let i = bands.length - 1; i > 0; i--) {
    const a = bands[i - 1], b = bands[i], [small, big] = a.end - a.start < b.end - b.start ? [a, b] : [b, a], tall = big.end - big.start;
    if (b.start - a.end < 0.25 * tall && small.end - small.start < 0.4 * tall && small.peak < big.peak) { a.end = b.end; a.peak = Math.max(a.peak, b.peak); bands.splice(i, 1); }
  }
  const placed = bands.map(b => ({ start: b.start + from, end: b.end + from, faint: b.peak - base <= Math.max(lossy ? 100 : 20, (lossy ? 0.01 : 0) * most) })).map(b => { const part = Math.min(b.end, y1) - Math.max(b.start, y0); return { ...b, inside: part >= 0.4 * Math.min(tall, b.end - b.start) }; });
  const kept = placed.filter(b => b.inside && !b.faint && b.end - b.start >= 4), poke = placed.filter(b => !b.inside);
  const room = lossy ? 8 : CLEAN_ROWS, own = placed.filter(b => b.inside);
  const all = { from: Math.min(...own.map(b => b.start - room), Math.max(y0, ...poke.filter(b => b.start < y0 && b.end > y0).map(b => b.end))), to: Math.max(...own.map(b => b.end + room), Math.min(y1, ...poke.filter(b => b.start < y1 && b.end > y1).map(b => b.start))) };
  if (kept.length < 2) return { ...all, lines: kept.map(() => mark) };
  // One box size for all of them, from how far apart they are, so it doesn't follow the letters.
  const middle = b => (b.start + b.end) / 2, pitch = Math.min(...kept.slice(1).map((b, i) => middle(b) - middle(kept[i]))), h = Math.round(Math.min(pitch, 1.4 * Math.max(...kept.map(b => b.end - b.start))));
  return { ...all, lines: kept.map(b => ({ x: mark.x, y: Math.round(middle(b) - h / 2), w: mark.w, h })) };
}

function coverLine(picture, mark, options) {
  // In a JPEG every pixel near the text is a little off. Counting those would make the cover far too tall.
  // Only the exact look may call a box empty.
  const look = strict => measure(picture, mark, options, strict, strict && dithered(picture, mark)), first = look(!options.lossy);
  if (options.lossy ? !first.blank : first.sure) return first;
  return look(!!options.lossy);
}

// Browsers draw gradients with a fine pattern of pixels one step lighter and darker. A blur never goes up and down like that.
function dithered({ data, width: W, height: H }, mark) {
  let turns = 0, seen = 0;
  for (let y = Math.max(0, mark.y - 2 * mark.h); y < Math.min(H, mark.y + 3 * mark.h); y++) for (let x = 1; x < W - 1; x++) for (let k = 0; k < 3; k++) {
    const i = 4 * (y * W + x) + k, a = data[i] - data[i - 4], b = data[i + 4] - data[i];
    seen++; if (Math.abs(a) === 1 && a === -b) turns++;
  }
  return turns > 0.03 * seen;
}

function measure({ data, width: W, height: H }, drawn, { shape, widthEm, heightEm }, strict, dither) {
  const mark = { ...drawn }, em = mark.h / 1.5, y0 = mark.y, y1 = mark.y + mark.h, noise = strict ? dither ? 1 : 0 : 2, still = strict ? dither ? 2 : 0 : 4;
  const px = (x, y, k) => data[4 * (y * W + x) + k], within = y => y >= 0 && y < H;
  const apart = (x, y, c) => Math.max(Math.abs(px(x, y, 0) - c[0]), Math.abs(px(x, y, 1) - c[1]), Math.abs(px(x, y, 2) - c[2]));
  const color = (from, to, y) => [0, 1, 2].map(k => { let s = 0; for (let x = from; x < to; x++) s += px(x, y, k); return s / (to - from); });

  // A loose box can take in the side of a table's cell. Leave out the line and what's beyond it, if nothing is there.
  for (const step of [1, -1]) {
    const start = step > 0 ? mark.x : mark.x + mark.w - 1, past = strict ? 2 : 8;
    let line = null;
    for (let n = 0; n < mark.w / 3; n++) {
      const u = start + n * step; let jumps = 0;
      if (u < 0 || u + step < 0 || u >= W || u + step >= W) continue;
      for (let y = Math.max(0, y0 - em); y < Math.min(H, y1 + em); y++) jumps += apart(u + step, y | 0, [0, 1, 2].map(k => px(u, y | 0, k))) > (strict ? 4 : 10);
      if (jumps > 0.8 * (mark.h + 2 * em)) line = n;       // no letter is that tall and straight
    }
    if (line === null) continue;
    let flat = true;
    for (let y = Math.max(0, y0); y < Math.min(H, y1) && flat; y++) { const c = [0, 1, 2].map(k => px(start, y, k)); for (let n = 0; n < line - past; n++) if (apart(start + n * step, y, c) > 2 * noise) { flat = false; break; } }
    if (!flat) continue;
    mark.w -= line + past; if (step > 0) mark.x += line + past;
  }

  // Start from the marked row nearest the middle that has something on it. The middle itself can be empty.
  const varies = y => { const c = [0, 1, 2].map(k => px(mark.x, y, k)); for (let x = mark.x + 1; x < mark.x + mark.w; x++) if (apart(x, y, c) > 2 * noise) return true; return false; };
  const middle = (() => {
    const m = Math.round((y0 + y1) / 2);
    for (let n = 0; n <= mark.h; n++) for (const y of [m - n, m + n]) if (y >= y0 && y < y1 && within(y) && varies(y)) return y;
    // A very strong blur looks flat inside a small box, but the page changes on nearly every side of it.
    const patch = (cx, cy) => { const a = Math.max(0, Math.round(cx - em / 2)), b = Math.min(W, Math.round(cx + em / 2)); return within(cy) && b > a ? color(a, b, cy) : null; };
    const cx = mark.x + mark.w / 2, here = patch(cx, m), far = 3 * em, around = [[mark.x - far, m], [mark.x + mark.w + far, m], [cx, Math.round(y0 - far)], [cx, Math.round(y1 + far)]];
    return here && around.filter(([u, v]) => { const c = patch(u, v); return c && c.some((s, k) => Math.abs(s - here[k]) > 0.6); }).length >= 3 ? m : null;
  })();
  if (middle === null) return { x: mark.x, y: mark.y, w: mark.w, h: mark.h, sure: true, blank: true };

  // Walk sideways from the text along one row. A soft fade is glow. A sudden change is some shape's edge.
  function side(x, step, y, c) {
    const far = Math.round(GLOW_SIDE * em), half = Math.max(4, Math.round(em / 2));
    let sum = [0, 0, 0], n = 0, edge = {};
    for (let i = 0; i < far && x >= 0 && x < W; i++, x += step) {
      const d = apart(x, y, c);
      if (d > noise) {
        let ahead = d;
        for (let j = 1; j <= 4; j++) if (x + j * step >= 0 && x + j * step < W) ahead = Math.max(ahead, apart(x + j * step, y, c));
        if (ahead > (strict ? 4 : 10)) {      // note the first edge, step past it and keep looking for glow behind it
          edge = "edge" in edge ? edge : { edge: i, x };
          const past = strict ? 5 : 12; i += past; x += past * step;   // a JPEG's speckle fills 8-pixel blocks
          if (x < 0 || x >= W) break;
          c = [0, 1, 2].map(k => px(x, y, k)); sum = [0, 0, 0]; n = 0; continue;
        }
        if (strict) return { ...edge, glow: x };
      }
      for (let k = 0; k < 3; k++) sum[k] += px(x, y, k);
      if (++n === half) { if (sum.some((s, k) => Math.abs(s / n - c[k]) > 0.8)) return { ...edge, glow: x }; sum = [0, 0, 0]; n = 0; }
    }
    return edge;
  }
  // Does the same change sit in the same place well beyond this row? Then it's page layout.
  function runsOn(x, y, step, size = em) {
    const a = Math.max(0, x - Math.round(em / 4)), b = Math.min(W, x + Math.round(em / 4) + 1), here = strict ? null : color(a, b, y);
    for (const d of [0.5, 1, 2, 3, 4, 5, LAYOUT]) {
      const v = Math.round(y + step * d * size);
      if (!within(v)) return d > 1;
      if (!strict && color(a, b, v).some((s, k) => Math.abs(s - here[k]) > 0.6)) return false;
      for (let i = -2; i <= 2; i++) if (x + i >= 0 && x + i < W && apart(x + i, v, [0, 1, 2].map(k => px(x + i, y, k))) > noise) return false;
    }
    return true;
  }
  // Follow an edge up or down to where it ends. A table's line picks up again after another line crosses it.
  function edgeEnd(x, sideways, y, step) {
    const contrast = v => { let most = 0; if (x - 2 * sideways < 0 || x - 2 * sideways >= W) return 0; const c = [0, 1, 2].map(k => px(x - 2 * sideways, v, k)); for (let i = -1; i <= 4; i++) { const u = x + i * sideways; if (u >= 0 && u < W) most = Math.max(most, apart(u, v, c)); } return most; };
    const enough = contrast(y) / 2, allowed = Math.max(3, 0.25 * em);
    let last = y, crossed = false, stripe = 0;
    // A thin, even stripe on both sides of the edge is a line crossing it, even if it's see-through.
    const across = v => [-1, 1].every(s => { const a = x + s * 6, b = x + s * 9; return a >= 0 && b >= 0 && a < W && b < W && apart(a, v, [0, 1, 2].map(k => px(a, y, k))) > 4 && apart(b, v, [0, 1, 2].map(k => px(a, v, k))) <= noise; });
    for (let v = y; within(v) && Math.abs(v - last) <= allowed; v += step) if (contrast(v) >= enough) {
      if (across(v)) stripe++; else { crossed ||= stripe > 0 && stripe <= Math.max(3, 0.15 * em); stripe = 0; }
      crossed ||= Math.abs(v - last) > 1; last = v;
    }
    return { away: Math.abs(last - middle), crossed, off: !within(last + step) };
  }
  // A soft change right behind an edge that stays the same for most of the edge's length is the shadow of a card.
  function shadow({ edge, x, glow }, sideways, y, step) {
    if (edge === undefined) return false;
    const long = Math.abs(middle + step * edgeEnd(x, sideways, y, step).away - y);
    if (long < 2 * em) return false;
    for (const part of [0.15, 0.3, 0.45, 0.6]) { const v = y + step * Math.round(part * long); if (within(v) && apart(glow, v, [0, 1, 2].map(k => px(glow, y, k))) > noise + (strict ? 0 : 1)) return false; }
    return true;
  }
  // JPEG speckle jumps up and down. A faint, steady rise and fall is still glow.
  function smooth(y) {
    let turns = 0, last = 0, low = 255, high = 0;
    for (let x = from + 1; x < to; x++) { const v = px(x, y, 1), d = Math.sign(v - px(x - 1, y, 1)); low = Math.min(low, v); high = Math.max(high, v); if (d) { if (d === -last) turns++; last = d; } }
    return high > low && turns < 4;
  }
  let from = Math.max(0, mark.x), to = Math.min(W, mark.x + mark.w), wrapped = false, shaped = false, settled = false;
  function clean(y, step) {
    if (!within(y)) return true;
    const c = color(from, to, y);
    for (let x = from; x < to; x++) if (apart(x, y, c) > noise + 0.01) return false;
    if (!strict && smooth(y)) return false;
    const l = side(from - 1, -1, y, c), r = side(to, 1, y, c);
    for (const [s, sideways] of [[l, -1], [r, 1]]) if ("glow" in s && !runsOn(s.glow, y, step) && !shadow(s, sideways, y, step)) return false;
    if (settled && hugs(l, r, y)) {
      if ([[l.x, -1], [r.x, 1]].some(([x, s]) => { const e = edgeEnd(x, s, y, step); return !e.off && !e.crossed && e.away <= TALL * em; })) { wrapped = shaped = true; return false; }
    }
    return true;
  }
  // Are both sides of a shape close to the text? Then its width shows how long the text is. It doesn't in a card that
  // holds other lines too and leaves clearly more room on one side: something else sets that card's width.
  function hugs(l, r, y) {
    if (!(l.edge < SHAPE_SIDE * em && r.edge < SHAPE_SIDE * em)) return false;
    if (Math.abs(l.edge - r.edge) <= em) return true;
    const a = l.x + 6, b = r.x - 6;
    return ![-1, 1].some(step => {
      const last = middle + step * Math.min(edgeEnd(l.x, -1, y, step).away, edgeEnd(r.x, 1, y, step).away);
      for (let v = middle, clear = 0; within(v) && (last - v) * step > 6; v += step) {
        const c = [0, 1, 2].map(k => px(a, v, k)); let ink = 0;
        for (let x = a; x < b; x++) if (apart(x, v, c) > NEIGHBOR) ink++;
        if (ink > 3 && clear >= CLEAN_ROWS) return true;
        clear = ink ? 0 : clear + 1;
      }
      return false;
    });
  }
  const sureOf = {}; let seen = 0;                // seen: clean rows that are really in the picture
  function end(step) {                            // first clean row going up or down from the middle of the text
    for (let n = 1, run = 0; n <= UP_DOWN * em + CLEAN_ROWS; n++) {
      run = clean(middle + step * n, step) ? (seen += within(middle + step * n), run + 1) : 0;
      if (run === CLEAN_ROWS) { sureOf[step] = true; return n - CLEAN_ROWS; }
    }
    sureOf[step] = false;
    return UP_DOWN * em;
  }
  // The text's true width: columns that differ from the clean rows above and below and from the row's
  // usual color (a table line or a gradient), until a gap wider than a word space.
  const usual = [];
  const rowColor = y => usual[y] ??= (() => {
    const seen = new Map(); let best = 0, most = 0;
    for (let x = 0; x < W; x++) { const v = px(x, y, 0) << 16 | px(x, y, 1) << 8 | px(x, y, 2), n = (seen.get(v) || 0) + 1; seen.set(v, n); if (n > most) { most = n; best = v; } }
    return [best >> 16, best >> 8 & 255, best & 255];
  })();
  let up, down;
  const inked = x => {
    const a = Math.max(0, middle - up), b = Math.min(H - 1, middle + down), top = [0, 1, 2].map(k => px(x, a, k)), low = [0, 1, 2].map(k => px(x, b, k));
    for (let y = a; y <= b; y++) if (apart(x, y, top) > noise && apart(x, y, low) > noise && apart(x, y, rowColor(y)) > noise) return true;
    return false;
  };
  // The side of a card or an upright table line jumps at the same place in the clean rows above and below. Stop there:
  // "side" looks for glow beyond it.
  const upright = (x, step) => x >= 0 && x < W && x + step >= 0 && x + step < W && [Math.max(0, middle - up - 1), Math.min(H - 1, middle + down + 1)].every(y => apart(x + step, y, [0, 1, 2].map(k => px(x, y, k))) > (strict ? 4 : 10));
  const follow = (x, step, gap) => {
    let edge = x, empty = 0;
    const wall = i => { for (let n = 0; n < (strict ? 1 : 8); n++) if (upright(i + n * step, step)) return true; return false; };   // a JPEG's speckle starts up to 8 pixels before the line
    for (let i = x; i >= 0 && i < W && empty <= gap && !wall(i); i += step) inked(i) ? (edge = i, empty = 0) : empty++;
    return edge;
  };
  for (let pass = 0; pass < 2; pass++) {
    up = end(-1); down = end(1);
    settled = true;                               // from here on the text's own ends are known, not just the drawn box
    from = Math.min(from, follow(from, -1, 1.2 * em)); to = Math.max(to, follow(to - 1, 1, 1.2 * em) + 1);
  }
  seen = 0; up = end(-1); down = end(1);
  const sure = sureOf[-1] && sureOf[1] && seen > 0;

  // Height. How soft the text is doesn't depend on how long it is, so size the cover from the softness,
  // in steps that double, and leave room for low-hanging letters whether there are any or not.
  const least = heightEm * em / 2 + (strict ? 0 : 16);
  let ink = 0, mean = 0, spread = 0;
  if (sure) {
    const a = Math.max(0, middle - up), b = Math.min(H - 1, middle + down), rows = [];
    for (let y = a; y <= b; y++) { let s = 0; for (let x = mark.x; x < mark.x + mark.w; x++) s += apart(x, y, [0, 1, 2].map(k => px(x, y - a < b - y ? a : b, k))); rows.push(s); ink += s; mean += s * y; }
    if (ink) { mean /= ink; rows.forEach((s, i) => { spread += s * (a + i - mean) ** 2; }); spread = Math.sqrt(spread / ink); }
  }
  // The glow is counted from where the ink gets strong, so tall and hanging letters don't change the size.
  const fade = step => {
    const own = step < 0 ? up : down, first = Math.min(H - 1, Math.max(0, middle + step * own)), peaks = [];
    for (let n = 0; n <= own && within(middle + step * n); n++) { let most = 0; for (let u = mark.x; u < mark.x + mark.w; u++) most = Math.max(most, apart(u, middle + step * n, [0, 1, 2].map(k => px(u, first, k)))); peaks.push(most); }
    const half = Math.max(...peaks) / 2;
    return own - peaks.findLastIndex(v => v >= half);
  };
  const need = Math.max(up + 1, down + 1, wrapped ? 0 : Math.max(LETTERS * em + Math.max(fade(-1), fade(1)), TAIL * spread)) + (strict ? 0 : 10);   // JPEG speckle stays inside 8-pixel blocks
  let reach = least; if (sure) while (reach < need) reach *= 2;   // on a photo there is no end to find, so keep the usual size
  let top = Math.max(0, Math.floor(middle - reach)), bottom = Math.min(H, Math.ceil(middle + reach));

  let x = 0, w = W;
  const size = Math.max(em, (up + down) / 1.5);   // a thin box makes the letters look smaller than they are
  const changing = (y, step) => {                  // columns in this row that change color and aren't page layout
    if (!within(y)) return 0;
    const near = Math.round(em / 4); let sum = 0, done = x;
    for (let u = x; u < x + w - 1; u++) if (apart(u + 1, y, [0, 1, 2].map(k => px(u, y, k))) > (strict ? still : 8) && !runsOn(u, y, step, size)) { const a = Math.max(done, u - near), b = Math.min(x + w, u + near + 1); sum += Math.max(0, b - a); done = Math.max(done, b); }
    return Math.max(sum, uneven(y, step));
  };
  const busy = (y, step) => changing(y, step) > CUT * em;
  // Coarse blocks and soft JPEG lines change color too rarely or too gently for that. Look for stretches that stand
  // out from the row and aren't one flat color, as the side of a card or a button would be.
  function uneven(y, step) {
    const slack = still, usual = rowColor(y); let total = 0;
    for (let u = x; u < x + w; u++) {
      if (apart(u, y, usual) <= slack) continue;
      const a = u; while (u < x + w && apart(u, y, usual) > slack) u++;
      if (u - a < 8) continue;
      const c = [0, 1, 2].map(k => px(a + 3, y, k)); let flat = true, loose = 0;
      for (let v = a + 3; v < u - 3; v++) if (apart(v, y, c) > slack) { flat = false; break; }
      if (!flat) for (let v = a; v < u; v++) if (!runsOn(v, y, step, size)) loose++;
      total += loose;
    }
    return total;
  }
  // Page text sits close together. If a clean gap parts the marked text from its neighbor, stop just short of the
  // neighbor: where that is depends on the neighbor alone, so it says nothing about the secret.
  const parted = {}, ends = {};                              // sides that end in such a gap
  const edge = step => {
    parted[step] = false;
    const far = Math.ceil(reach), slack = strict ? still : 8;
    // Something else on the same line may reach further up or down than the marked text. Start past that too.
    const known = []; let last = x;               // where each upright edge ends, and the column that failed in the row before
    const content = (u, y) => {                    // does this column change color, and not as the side of something upright?
      if (known[u] >= step * y || apart(u + 1, y, [0, 1, 2].map(k => px(u, y, k))) <= slack || runsOn(u, y, step, size)) return false;
      const ends = [edgeEnd(u, 1, y, step), edgeEnd(u + 1, -1, y, step)].filter(q => q.crossed || q.off || q.away > RULE * size);
      if (ends.length) known[u] = step * middle + Math.max(...ends.map(q => q.away)) - 1;
      return !ends.length;
    };
    const quiet = y => {
      if (content(last, y)) return false;
      for (let u = x; u < x + w - 1; u++) if (content(u, y)) { last = u; return false; }
      return strict || uneven(y, step) <= 0.6 * size;
    };
    let own = step < 0 ? up : down;
    while (own < far + TALL * size && within(middle + step * (own + 1)) && !quiet(middle + step * (own + 1))) own++;
    const first = middle + step * (own + 1);
    if (!within(first) || !quiet(first)) return far;
    const most = Math.max(far, own + CLEAN_ROWS);
    ends[step] = first;
    const patchy = uneven(first, step) + 0.6 * size;
    // A row differs from the first clean one when some column changes color in one and not in the other. The upright
    // lines of a table are in both.
    const differs = y => {
      for (let u = x; u < x + w - 1; u++) for (let k = 0; k < 3; k++) if (Math.abs(px(u + 1, y, k) - px(u, y, k) - px(u + 1, first, k) + px(u, first, k)) > slack) return true;
      return !strict && uneven(y, step) > patchy;
    };
    const strongest = y => { let most = 0; for (let u = x; u < x + w; u++) for (let k = 0; k < 3; k++) most = Math.max(most, Math.abs(px(u, y, k) - px(u, first, k))); return most; };
    // On a thin line of another color, the last of the glow can show where it no longer shows on the page.
    // JPEG speckle does the same, but it starts and stops many times along the line.
    const glows = y => { const line = rowColor(y), page = rowColor(first); let starts = 0, on = false; for (let u = x; u < x + w; u++) if (apart(u, first, page) <= noise) { const d = apart(u, y, line), was = on; on = d > 0 && d <= FAINT; if (on && !was) starts++; } return starts > 0 && (strict && !dither || starts <= 2); };
    for (let n = own + 2, last = own; n <= most + CLEAN_ROWS && within(middle + step * n); n++) {
      if (!differs(middle + step * n)) continue;
      let m = n, peak = 0, faint = false;         // the rows that differ, up to the next clean gap or a few letters
      for (let v = n; v <= n + 3 * size && v - m <= CLEAN_ROWS && within(middle + step * v); v++) if (differs(middle + step * v)) { m = v; peak = Math.max(peak, strongest(middle + step * v)); faint ||= glows(middle + step * v); }
      const thin = m - n < 2 + 0.15 * em;
      const close = n <= last + Math.max(CLEAN_ROWS, strict ? 0 : 0.4 * spread);   // in a JPEG a narrow gap can hide the faintest glow
      if (peak < NEIGHBOR || thin && (faint || close)) { last = n = m; continue; }   // the marked text's own speckle or glow, or a line right beside it
      if (close) return most;
      if (strict) { parted[step] = true; return Math.min(most, n - 1); }
      // A JPEG hides where the neighbor's own glow begins, so leave it some room. The edge sits on the 8-pixel grid
      // of the JPEG, or its place would change a little with every secret.
      let begins = n; while (begins > last + CLEAN_ROWS && strongest(middle + step * (begins - 1)) > FAINT) begins--;
      const grid = v => step < 0 ? middle - 8 * Math.ceil((middle - v) / 8) : 8 * Math.floor((middle + v + 1) / 8) - 1 - middle;
      const safe = last + CLEAN_ROWS + 0.35 * spread, at = [begins - 1 - 0.35 * em, n - 1].map(grid).find(v => v >= safe);
      if (at === undefined && thin) { last = n = m; continue; }        // no room before a table's line, so take it in and stop beyond it
      if (at === undefined) return most;
      parted[step] = true;
      return Math.min(most, at);
    }
    return most;
  };
  const outside = step => step < 0 ? (parted[-1] ? ends[-1] : top - 1) : (parted[1] ? ends[1] : bottom);   // the clean row next to the text or the cover
  const fit = () => { if (sure) { top = Math.max(0, middle - edge(-1)); bottom = Math.min(H, middle + edge(1) + 1); } };

  // A box of one size still moves with text that is centered or lined up on the right, and its place then shows the
  // length. Look for at least two other lines that start where this one does. Without them, only the whole line is safe.
  function startsLikeOthers() {
    const strong = (x, y) => x >= 0 && x < W && apart(x, y, rowColor(y)) > NEIGHBOR;
    const a = Math.max(0, middle - Math.round(em / 2)), b = Math.min(H, middle + Math.round(em / 2));
    const column = x => { let s = 0; for (let y = a; y < b; y++) s += apart(x, y, rowColor(y)); return s; };
    const ink = []; for (let x = from; x < to; x++) ink.push(column(x));
    const half = [...ink].sort((p, q) => q - p)[ink.length >> 2] * 0.4;
    let left = from + ink.findIndex(v => v >= half); const right = from + ink.findLastIndex(v => v >= half);
    // With a label on the left, the label is what has to line up.
    for (let x = from - 1, gap = 0; x >= 0 && gap < 2 * em; x--) { let any = false; for (let y = a; y < b && !any; y++) any = strong(x, y); if (any) { left = x; gap = 0; } else gap++; }
    const near = 0.25 * em + 0.3 * spread, clear = 0.4 * em, tall = Math.round(0.35 * em);
    const at = (x, y, step) => {                  // does something start here, with clear page before it?
      const page = near + (step > 0 ? 1.5 * em : clear);    // a word inside a longer line doesn't count as a start
      for (let u = near; u <= page; u++) for (const v of step > 0 ? [y, y - tall, y + tall] : [y]) if (v >= 0 && v < H && strong(Math.round(x - step * u), v)) return false;
      for (let u = -near; u <= near; u++) if (strong(Math.round(x + step * u), y)) return true;
      return false;
    };
    let starts = 0, ends = 0, l = 0, r = 0, none = 0;
    for (let y = 0; y <= H; y++) {
      const own = y >= top && y < bottom, p = y < H && !own && at(left, y, 1), q = y < H && !own && at(right, y, -1);
      if (p || q) { l += p; r += q; none = 0; continue; }
      if (++none < 3 && y < H) continue;
      const some = 0.25 * em; if (l > some && r <= some) starts++; if (r > some && l <= some) ends++;
      l = r = 0;
    }
    return starts > Math.max(1, 2 * ends);
  }

  let loose = false;
  if (shape === "box" && !wrapped) {
    const cut = inked(Math.max(0, mark.x)), first = cut ? follow(mark.x, -1, 0.2 * em) : mark.x;
    let gap = 0; while (gap < 2 * em && first - gap - 1 >= 0 && !inked(first - gap - 1)) gap++;
    const room = strict ? 0 : 0.9 * spread + 4;      // a JPEG hides the last of the glow, so leave room for it
    const near = gap < 2 * em, half = em / 2 * 2 ** Math.max(0, Math.ceil(Math.log2(room / (em / 2) || 1)));       // a label sits close by: stop midway. Otherwise line up on a grid.
    const start = Math.max(0, near ? first - Math.floor(Math.min(gap / 2, half)) : Math.floor(Math.floor((first - half) / half) * half)), wide = Math.round(widthEm * em), stop = Math.min(W, start + wide);
    x = start; w = stop - start; fit();
    let spill = to > stop || near && gap / 2 < room;                          // otherwise only the whole line hides it
    for (let y = top; y < bottom && !spill; y++) spill = [[near && gap < em ? -1 : start - 1, -1], [stop, 1]].some(([x, s]) => x >= 0 && x < W && side(x, s, y, [0, 1, 2].map(k => px(x, y, k))).glow !== undefined);
    // Something with a hard edge, such as a pixelated block, may run on past the cover's side.
    const above = Math.max(0, outside(-1)), below = Math.min(H - 1, outside(1)), slack = still;
    const touched = u => {
      const a = [0, 1, 2].map(k => px(u, above, k)), b = [0, 1, 2].map(k => px(u, below, k)); let rows = 0;
      for (let y = top; y < bottom; y++) if (apart(u, y, a) > slack && apart(u, y, b) > slack && apart(u, y, rowColor(y)) > slack && ++rows > 3) return true;
      return false;
    };
    spill ||= [start - 1, start, stop - 1, stop].some(u => u >= 0 && u < W && touched(u));
    loose = !spill && !startsLikeOthers();
    if (spill || loose) { x = 0; w = W; fit(); }
  } else fit();

  // A taller shape around the text, such as a long chat bubble, can still show its width.
  let framed = false;
  if (sure) for (const [y, step] of [[outside(-1), -1], [outside(1), 1]]) if (within(y)) {
    const c = color(from, to, y), l = side(from - 1, -1, y, c), r = side(to, 1, y, c);
    if (hugs(l, r, y)) framed ||= [[l.x, -1], [r.x, 1]].every(([x, s]) => { const e = edgeEnd(x, s, y, step); return !e.off && !e.crossed; });
  }

  // Where the two lines run together the cover must not end partway through the next one. Move its edge on to clear
  // ground, or say it couldn't.
  const onward = (y, step) => {                   // how many more rows to cover
    const some = Math.round(0.4 * em);
    for (let n = 0, run = 0; n <= TALL * size; n++) { run = busy(y + step * n, step) ? 0 : run + 1; if (run === n + 1 && run === CLEAN_ROWS) return 0; if (run === Math.max(CLEAN_ROWS, some)) return n + 1; }
    return null;
  };
  let cut = false;
  if (sure) {
    const both = () => [parted[-1] ? 0 : onward(top - 1, -1), parted[1] ? 0 : onward(bottom, 1)];
    let [a, b] = both();
    if ((a || b) && w < W) { x = 0; w = W; fit(); [a, b] = both(); }   // the next line may be longer than the box
    cut = a === null || b === null; top = Math.max(0, top - (a ?? 0)); bottom = Math.min(H, bottom + (b ?? 0));
  }
  // Did it take in other lines as well? Look for strong ink clear of the marked box.
  const strong = y => { let most = 0; const usual = rowColor(y); for (let u = x; u < x + w; u++) most = Math.max(most, apart(u, y, usual)); return most; };
  let peak = 0; for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) peak = Math.max(peak, strong(y));
  let more = 0; for (let y = top; y < bottom; y++) if ((y < y0 - 0.3 * em || y > y1 + 0.3 * em) && strong(y) > 0.7 * peak) more++;
  return { x, y: top, w, h: bottom - top, sure, framed, cut, shaped, loose, blank: false, grew: reach > least, more: more > 0.2 * em };
}
