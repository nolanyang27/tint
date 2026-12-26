// End-to-end checks of the promises the page makes. Start the site first: npm start
import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)("playwright");
const SITE = process.env.SITE ?? "http://localhost:8123";
let browser;
before(async () => { browser = await chromium.launch(); });
after(() => browser.close());

async function open(hash, { size = { width: 1366, height: 700 }, ...more } = {}) {
  const context = await browser.newContext({ viewport: size, reducedMotion: "reduce", ...more }), page = await context.newPage(); page.setDefaultTimeout(8000);
  page.said = []; page.sent = [];
  page.on("console", m => page.said.push(m.text())); page.on("pageerror", e => page.said.push(e.message));
  page.on("request", r => page.sent.push(r));
  // Keep a copy of every message that crosses from the worker to the page.
  await page.addInitScript(() => {
    window.crossed = [];
    const Real = Worker;
    window.Worker = class extends Real { constructor(...a) { super(...a); this.addEventListener("message", e => crossed.push(e.data)); } };
  });
  await page.goto(`${SITE}/#${hash}`);
  await page.waitForFunction(id => document.querySelector(`#${id} .tens`), hash === "picture" ? "pic-stamp" : "try-stamp");
  return page;
}
const idle = page => page.waitForTimeout(500);
const until = (page, sel, words) => page.waitForFunction(([s, w]) => document.querySelector(s).innerText.includes(w), [sel, words]);
const text = (page, sel) => page.locator(sel).innerText();

describe("the site keeps its promises", { concurrency: 4 }, () => {

test("a typed secret with light blur is read back exactly", async () => {
  const page = await open("try");
  await until(page, "#try-verdict", "Our AI read it exactly.");
  assert.equal((await page.locator("#try-reading b").allTextContents()).join(""), "(415) 555-0137");
});

test("the cover is the same picture for every secret, and nothing is ruled out", async () => {
  const page = await open("try"); await page.click("#cover-it"); await page.waitForTimeout(900);
  const seen = [];
  for (const s of ["(415) 555-0137", "+1 212 555 0199", "503-555-0100"]) {
    await page.fill("#secret", s); await idle(page);
    seen.push((await page.locator("#try-window").screenshot()).toString("base64"));
    assert.match(await text(page, "#try-stamp"), /10 billion/);
    assert.equal(await page.locator("#try-reading b").count(), 0);
  }
  assert.equal(new Set(seen).size, 1);
});

test("for a picture, only numbers come back: nothing readable reaches the page or the console", async () => {
  const page = await open("picture"); await idle(page);
  await page.evaluate(() => { crossed.length = 0; });          // forget the "Try it" sample, which was typed
  await page.focus("#pic-canvas"); await page.keyboard.press("ArrowRight"); await idle(page);
  assert.ok(await page.evaluate(() => crossed.some(m => m.ok?.left)));
  const strings = await page.evaluate(() => {
    const found = [], walk = v => { if (typeof v === "string") found.push(v); else if (v && typeof v === "object" && !ArrayBuffer.isView(v)) Object.values(v).forEach(walk); };
    crossed.forEach(walk); return found;
  });
  assert.deepEqual(strings, []);
  assert.deepEqual(page.said, []);
});

test("nothing is requested after the AI has loaded", async () => {
  const page = await open("try"); await idle(page);
  const before = page.sent.length;
  await page.fill("#secret", "mara.ellison@example.com"); await idle(page);
  await page.check("[name=hide][value=blocks]"); await idle(page); await page.click("#cover-it"); await idle(page);
  for (const id of ["picture", "how"]) { await page.click(`nav a[href="#${id}"]`); await page.waitForTimeout(1500); }
  await page.click('nav a[href="#picture"]'); await page.click("#fix"); await idle(page);
  assert.deepEqual(page.sent.slice(before).map(r => r.url()).filter(u => !u.startsWith("blob:")), []);
  assert.ok(page.sent.every(r => r.method() === "GET" && (r.url().startsWith(SITE) || r.url().startsWith("blob:"))));
});

test("the saved picture is one flat cover across the line, with no metadata", async () => {
  const page = await open("picture"); await idle(page); await page.click("#fix"); await idle(page);
  const [d] = await Promise.all([page.waitForEvent("download"), page.click("#download")]);
  const file = readFileSync(await d.path()), kinds = new Set();
  for (let at = 8; at < file.length; at += 12 + file.readUInt32BE(at)) kinds.add(file.toString("latin1", at + 4, at + 8));
  assert.deepEqual([...kinds].sort(), ["IDAT", "IEND", "IHDR"]);
  const colors = await page.evaluate(async b64 => {
    const img = await createImageBitmap(await (await fetch("data:image/png;base64," + b64).catch(() => null))?.blob() ?? new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))]));
    const c = new OffscreenCanvas(img.width, img.height), x = c.getContext("2d"); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 288, img.width, 10).data, s = new Set(); for (let i = 0; i < d.length; i += 4) s.add(d.slice(i, i + 3).join()); return [...s];
  }, file.toString("base64"));
  assert.deepEqual(colors, ["27,42,92"]);
});

test("every screen fits every size", async () => {
  for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 700 }, { width: 768, height: 1024 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
    const page = await open("try", { size });
    for (const id of ["try", "picture", "how"]) {
      await page.evaluate(id => { location.hash = id; }, id); await page.waitForTimeout(300);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${id} at ${size.width}`);
    }
    await page.context().close();
  }
});

test("the main path works from the keyboard", async () => {
  const page = await open("try"); await idle(page);
  await page.focus("#strength"); const before = await text(page, "#strength-out");
  await page.keyboard.press("ArrowRight"); assert.notEqual(await text(page, "#strength-out"), before);
  await page.focus("#secret"); await page.keyboard.press("Enter");
  await until(page, "#try-verdict", "same cover");
  await page.goto(`${SITE}/#picture`); await idle(page); await page.focus("#pic-canvas");
  await page.keyboard.press("Shift+ArrowRight"); await idle(page); assert.match(await text(page, "#pic-stamp"), /left|ruled/);
});

test("odd input gets a clear message", async () => {
  const page = await open("try"); await idle(page);
  await page.fill("#secret", ""); assert.match(await text(page, "#secret-hint"), /Type something/); assert.ok(await page.isDisabled("#cover-it"));
  await page.fill("#secret", "día"); assert.match(await text(page, "#secret-hint"), /letters, digits/);
  await page.fill("#secret", "x"); await idle(page); assert.deepEqual(page.said, []);
  await page.evaluate(() => { location.hash = "picture"; }); await idle(page);
  await page.setInputFiles("#file", { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") }); await idle(page);
  assert.match(await text(page, "#pic-hint"), /isn't a picture/);
});

});
