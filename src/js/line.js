// Finds the line of text inside a roughly drawn box, and cuts it the way the reader expects:
// 1.5 font sizes tall, baseline 1.10 down, 0.75 of clear space at each side.
const SIZES = [0.72, 0.82, 0.92, 1.03, 1.16];
const CAP_MIDDLE = 0.36;   // capitals and digits are centered this far above the baseline

export function lineCrops(gray, w, h) {
  if (w < 8 || h < 8) return [];
  const edge = [];
  for (let x = 0; x < w; x++) edge.push(gray[x], gray[(h - 1) * w + x]);
  for (let y = 0; y < h; y++) edge.push(gray[y * w], gray[y * w + w - 1]);
  edge.sort((a, b) => a - b);
  const bg = edge[edge.length >> 1];
  const rows = new Float64Array(h), cols = new Float64Array(w);
  let peak = 0;
  for (const g of gray) peak = Math.max(peak, Math.abs(g - bg));
  if (peak < 2) return [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.abs(gray[y * w + x] - bg);
    if (d > peak * 0.12) { rows[y] += d; cols[x] += d; }
  }
  let sum = 0, mid = 0;
  for (let y = 0; y < h; y++) { sum += rows[y]; mid += rows[y] * (y + 0.5); }
  if (!sum) return [];
  mid /= sum;
  let x0 = cols.findIndex(v => v > 0), x1 = w - [...cols].reverse().findIndex(v => v > 0);
  const base = h / 1.5;
  if (x1 - x0 < 0.9 * base) return [];   // narrower than one letter: a dot or an icon
  return SIZES.map(s => {
    const fontPx = Math.max(6, base * s), H = Math.round(1.5 * fontPx), pad = Math.round(0.75 * fontPx);
    const top = Math.round(mid + CAP_MIDDLE * fontPx - 1.10 * fontPx), left = x0 - pad, W = x1 - x0 + 2 * pad;
    const out = new Float32Array(W * H).fill(bg);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const sy = y + top, sx = x + left;
      if (sy >= 0 && sy < h && sx >= 0 && sx < w) out[y * W + x] = Math.round(gray[sy * w + sx]);
    }
    return { gray: out, w: W, h: H, fontPx };
  });
}
