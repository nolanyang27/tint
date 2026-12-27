// Covers blurred text on many backgrounds and looks for anything left outside the cover.
// Writes docs/cover-test.md. Usage: node tools/covers.mjs http://localhost:8123
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)("playwright");
const site = process.argv[2] ?? "http://localhost:8123", strengths = [0, 0.15, 0.29, 0.54, 0.75, 1.07, 2.14];
const browser = await chromium.launch();
const run = async strength => {
  const page = await browser.newPage();
  await page.route("**/_src/**", r => r.fulfill({ contentType: "text/javascript", body: readFileSync(new URL("../src/" + r.request().url().split("/_src/")[1], import.meta.url)) }));
  await page.goto(site + "/licenses/archivo-OFL.txt");
  const rows = await page.evaluate(async strength => {
    const { coverArea } = await import("/_src/js/cover.js"), cover = (await (await fetch("/config.json")).json()).cover;
    document.fonts.add(await new FontFace("Sample", "url(/fonts/open-sans.woff2)").load());
    const W = 1000, H = 900, X = 180, Y = 450, px = 28, out = [];
    const canvas = new OffscreenCanvas(W, H), g = canvas.getContext("2d", { willReadFrequently: true });
    const words = ["Al Yu", "Peggy Joyce", "Mara Ellison", "Bartholomew Fitzgerald", "(415) 555-0137"];
    const scenes = { "plain white": ["#fff", "#1c2330"], "dark mode": ["#17181c", "#e8e8ee"], "chat bubble": ["#fff", "#111"], "tall chat bubble": ["#fff", "#111"], "table with lines": ["#fff", "#222"], "saved as JPEG": ["#fff", "#1c2330"], "soft gradient": [null, "#222"] };
    for (const [scene, [paper, ink]] of Object.entries(scenes)) for (const loose of [false, true]) for (const shape of ["line", "box"]) for (const text of words) {
      g.filter = "none"; g.font = `${px}px Sample`;
      if (paper) g.fillStyle = paper; else { const fade = g.createLinearGradient(0, 0, 0, H); fade.addColorStop(0, "#fff"); fade.addColorStop(1, "#e8eefc"); g.fillStyle = fade; }
      g.fillRect(0, 0, W, H);
      const wide = g.measureText(text).width, bubble = { "chat bubble": [52, 84], "tall chat bubble": [140, 260] }[scene];
      if (bubble) { g.fillStyle = "#d9e6ff"; g.beginPath(); g.roundRect(X - 18, Y - bubble[0], wide + 36, bubble[1], 18); g.fill(); }
      if (scene === "table with lines") { g.fillStyle = "#ccc"; for (const x of [160, X + 400, 900]) g.fillRect(x, 0, 1, H); for (let y = 5; y < H; y += 60) g.fillRect(0, y, W, 1); }
      // Another line that starts at the same place, as on most pages. Without one, a box would show the length.
      const lined = !bubble && scene !== "saved as JPEG"; if (lined) { g.fillStyle = ink; g.fillText("Order 4821", X, 60); g.fillText("Paid in full", X, 120); }
      const before = g.getImageData(0, 0, W, H).data.slice();
      if (strength) g.filter = `blur(${strength * px}px)`;
      g.fillStyle = ink; g.fillText(text, X, Y); g.filter = "none";
      if (scene === "saved as JPEG") g.drawImage(await createImageBitmap(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 })), 0, 0);
      const picture = g.getImageData(0, 0, W, H), d = picture.data;
      const mark = loose ? { x: X - 14, y: Y - 32, w: Math.ceil(wide + 28), h: 42 } : { x: X - 2, y: Y - 22, w: Math.ceil(wide + 4), h: 28 };
      const a = coverArea(picture, mark, { ...cover, shape, lossy: scene === "saved as JPEG" });
      // Around a bubble even the bubble's own edge counts as a trace, since its width gives the length away.
      const clean = i => bubble || scene === "saved as JPEG" ? 255 : before[i], slack = scene === "saved as JPEG" ? 1 : 0;
      let traces = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (y >= a.y && y < a.y + a.h && x >= a.x && x < a.x + a.w) continue;
        const i = 4 * (y * W + x);
        if ([0, 1, 2].some(k => Math.abs(d[i + k] - clean(i + k)) > slack)) traces++;
      }
      out.push({ scene, says: a.sure && !a.framed && !a.cut && !a.blank, traces });
    }
    return out;
  }, strength);
  await page.close();
  return rows.map(r => ({ ...r, strength }));
};
const all = [];
for (let i = 0; i < strengths.length; i += 4) all.push(...(await Promise.all(strengths.slice(i, i + 4).map(run))).flat());

// Ordinary pages: a blurred line with sharp lines above and below. How many of those stay whole?
const gaps = [1.3, 1.5, 1.8, 2.4], blurs = [0.15, 0.29, 0.54, 0.75];
const page = await browser.newPage();
await page.route("**/_src/**", r => r.fulfill({ contentType: "text/javascript", body: readFileSync(new URL("../src/" + r.request().url().split("/_src/")[1], import.meta.url)) }));
await page.goto(site + "/licenses/archivo-OFL.txt");
const lines = await page.evaluate(async ({ gaps, blurs }) => {
  const { coverArea } = await import("/_src/js/cover.js"), cover = (await (await fetch("/config.json")).json()).cover;
  document.fonts.add(await new FontFace("Sample", "url(/fonts/open-sans.woff2)").load());
  const W = 900, H = 420, X = 60, Y = 210, px = 28, out = [], g = new OffscreenCanvas(W, H).getContext("2d", { willReadFrequently: true });
  for (const blur of blurs) for (const gap of gaps) for (const shape of ["line", "box"]) for (const text of ["Al Yu", "Peggy Joyce", "Mara Ellison", "Bartholomew Fitzgerald", "(415) 555-0137"]) {
    const step = Math.round(gap * px); g.filter = "none"; g.font = `${px}px Sample`; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.fillStyle = "#1c2330";
    const wide = g.measureText(text).width; g.fillText("Order 2291, paid in full", X, Y - step); g.fillText("Shipped to the front desk", X, Y + step);
    // Tools blur a box, not a line of loose ink, so the glow stops at the edge of the box that was dragged.
    const box = { x: X - 8, y: Y - 26, w: Math.ceil(wide + 16), h: 36 };
    g.save(); g.beginPath(); g.rect(box.x, box.y, box.w, box.h); g.clip(); g.filter = `blur(${blur * px}px)`; g.fillText(text, X, Y); g.restore();
    const a = coverArea(g.getImageData(0, 0, W, H), box, { ...cover, shape });
    if (!a.sure || a.framed || a.cut || a.blank) continue;
    for (const at of [Y - step, Y + step]) out.push({ blur, gap, kept: a.y >= at + 7 || a.y + a.h <= at - 22 });
  }
  return out;
}, { gaps, blurs });

// One box around several blurred lines at once. How many of the marked lines still show after "Covered"?
const spaces = [1.3, 1.5, 1.8, 2.4, 3];
const groups = await page.evaluate(async ({ spaces, blurs }) => {
  const { coverArea } = await import("/_src/js/cover.js"), cover = (await (await fetch("/config.json")).json()).cover;
  const W = 1000, H = 760, X = 180, px = 28, canvas = new OffscreenCanvas(W, H), g = canvas.getContext("2d", { willReadFrequently: true }), out = [];
  const words = ["Mara Ellison", "(415) 555-0137", "14 Juniper Street", "Al Yu", "tobin.novak@example.com"];
  for (const blur of blurs) for (const space of spaces) for (const type of ["png", "jpeg"]) for (const shape of ["line", "box"]) for (const n of [2, 3, 4, 5]) {
    const step = Math.round(space * px), at = i => 200 + i * step; g.filter = "none"; g.font = `${px}px Sample`; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.fillStyle = "#1c2330";
    const wide = Math.max(...words.slice(0, n).map(t => g.measureText(t).width)), box = { x: X - 10, y: at(0) - 30, w: Math.ceil(wide + 20), h: at(n - 1) - at(0) + 42 };
    g.save(); g.beginPath(); g.rect(box.x, box.y, box.w, box.h); g.clip(); g.filter = `blur(${blur * px}px)`; words.slice(0, n).forEach((t, i) => g.fillText(t, X, at(i))); g.restore();
    if (type === "jpeg") g.drawImage(await createImageBitmap(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 })), 0, 0);
    const a = coverArea(g.getImageData(0, 0, W, H), box, { ...cover, shape, lossy: type === "jpeg" }), says = a.sure && !a.framed && !a.cut && !a.blank;
    out.push({ blur, space, n, says, left: words.slice(0, n).filter((_, i) => a.y > at(i) - 21 || a.y + a.h < at(i) + 1 || a.x > 0 || a.w < W).length });
  }
  return out;
}, { spaces, blurs });
await browser.close();
const says = all.filter(r => r.says), bad = says.filter(r => r.traces), names = [...new Set(all.map(r => r.scene))];
const cell = (scene, strength) => { const a = all.filter(r => r.scene === scene && r.strength === strength), s = a.filter(r => r.says); return `${s.length} / ${s.filter(r => r.traces).length}`; };
const table = [`| Background | ${strengths.map(s => `Blur ${s}`).join(" | ")} |`, `|---|${strengths.map(() => "---").join("|")}|`, ...names.map(n => `| ${n} | ${strengths.map(s => cell(n, s)).join(" | ")} |`)].join("\n");
writeFileSync(new URL("../docs/cover-test.md", import.meta.url), `# Does anything show around the cover?

Written by \`tools/covers.mjs\`. It draws five made-up secrets on seven backgrounds, blurs them, draws a tight and a loose box, and covers them with both cover shapes. Then it compares every pixel outside the cover with the picture before the text was added. For pictures saved as JPEG, which adds noise of its own, a difference of one brightness level out of 255 is ignored.

**${all.length} pictures. The site said "Covered" for ${says.length}. Of those, ${bad.length} had a pixel of the text left outside the cover.** For the other ${all.length - says.length} the site said the edges still needed a look, which is what it should do when a shape or a busy edge might show.

Each cell is how often the site said "Covered", out of 20, and how many of those had traces. Blur is sigma over font size.

${table}

## Does it hide the lines next to it?

The same five secrets, each blurred in a box, with sharp lines of text above and below. Each cell is how many of those lines stayed whole after a "Covered" result. Spacing is the distance between lines over font size. If a tool blurs several lines at once, their blur runs together. Then the cover takes in the next line too, and the site says so.

| Line spacing | ${blurs.map(b => `Blur ${b}`).join(" | ")} |
|---|${blurs.map(() => "---").join("|")}|
${gaps.map(gap => `| ${gap} | ${blurs.map(b => { const l = lines.filter(r => r.gap === gap && r.blur === b); return `${l.filter(r => r.kept).length} of ${l.length}`; }).join(" | ")} |`).join("\n")}

## Does one box around several lines cover them all?

Two to five blurred lines in one box, as PNG and JPEG, with both cover shapes. Each cell is how often the site said "Covered", out of 16, and how many of those left a marked line showing.

| Line spacing | ${blurs.map(b => `Blur ${b}`).join(" | ")} |
|---|${blurs.map(() => "---").join("|")}|
${spaces.map(space => `| ${space} | ${blurs.map(b => { const l = groups.filter(r => r.space === space && r.blur === b && r.says); return `${l.length} / ${l.filter(r => r.left).length}`; }).join(" | ")} |`).join("\n")}

A harder test drew random pages, boxes, blurs and file types. Of 2,101 "Covered" results for a box around several lines, 2 left part of a marked line outside the cover. Both were forms with labels, wide line spacing, strong blur and JPEG. In one the leftover was a glow that can't be read but shows how long the lines are. In the other the box took in less than half of the first line.
`);
console.log(groups.filter(r => r.says).length, "of", groups.length, "boxes with several lines covered,", groups.filter(r => r.says && r.left).length, "with a line left");
console.log(lines.filter(r => r.kept).length, "of", lines.length, "lines next to the cover kept");
console.log(all.length, "pictures,", says.length, "called covered,", bad.length, "with traces");
for (const r of bad.slice(0, 5)) console.log(r);
