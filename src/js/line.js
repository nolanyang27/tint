// Finds the line of text a box was drawn around, and cuts it the way the reader expects:
// 1.5 font sizes tall, baseline 1.10 down, 0.75 of clear space at each side.
// People draw boxes tight or loose, so the size comes from the ink itself and not from the box.
const RATIOS = [0.8, 0.92, 1.06, 1.22, 1.4, 1.6, 1.84];   // height of the ink, glow included, over font size
const CAP_MIDDLE = 0.36;   // capitals and digits are centered this far above the baseline
const SHARP = 2.5;         // a step this many times steeper than the blurred text's own belongs to something else

// Around the middle of the box: the steepest step the hidden text itself makes. Pixelated text is flat between its blocks, so take the steepest
// step within about a block of each column, and then the middle one of those.
function sharpLimit(steep, l, t, r, b, range) {
  const near = Math.max(3, Math.round((b - t) / 1.5)), cols = [], most = [];
  for (let x = l + 1; x < r; x++) { let s = 0; for (let y = t + 1; y < b; y++) s = Math.max(s, steep(x, y)); cols.push(s); }
  for (let i = 0; i < cols.length; i++) most.push(Math.max(...cols.slice(Math.max(0, i - near), i + near + 1)));
  most.sort((p, q) => p - q);
  return Math.max(SHARP * most[most.length >> 1], 0.12 * range, 8);
}

// The longest stretch from a to z that holds nothing sharp, or all of it if that leaves too little.
function longest(a, z, sharp) {
  let best = [a, a], from = a;
  for (let v = a; v <= z; v++) if (v === z || sharp(v)) { if (v - from > best[1] - best[0]) best = [from, v]; from = v + 1; }
  return best[1] - best[0] >= 0.3 * (z - a) ? best : [a, z];
}

// gray is the picture around the box, w by h. box says where the drawn box sits inside it.
export function lineCrops(gray, w, h, box) {
  if (box.w < 8 || box.h < 8) return [];
  const at = (x, y) => gray[y * w + x];
  let { x: l, y: t } = box, r = l + box.w, b = t + box.h;
  let lo = 255, hi = 0;
  for (let y = t; y < b; y++) for (let x = l; x < r; x++) { const v = at(x, y); if (v < lo) lo = v; if (v > hi) hi = v; }
  if (hi - lo < 2) return [];
  const flat = Math.max(1.5, 0.03 * (hi - lo));
  // A label right beside the blur, a line of a table or the next line of text is still sharp. Keep all of those out.
  const steep = (x, y) => Math.max(x ? Math.abs(at(x, y) - at(x - 1, y)) : 0, y ? Math.abs(at(x, y) - at(x, y - 1)) : 0);
  const fourth = (b - t) >> 2, limit = sharpLimit(steep, l, t + fourth, r, b - fourth, hi - lo);
  const sharpCol = (x, a = t, z = b) => { for (let y = a; y < z; y++) if (steep(x, y) > limit) return true; return false; };
  const sharpRow = y => { for (let x = l; x < r; x++) if (steep(x, y) > limit) return true; return false; };
  [l, r] = longest(l, r, x => sharpCol(x, t + fourth, b - fourth));
  [t, b] = longest(t, b, sharpRow);
  [l, r] = longest(l, r, x => sharpCol(x));
  const busy = (n, get) => { let a = 255, z = 0; for (let i = 0; i < n; i++) { const v = get(i); if (v < a) a = v; if (v > z) z = v; } return z - a > flat; };
  // A tight box cuts through the glow. Step outward to the first clean row or column, or stay put if there is none.
  // It also stops short of anything sharp, even though some of the glow is lost there.
  const out = (from, step, end, line, sharp) => { for (let v = from; v !== end; v += step) { if (sharp(v)) return v === from ? v : v - step; if (!line(v)) return v; } return from; };
  for (let turn = 0; turn < 2; turn++) {
    const row = y => busy(r - l, i => at(l + i, y)), col = x => busy(b - t, i => at(x, t + i));
    t = out(t, -1, -1, row, sharpRow); b = out(b - 1, 1, h, row, sharpRow) + 1; l = out(l, -1, -1, col, sharpCol); r = out(r - 1, 1, w, col, sharpCol) + 1;
  }
  const edge = [];
  for (let x = l; x < r; x++) edge.push(at(x, t), at(x, b - 1));
  for (let y = t; y < b; y++) edge.push(at(l, y), at(r - 1, y));
  edge.sort((p, q) => p - q);
  const bg = edge[edge.length >> 1];
  let peak = 0;
  for (let y = t; y < b; y++) for (let x = l; x < r; x++) peak = Math.max(peak, Math.abs(at(x, y) - bg));
  if (peak < 2) return [];
  const ink = (x, y) => { const d = Math.abs(at(x, y) - bg); return d > peak * 0.12 ? d : 0; };
  const rowInk = y => { let s = 0; for (let x = l; x < r; x++) s += ink(x, y); return s; };
  // A loose box can hold bits of other lines, so keep the run of rows nearest the middle of the drawn box.
  const runs = [], middle = box.y + box.h / 2;
  let run = null;
  for (let y = t; y <= b; y++) {
    const s = y < b ? rowInk(y) : 0;
    if (s) { run ??= { top: y, sum: 0, mid: 0 }; run.sum += s; run.mid += s * (y + 0.5); run.end = y + 1; }
    else if (run) { runs.push(run); run = null; }
  }
  if (!runs.length) return [];
  const most = Math.max(...runs.map(q => q.sum)), away = q => Math.abs((q.top + q.end) / 2 - middle);
  const best = runs.filter(q => q.sum > most / 4).reduce((p, q) => away(q) < away(p) ? q : p);
  const mid = best.mid / best.sum, tall = best.end - best.top;
  let x0 = r, x1 = l;
  for (let x = l; x < r; x++) for (let y = best.top; y < best.end; y++) if (ink(x, y)) { x0 = Math.min(x0, x); x1 = x + 1; break; }
  if (x1 - x0 < 1.3 * tall) return [];   // a dot, an icon, or a letter or two: too little to judge
  if (x1 - x0 > 60 * tall) return [];   // a divider line, far too long and thin for text
  return RATIOS.map(k => {
    const fontPx = Math.max(6, tall / k), H = Math.round(1.5 * fontPx), pad = Math.round(0.75 * fontPx);
    const top = Math.round(mid + CAP_MIDDLE * fontPx - 1.10 * fontPx), left = x0 - pad, W = x1 - x0 + 2 * pad;
    const cut = new Float32Array(W * H).fill(bg);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const sy = y + top, sx = x + left;
      if (sy >= t && sy < b && sx >= l && sx < r) cut[y * W + x] = Math.round(at(sx, sy));
    }
    return { gray: cut, w: W, h: H, fontPx };
  });
}
