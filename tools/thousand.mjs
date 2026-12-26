// Records the 1,000-dot picture: made-up phone numbers, drawn, hidden and read by the site's own reader.
// Usage: node tools/thousand.mjs http://localhost:8123 [how many]
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)("playwright");
const site = process.argv[2], n = +(process.argv[3] ?? 1000), lanes = 4;
const strengths = [0.08, 0.12, 0.16, 0.2, 0.24, 0.29, 0.32, 0.36, 0.4, 0.45, 0.54, 0.57];
const browser = await chromium.launch();
const parts = await Promise.all(Array.from({ length: lanes }, async (_, lane) => {
  const page = await browser.newPage();
  await page.route("**/_src/**", r => r.fulfill({ contentType: "text/javascript", body: readFileSync(new URL("../src/" + r.request().url().split("/_src/")[1], import.meta.url)) }));
  await page.goto(site + "/licenses/archivo-OFL.txt");
  return page.evaluate(async ({ lane, lanes, n, strengths }) => {
    const ort = await import("/ort/ort.wasm.min.mjs"); ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmBinary = await (await import("/_src/js/download.js")).unpack("/ort/runtime.bin");
    const { loadReader } = await import("/_src/core/reader.js");
    const mulberry = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
    const config = await (await fetch("/config.json")).json();
    for (const f of config.fonts) document.fonts.add(await new FontFace(f.family, `url(/fonts/${f.file})`).load());
    const reader = await loadReader({ ort, base: "/core/" }), out = [];
    for (let i = lane; i < n; i += lanes) {
      const r = mulberry(7000 + i), d = k => Array.from({ length: k }, () => Math.floor(r() * 10)).join("");
      const text = `(${r() < 0.5 ? 0 : 1}${d(2)}) ${d(3)}-${d(4)}`,   // no area code starts with 0 or 1, so none of these can be anyone's number
        font = config.fonts[i % config.fonts.length].family, row = { i };
      for (const hide of ["gauss", "blocks"]) row[hide] = await strengths.reduce(async (p, s) => {
        const a = await p, side = Math.max(1, Math.round(s * 32));
        const x = await reader.attackTyped(text, { font, fontPx: 32, hide, strength: s, kind: "phone", gridX: Math.floor(r() * side), gridY: Math.floor(r() * side), draws: 200 });
        return [...a, x.best === text ? "1" : "0"];
      }, Promise.resolve([]));
      out.push(row);
    }
    return { rows: out, fonts: config.fonts.map(f => f.family) };
  }, { lane, lanes, n, strengths });
}));
await browser.close();
const rows = parts.flatMap(p => p.rows).sort((a, b) => a.i - b.i);
const bits = hide => strengths.map((_, k) => rows.map(r => r[hide][k]).join(""));
writeFileSync(new URL("../site/thousand.json", import.meta.url), JSON.stringify({ n, strengths, fonts: parts[0].fonts, gauss: bits("gauss"), blocks: bits("blocks") }));
for (const h of ["gauss", "blocks"]) console.log(h, bits(h).map((b, k) => `${strengths[k]}: ${b.split("1").length - 1}`).join("  "));
