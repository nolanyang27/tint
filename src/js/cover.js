// Works out how large the cover must be. Blur spreads past the letters, and a leftover glow
// shows how long the secret is, so the cover grows until the picture beside it is clean.
const STEADY = 1;      // two pixels this close in value count as the same
const CLEAN_ROWS = 3;  // this many untouched rows in a row mean the text has ended
const REACH = 5;       // how far to look above and below, in letter sizes

export function coverArea({ data, width: W, height: H }, mark, { shape, widthEm, heightEm }) {
  const em = mark.h / 1.5, x0 = mark.x, x1 = mark.x + mark.w, y0 = mark.y, y1 = mark.y + mark.h;
  const spread = (from, to, at) => {          // largest change in any color channel along a run of pixels
    let most = 0;
    for (let k = 0; k < 3; k++) {
      let lo = 255, hi = 0;
      for (let i = from; i < to; i++) { const v = data[at(i) + k]; if (v < lo) lo = v; if (v > hi) hi = v; }
      most = Math.max(most, hi - lo);
    }
    return most;
  };
  const inked = x => spread(y0, y1, y => 4 * (y * W + x)) > STEADY;
  // Follow the text sideways from the mark until there is a gap wider than any space between words.
  const follow = (x, step, gap) => {
    let edge = x, empty = 0;
    for (let i = x; i >= 0 && i < W && empty <= gap; i += step) inked(i) ? (edge = i, empty = 0) : empty++;
    return edge;
  };
  const right = follow(x1 - 1, 1, 1.2 * em) + 1, left = follow(x0, -1, 1.2 * em), pad = Math.ceil(0.2 * em);
  const from = Math.max(0, left - pad), to = Math.min(W, right + pad);
  const clean = y => y < 0 || y >= H || spread(from, to, x => 4 * (y * W + x)) <= STEADY;

  let sure = true;
  // The last trace of a wide glow is flat enough to look clean, so go a fifth further than it reached.
  const grow = (y, step) => {
    const first = y;
    for (let n = 0, run = 0; n <= REACH * em + CLEAN_ROWS; n++, y += step) {
      run = clean(y) ? run + 1 : 0;
      if (run === CLEAN_ROWS) return y + step * Math.ceil(0.2 * (Math.abs(y - first) + 1 - CLEAN_ROWS));
    }
    sure = false;
    return y;
  };
  // A short secret glows less far than a long one, so the cover only comes in a few heights, each double the last.
  const middle = (y0 + y1) / 2, least = heightEm * em / 2;
  const step = d => { let size = least; while (size < d) size *= 2; return size; };
  const reach = step(Math.max(middle - grow(y0 - 1, -1), grow(y1, 1) + 1 - middle));
  const top = Math.max(0, Math.floor(middle - reach)), bottom = Math.min(H, Math.ceil(middle + reach));

  let x = 0, w = W;
  if (shape === "box") {
    const start = Math.max(0, Math.round(Math.min(x0 - 0.75 * em, follow(x0, -1, 0.2 * em) - pad))), wide = Math.round(widthEm * em);
    if (right + pad <= start + wide) { x = start; w = Math.min(wide, W - start); }   // otherwise only the whole line hides it
  }
  return { x, y: top, w, h: bottom - top, sure, grew: bottom - top > heightEm * em + 2 };
}
