// The cover for other apps, run on plain pixels with no browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { coverText } from "../src/kit/cover-text.js";
const W = 900, H = 400;
// Made-up "words": dark strokes on white, blurred by averaging three times.
function page(lines, blur = 5) {
  const ink = new Float32Array(W * H);
  for (const { y, word } of lines) for (let i = 0; i < word; i++) for (let r = y - 20; r < y; r++) for (let c = 0; c < 4; c++) { ink[r * W + 100 + 16 * i + c] = 1; if (r < y - 16) ink[r * W + 100 + 16 * i + 4 + c] = 1; }
  let p = ink;
  for (let k = 0; k < (blur ? 3 : 0); k++) for (const step of [1, W]) { const q = new Float32Array(W * H); for (let i = blur * W + blur; i < W * H - blur * W - blur; i++) { let s = 0; for (let d = -blur; d <= blur; d++) s += p[i + d * step]; q[i] = s / (2 * blur + 1); } p = q; }
  const data = new Uint8ClampedArray(4 * W * H); for (let i = 0; i < W * H; i++) data.set([255 - 220 * p[i], 255 - 220 * p[i], 255 - 220 * p[i], 255], 4 * i);
  return { data, width: W, height: H };
}
const leftOutside = (p, a) => { let n = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((y < a.y || y >= a.y + a.h || x < a.x || x >= a.x + a.w) && p.data[4 * (y * W + x)] !== 255) n++; return n; };

test("a blurred line is covered with one flat color and nothing is left beside it", () => {
  const p = page([{ y: 200, word: 12 }]), { covered, why, area } = coverText(p, { x: 90, y: 172, w: 210, h: 36 });
  assert.equal(covered, true, String(why)); assert.equal(leftOutside(p, area), 0);
  assert.equal(area.w, W);
  for (let y = area.y; y < area.y + area.h; y++) for (let x = area.x; x < area.x + area.w; x++) assert.deepEqual([...p.data.subarray(4 * (y * W + x), 4 * (y * W + x) + 4)], [27, 42, 92, 255]);
});
test("short and long text get the same cover", () => {
  const [a, b] = [3, 14].map(word => coverText(page([{ y: 200, word }]), { x: 90, y: 172, w: 16 * word + 20, h: 36 }).area);
  assert.deepEqual([a.x, a.w], [b.x, b.w]);
});
test("a box around three lines covers all three", () => {
  const p = page([{ y: 120, word: 9 }, { y: 180, word: 14 }, { y: 240, word: 6 }]), { covered, area } = coverText(p, { x: 90, y: 92, w: 250, h: 156 });
  assert.equal(covered, true); assert.equal(leftOutside(p, area), 0);
});
test("an empty box changes nothing and says so, and a box outside the picture is an error", () => {
  const p = page([{ y: 200, word: 12 }]), before = p.data.slice(), r = coverText(p, { x: 600, y: 20, w: 100, h: 40 });
  assert.equal(r.covered, false); assert.equal(r.why, "empty"); assert.deepEqual(p.data, before);
  assert.throws(() => coverText(p, { x: 2000, y: 0, w: 10, h: 10 }), RangeError);
});
