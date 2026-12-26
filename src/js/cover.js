// Works out how large the cover must be. A glow or a chat bubble left beside the cover shows how
// long the secret is, so we look outward from the text until every trace of it has ended.
const CLEAN_ROWS = 3;   // this many untouched rows in a row mean the text has ended
const UP_DOWN = 16;     // how far to look above and below, in letter sizes
const GLOW_SIDE = 8;    // how far a glow is followed sideways
const SHAPE_SIDE = 5;   // edges this close on both sides belong to a shape wrapped around the text
const TALL = 5;         // a shape that ends this close above and below gets covered whole
const LAYOUT = 6;       // a slow change that runs on this far up or down is the page's background, not glow
const TAIL = 4.2;       // a blurred line fades out within this many standard deviations
const CUT = 1.2;        // this much changing color along the cover's edge, in letter sizes, means it cuts through a line

// strict: every pixel counts, right for PNG. Otherwise allow for the speckle JPEG adds.
export function coverArea(picture, box, options) {
  const x = Math.floor(box.x), y = Math.floor(box.y), mark = { x, y, w: Math.ceil(box.x + box.w) - x, h: Math.ceil(box.y + box.h) - y };
  const exact = measure(picture, mark, options, true);
  return exact.sure ? exact : measure(picture, mark, options, false);
}

function measure({ data, width: W, height: H }, mark, { shape, widthEm, heightEm }, strict) {
  const em = mark.h / 1.5, y0 = mark.y, y1 = mark.y + mark.h, noise = strict ? 0 : 2;
  const px = (x, y, k) => data[4 * (y * W + x) + k], within = y => y >= 0 && y < H;
  const apart = (x, y, c) => Math.max(Math.abs(px(x, y, 0) - c[0]), Math.abs(px(x, y, 1) - c[1]), Math.abs(px(x, y, 2) - c[2]));
  const color = (from, to, y) => [0, 1, 2].map(k => { let s = 0; for (let x = from; x < to; x++) s += px(x, y, k); return s / (to - from); });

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
          i += 5; x += 5 * step; if (x < 0 || x >= W) break;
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
    let last = y, crossed = false;
    for (let v = y; within(v) && Math.abs(v - last) <= allowed; v += step) if (contrast(v) >= enough) { crossed ||= Math.abs(v - last) > 1; last = v; }
    return { away: Math.abs(last - middle), crossed, off: !within(last + step) };
  }
  // JPEG speckle jumps up and down. A faint, steady rise and fall is still glow.
  function smooth(y) {
    let turns = 0, last = 0, flat = true;
    for (let x = from + 1; x < to; x++) { const d = Math.sign(px(x, y, 1) - px(x - 1, y, 1)); if (d) { flat = false; if (d === -last) turns++; last = d; } }
    return !flat && turns < 4;
  }
  let from = Math.max(0, mark.x), to = Math.min(W, mark.x + mark.w), wrapped = false;
  function clean(y, step) {
    if (!within(y)) return true;
    const c = color(from, to, y);
    for (let x = from; x < to; x++) if (apart(x, y, c) > noise + 0.01) return false;
    if (!strict && smooth(y)) return false;
    const l = side(from - 1, -1, y, c), r = side(to, 1, y, c);
    for (const s of [l, r]) if ("glow" in s && !runsOn(s.glow, y, step)) return false;
    if (l.edge < SHAPE_SIDE * em && r.edge < SHAPE_SIDE * em) {
      if ([[l.x, -1], [r.x, 1]].some(([x, s]) => { const e = edgeEnd(x, s, y, step); return !e.off && !e.crossed && e.away <= TALL * em; })) { wrapped = true; return false; }
    }
    return true;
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
  const follow = (x, step, gap) => {
    let edge = x, empty = 0;
    for (let i = x; i >= 0 && i < W && empty <= gap; i += step) inked(i) ? (edge = i, empty = 0) : empty++;
    return edge;
  };
  for (let pass = 0; pass < 2; pass++) {
    up = end(-1); down = end(1);
    from = Math.min(from, follow(from, -1, 1.2 * em)); to = Math.max(to, follow(to - 1, 1, 1.2 * em) + 1);
  }
  seen = 0; up = end(-1); down = end(1);
  const sure = sureOf[-1] && sureOf[1] && seen > 0;

  // Height. How soft the text is doesn't depend on how long it is, so size the cover from the softness,
  // in steps that double, and leave room for low-hanging letters whether there are any or not.
  const least = heightEm * em / 2;
  let ink = 0, mean = 0, spread = 0;
  if (sure) {
    const a = Math.max(0, middle - up), b = Math.min(H - 1, middle + down), rows = [];
    for (let y = a; y <= b; y++) { let s = 0; for (let x = mark.x; x < mark.x + mark.w; x++) s += apart(x, y, [0, 1, 2].map(k => px(x, y - a < b - y ? a : b, k))); rows.push(s); ink += s; mean += s * y; }
    if (ink) { mean /= ink; rows.forEach((s, i) => { spread += s * (a + i - mean) ** 2; }); spread = Math.sqrt(spread / ink); }
  }
  const need = Math.max(up + 0.6 * em, down + 1, wrapped ? 0 : TAIL * spread) + (strict ? 0 : 10);   // JPEG speckle stays inside 8-pixel blocks
  let reach = least; if (sure) while (reach < need) reach *= 2;   // on a photo there is no end to find, so keep the usual size
  let top = Math.max(0, Math.floor(middle - reach)), bottom = Math.min(H, Math.ceil(middle + reach));

  // A taller shape around the text, such as a long chat bubble, can still show its width.
  let framed = false;
  if (sure) for (const [y, step] of [[top - 1, -1], [bottom, 1]]) if (within(y)) {
    const c = color(from, to, y), l = side(from - 1, -1, y, c), r = side(to, 1, y, c);
    if (l.edge < SHAPE_SIDE * em && r.edge < SHAPE_SIDE * em) framed ||= [[l.x, -1], [r.x, 1]].every(([x, s]) => { const e = edgeEnd(x, s, y, step); return !e.off && !e.crossed; });
  }

  let x = 0, w = W;
  if (shape === "box" && !wrapped) {
    const cut = inked(Math.max(0, mark.x)), first = cut ? follow(mark.x, -1, 0.2 * em) : mark.x;
    let gap = 0; while (gap < 2 * em && first - gap - 1 >= 0 && !inked(first - gap - 1)) gap++;
    const near = gap < 2 * em, half = em / 2;       // a label sits close by: stop midway. Otherwise line up on a grid.
    const start = Math.max(0, near ? first - Math.floor(Math.min(gap / 2, half)) : Math.floor(Math.floor((first - half) / half) * half)), wide = Math.round(widthEm * em), stop = Math.min(W, start + wide);
    let spill = to > stop;                          // otherwise only the whole line hides it
    for (let y = top; y < bottom && !spill; y++) spill = [[near && gap < em ? -1 : start - 1, -1], [stop, 1]].some(([x, s]) => x >= 0 && x < W && side(x, s, y, [0, 1, 2].map(k => px(x, y, k))).glow !== undefined);
    // Something with a hard edge, such as a pixelated block, may run on past the cover's side.
    const above = Math.max(0, top - 1), below = Math.min(H - 1, bottom), slack = strict ? 0 : 4;
    const touched = u => {
      const a = [0, 1, 2].map(k => px(u, above, k)), b = [0, 1, 2].map(k => px(u, below, k)); let rows = 0;
      for (let y = top; y < bottom; y++) if (apart(u, y, a) > slack && apart(u, y, b) > slack && apart(u, y, rowColor(y)) > slack && ++rows > 3) return true;
      return false;
    };
    spill ||= [start - 1, start, stop - 1, stop].some(u => u >= 0 && u < W && touched(u));
    if (!spill) { x = start; w = stop - start; }
  }

  // The cover must not end partway through the next line. Move its edge on to clear ground, or say it couldn't.
  const size = Math.max(em, (up + down) / 1.5);   // a thin box makes the letters look smaller than they are
  const busy = (y, step) => {
    if (!within(y)) return false;
    const near = Math.round(em / 4); let sum = 0, done = x;
    for (let u = x; u < x + w - 1; u++) if (apart(u + 1, y, [0, 1, 2].map(k => px(u, y, k))) > (strict ? 0 : 8) && !runsOn(u, y, step, size)) { const a = Math.max(done, u - near), b = Math.min(x + w, u + near + 1); sum += Math.max(0, b - a); done = Math.max(done, b); }
    return sum > CUT * em || uneven(y, step) > CUT * em;
  };
  // Coarse blocks and soft JPEG lines change color too rarely or too gently for that. Look for stretches that stand
  // out from the row and aren't one flat color, as the side of a card or a button would be.
  function uneven(y, step) {
    const slack = strict ? 0 : 4, usual = rowColor(y); let total = 0;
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
  const onward = (y, step) => {                   // how many more rows to cover
    const some = Math.round(0.4 * em);
    for (let n = 0, run = 0; n <= TALL * size; n++) { run = busy(y + step * n, step) ? 0 : run + 1; if (run === n + 1 && run === CLEAN_ROWS) return 0; if (run === Math.max(CLEAN_ROWS, some)) return n + 1; }
    return null;
  };
  let cut = false;
  if (sure) {
    let a = onward(top - 1, -1), b = onward(bottom, 1);
    if ((a || b) && w < W) { x = 0; w = W; a = onward(top - 1, -1); b = onward(bottom, 1); }   // the next line may be longer than the box
    cut = a === null || b === null; top = Math.max(0, top - (a ?? 0)); bottom = Math.min(H, bottom + (b ?? 0));
  }
  return { x, y: top, w, h: bottom - top, sure, framed, cut, blank: false, grew: reach > least };
}
