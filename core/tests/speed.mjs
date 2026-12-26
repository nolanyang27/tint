// Times one full reading (prepare + network + decode + leak meter) in Chromium, one thread.  node tests/speed.mjs <ort dist folder>
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
const { chromium } = createRequire("/opt/node22/lib/node_modules/")("playwright"), root = path.resolve(import.meta.dirname, ".."), ortDir = process.argv[2];
const type = { ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".html": "text/html", ".json": "application/json" };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split("?")[0]), f = u.startsWith("/ort/") ? path.join(ortDir, u.slice(5)) : path.join(root, u);
  if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { "content-type": type[path.extname(f)] ?? "application/octet-stream" }); fs.createReadStream(f).pipe(s); }).listen(0);
const b = await chromium.launch(), p = await b.newPage(); p.on("pageerror", e => console.log("ERR", e.message)); p.on("console", m => console.log("LOG", m.text()));
await p.goto(`http://localhost:${srv.address().port}/tests/speed.html`); await p.waitForFunction(() => window.result, null, { timeout: 60000 });
const { load, out } = await p.evaluate(() => window.result); console.log("load ms", Math.round(load));
for (const o of out) console.log(o.t.padEnd(26), o.hide.padEnd(7), o.strength, JSON.stringify(o.best).padEnd(30), "left", o.left < 1e6 ? o.left.toFixed(1) : o.left.toExponential(1), "| median ms", o.ms.toFixed(0), "net", o.net.toFixed(0), "decode", o.dec.toFixed(0), "| max", o.max.toFixed(0));
await b.close(); srv.close();
