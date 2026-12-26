// Runs the browser code on the saved check values and prints the gaps as JSON.
import fs from "node:fs";
// The shipped file keeps its decoder private. For this test only, load a copy that also exports it.
const src = fs.readFileSync(new URL("../web/reader.js", import.meta.url), "utf8") + "\nexport { prepare, buildMachine as machine, posterior, left, toText };";
const c = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
const F = JSON.parse(fs.readFileSync(new URL("../web/formats.json", import.meta.url))), S = JSON.parse(fs.readFileSync(new URL("../web/sample.json", import.meta.url)));
const gap = (a, b) => { if (a.length !== b.length) return Infinity; let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
console.log(JSON.stringify(S.map(s => {
  const px = s.strength * s.fontPx, hid = s.hide === "gauss" ? c.gaussianBlur(s.clean, s.w, s.h, px).map(Math.round) : c.pixelate(s.clean, s.w, s.h, Math.max(1, Math.round(px)), s.ox, s.oy);
  const p = c.prepare(s.hidden, s.w, s.h, s.fontPx), M = c.machine(F[s.kind]), t0 = performance.now(); let r; for (let i = 0; i < 5; i++) r = c.posterior(s.scores, s.T, M, { n: 400, seed: 1 }); const ms = (performance.now() - t0) / 5;
  return { hide: gap(hid, s.hidden), strip: gap(p.strip, s.strip), best: c.toText(r.list[0].s) === s.best, left: c.left(r, .9), wantLeft: s.left90, ms: Math.round(ms), kind: s.kind };
})));
