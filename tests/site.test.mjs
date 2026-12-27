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
  await page.waitForFunction(id => document.querySelector(`#${id} .status`), hash === "picture" ? "pic-stamp" : "try-stamp");
  return page;
}
const idle = page => page.waitForTimeout(500);
const until = (page, sel, words) => page.waitForFunction(([s, w]) => document.querySelector(s).innerText.includes(w), [sel, words]);
const text = (page, sel) => page.locator(sel).innerText();

describe("the site keeps its promises", { concurrency: 4 }, () => {

test("a typed secret with light blur is read back exactly", async () => {
  const page = await open("try");
  await until(page, "#try-verdict", "Our AI read it exactly");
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
  await page.waitForFunction(() => crossed.some(m => m.ok?.left));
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

// The small browser the other checks use never loads a tab icon, so this one opens the full browser.
test("the page's own count of requests stays at 0 in the full browser", async () => {
  const full = await chromium.launch({ channel: "chromium" });
  try {
    const page = await full.newPage(); await page.goto(SITE); await until(page, "#requests", "0 network requests");
    for (const id of ["picture", "how", "try"]) { await page.click(`nav a[href="#${id}"]`); await page.waitForTimeout(1200); }
    await page.waitForTimeout(1600); assert.match(await text(page, "#requests"), /: 0 network requests/);
  } finally { await full.close(); }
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
    const d = x.getImageData(0, 315, img.width, 10).data, s = new Set(); for (let i = 0; i < d.length; i += 4) s.add(d.slice(i, i + 3).join()); return [...s];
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
  await page.keyboard.press("Shift+ArrowRight"); await page.waitForFunction(() => /guess|Not read/.test(document.querySelector("#pic-stamp").innerText));
});

test("odd input gets a clear message", async () => {
  const page = await open("try"); await idle(page);
  await page.fill("#secret", ""); assert.match(await text(page, "#secret-hint"), /Type something/); assert.ok(await page.isDisabled("#cover-it"));
  await idle(page); assert.equal(await text(page, "#try-verdict"), ""); assert.equal(await page.locator("#try-reading b").count(), 0);
  await page.fill("#secret", "día"); assert.match(await text(page, "#secret-hint"), /letters, digits/);
  await page.fill("#secret", "x"); await idle(page); assert.deepEqual(page.said, []);
  await page.evaluate(() => { location.hash = "picture"; }); await idle(page);
  await page.setInputFiles("#file", { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") }); await idle(page);
  assert.match(await text(page, "#open-hint"), /isn't a picture/);
});

// ---- the picture screen, with awkward pictures ----
// Draws blurred text in the page, opens it as a file, and marks a box around the letters themselves.
async function openBlurred(page, { text: words, sigma, px = 28, wide = 900, tall = 520, ink = "#1c2330", paper = "#fff", box = {}, bubble = 0, label = 0, rows = 0 }) {
  const made = await page.evaluate(async a => {
    const c = new OffscreenCanvas(a.wide, a.tall), g = c.getContext("2d"); await document.fonts.load(`${a.px}px "Open Sans"`);
    if (a.paper) { g.fillStyle = a.paper; g.fillRect(0, 0, a.wide, a.tall); }
    g.font = `${a.px}px "Open Sans"`; const wide = g.measureText(a.words).width;
    if (a.bubble) { g.fillStyle = "#d9e6ff"; g.beginPath(); g.roundRect(102, a.tall / 2 - 10 - a.bubble / 2, wide + 36, a.bubble, 18); g.fill(); }
    if (a.label) { g.fillStyle = a.ink; for (const [word, y] of [["Name", 0], ["Name", 110], ["Name", 190]]) g.fillText(word, 120 - a.label - g.measureText("Name").width, a.tall / 2 + y); }
    if (a.rows) { g.fillStyle = a.ink; for (const i of [-2, -1, 1, 2]) g.fillText("Some other words", 120, a.tall / 2 + i * a.rows); }
    g.beginPath(); g.rect(a.label ? 120 - a.label / 2 : 0, 0, a.wide, a.tall); g.clip();
    g.filter = `blur(${a.sigma * a.px}px)`; g.fillStyle = a.ink; g.font = `${a.px}px "Open Sans"`; g.fillText(a.words, 120, a.tall / 2);
    const w = g.measureText(a.words).width, bytes = new Uint8Array(await (await c.convertToBlob()).arrayBuffer());
    return { w, bytes: Array.from(bytes) };
  }, { words, sigma, px, wide, tall, ink, paper, bubble, label, rows });
  await page.setInputFiles("#file", { name: "shot.png", mimeType: "image/png", buffer: Buffer.from(made.bytes) }); await idle(page);
  const b = await page.locator("#pic-canvas").boundingBox(), k = b.width / wide;
  const r = { x: 118, y: tall / 2 - 0.78 * px, w: made.w + 4, h: px, ...box };
  await page.mouse.move(b.x + r.x * k, b.y + r.y * k); await page.mouse.down();
  await page.mouse.move(b.x + (r.x + r.w) * k, b.y + (r.y + r.h) * k, { steps: 5 }); await page.mouse.up(); await idle(page);
}
// Everything in the shown picture that is neither the cover nor the plain background.
const traces = (page, paper) => page.evaluate(paper => {
  const c = document.querySelector("#pic-canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  let odd = 0, rows = new Set();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i] === 27 && d[i + 1] === 42 && d[i + 2] === 92) rows.add(Math.floor(i / 4 / c.width));
    else if (d[i] !== paper[0] || d[i + 1] !== paper[1] || d[i + 2] !== paper[2]) odd++;
  }
  return { odd, tall: rows.size };
}, paper);

test("the cover leaves no glow, and names of any length get the same cover", async () => {
  const page = await open("picture");
  for (const sigma of [0.15, 0.29, 0.54, 1.07, 2.14]) {
    const heights = [];
    for (const words of ["Al Yu", "Peggy Joyce", "Bartholomew Fitzgerald", "(415) 555-0137"]) {
      await openBlurred(page, { text: words, sigma }); await page.click("#fix");
      assert.match(await text(page, "#pic-verdict"), /^Covered/, `${words} at ${sigma}`);
      const left = await traces(page, [255, 255, 255]); assert.equal(left.odd, 0, `${words} at ${sigma}`); heights.push(left.tall);
    }
    if (sigma <= 0.54) assert.equal(new Set(heights).size, 1, `cover heights at ${sigma}: ${heights}`);
  }
});

test("a chat bubble is covered whole, or the page says its shape still shows", async () => {
  const page = await open("picture");
  for (const words of ["Al Yu", "Bartholomew Fitzgerald"]) {
    for (const bubble of [58, 84]) {
      await openBlurred(page, { text: words, sigma: 0.29, bubble }); await page.click("#fix");
      assert.match(await text(page, "#pic-verdict"), /^Covered/); assert.equal((await traces(page, [255, 255, 255])).odd, 0, `${words} in ${bubble}`);
    }
    await openBlurred(page, { text: words, sigma: 0.29, bubble: 320 }); await page.click("#fix");
    assert.match(await text(page, "#pic-verdict"), /shape around it still shows/);
  }
});

test("a box cover keeps a nearby label whole, and a loose box leaves other rows alone", async () => {
  const page = await open("picture");
  for (const label of [8, 16, 24]) {
    await openBlurred(page, { text: "Mara Ellison", sigma: 0.29, label }); await page.check("[name=shape][value=box]");
    const ink = () => page.evaluate(edge => { const c = document.querySelector("#pic-canvas"), d = c.getContext("2d").getImageData(0, 0, edge, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128 && d[i + 2] !== 92) n++; return n; }, 120 - label);
    const before = await ink(); assert.ok(before > 100); await page.click("#fix"); assert.equal(await ink(), before, `label ${label}px away`);
  }
  await openBlurred(page, { text: "Peggy Joyce", sigma: 0, rows: 44, box: { y: 260 - 38, h: 56 } }); await page.check("[name=shape][value=line]"); await page.click("#fix");
  assert.match(await text(page, "#pic-verdict"), /^Covered/); assert.ok(await page.evaluate(() => { const c = document.querySelector("#pic-canvas"); let n = 0; for (let y = 0; y < c.height; y++) n += c.getContext("2d").getImageData(300, y, 1, 1).data[0] === 27; return n; }) <= 112);
});

test("text lined up on the right gets one cover for every length, and a box over a table's line takes one row", async () => {
  const page = await open("picture");
  const table = secret => page.evaluate(async secret => {
    const c = new OffscreenCanvas(900, 520), g = c.getContext("2d"); await document.fonts.load('28px "Open Sans"');
    g.fillStyle = "#fff"; g.fillRect(0, 0, 900, 520); g.fillStyle = "#ccc"; for (let y = 60; y < 520; y += 72) g.fillRect(0, y, 900, 2); g.fillRect(420, 0, 2, 520);
    g.fillStyle = "#222"; g.font = '28px "Open Sans"'; g.textAlign = "right"; [0, 1, 2, 4, 5].forEach(i => { g.fillText(["$41.00", "$3.28", "Paid", "", "$44.28", "4 May"][i], 860, 108 + 72 * i); });
    g.textAlign = "left"; for (let i = 0; i < 6; i++) if (i !== 3) g.fillText("Order 48" + i, 450, 108 + 72 * i);
    g.filter = "blur(7.6px)"; g.fillText("Peggy Joyce", 450, 324); g.textAlign = "right"; g.fillText(secret, 400, 324);
    return Array.from(new Uint8Array(await (await c.convertToBlob()).arrayBuffer()));
  }, secret);
  const mark = async (shape, secret, x, y, w, h) => {
    await page.setInputFiles("#file", { name: "t.png", mimeType: "image/png", buffer: Buffer.from(await table(secret)) }); await idle(page); await page.check(`[name=shape][value=${shape}]`);
    const b = await page.locator("#pic-canvas").boundingBox(), k = b.width / 900;
    await page.mouse.move(b.x + x * k, b.y + y * k); await page.mouse.down(); await page.mouse.move(b.x + (x + w) * k, b.y + (y + h) * k, { steps: 5 }); await page.mouse.up(); await idle(page);
    await page.click("#fix"); assert.match(await verdictOf(page), /^Covered/);
    return page.evaluate(() => { const c = document.querySelector("#pic-canvas"), d = c.getContext("2d").getImageData(0, 0, 900, 520).data; let a = 900, r = 0, t = 520, l = 0; for (let y = 0; y < 520; y++) for (let x = 0; x < 900; x++) { const i = 4 * (y * 900 + x); if (d[i] === 27 && d[i + 1] === 42 && d[i + 2] === 92) { a = Math.min(a, x); r = Math.max(r, x + 1); t = Math.min(t, y); l = Math.max(l, y + 1); } } return [a, r, t, l]; });
  };
  const covers = []; for (const [name, x] of [["Al Yu", 320], ["Peggy Joyce", 230], ["Bartholomew Fitz", 160]]) covers.push(await mark("box", name, x, 290, 410 - x, 46));
  assert.equal(new Set(covers.map(String)).size, 1, JSON.stringify(covers)); assert.deepEqual(covers[0].slice(0, 2), [0, 900]);
  const [, , top, bottom] = await mark("line", "", 412, 288, 240, 52);
  assert.ok(bottom - top <= 112, `the cover is ${bottom - top} pixels tall`);
});

test("a thin or partial box still hides the whole secret", async () => {
  const page = await open("picture"), long = "bartholomew.fitzgerald@example.com";
  await openBlurred(page, { text: "(415) 555-0137", sigma: 0.15, box: { y: 246, h: 10 } }); await page.click("#fix");
  assert.equal((await traces(page, [255, 255, 255])).odd, 0);
  await openBlurred(page, { text: long, sigma: 0.15, box: { w: 90 } });
  await page.check("[name=shape][value=box]"); await page.click("#fix");
  assert.equal((await traces(page, [255, 255, 255])).odd, 0);
});

test("on a busy background it refuses to say covered", async () => {
  const page = await open("picture"); await idle(page);
  const noisy = await page.evaluate(async () => { const c = new OffscreenCanvas(700, 400), g = c.getContext("2d"), d = g.createImageData(700, 400); for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : (i * 7919) % 251; g.putImageData(d, 0, 0); return Array.from(new Uint8Array(await (await c.convertToBlob()).arrayBuffer())); });
  await page.setInputFiles("#file", { name: "n.png", mimeType: "image/png", buffer: Buffer.from(noisy) }); await idle(page);
  await page.focus("#pic-canvas"); await page.keyboard.press("ArrowRight"); await page.click("#fix");
  assert.match(await text(page, "#pic-verdict"), /can't tell if something still shows/);
  assert.ok((await traces(page, [255, 255, 255])).tall < 160, "the rest of the photo is left alone");
});

test("a dot or a wrong kind of secret isn't called readable", async () => {
  const page = await open("picture"); await until(page, "#pic-verdict", "This can be read");
  await openBlurred(page, { text: ".", sigma: 0, box: { x: 100, y: 240, w: 60, h: 42 } }); await until(page, "#pic-verdict", "found nothing it can check");
  await page.selectOption("#pic-kind", "card");
  await openBlurred(page, { text: "Mara Ellison", sigma: 0.15 }); await page.selectOption("#pic-kind", "phone"); await until(page, "#pic-verdict", "It looks like a name. This can be read");
  assert.equal(await page.inputValue("#pic-kind"), "name");
});

test("each line in a box is checked as its own kind of text, and lines left unchecked are named", async () => {
  const page = await open("picture", { size: { width: 1366, height: 1000 } }); await until(page, "#pic-verdict", "This can be read");
  const lines = async (list, box) => {
    const bytes = await page.evaluate(async list => {
      const c = new OffscreenCanvas(900, 120 + list.length * 56), g = c.getContext("2d"); await document.fonts.load('28px "Open Sans"');
      g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#1c2330"; g.font = '28px "Open Sans"';
      list.forEach(([t, sigma], i) => { g.filter = `blur(${sigma * 28}px)`; g.fillText(t, 150, 90 + i * 56); });
      return Array.from(new Uint8Array(await (await c.convertToBlob()).arrayBuffer()));
    }, list);
    await page.setInputFiles("#file", { name: "lines.png", mimeType: "image/png", buffer: Buffer.from(bytes) }); await idle(page); await page.selectOption("#pic-kind", "phone");
    const b = await page.locator("#pic-canvas").boundingBox(), k = b.width / 900;
    await page.mouse.move(b.x + box.x * k, b.y + box.y * k); await page.mouse.down(); await page.mouse.move(b.x + (box.x + box.w) * k, b.y + (box.y + box.h) * k, { steps: 5 }); await page.mouse.up();
  };
  // The phone number fits the kind that was picked but is blurred too hard to read. The name above it isn't.
  await lines([["Mara Ellison", 0.15], ["(015) 555-0137", 0.6]], { x: 135, y: 55, w: 260, h: 110 }); await until(page, "#pic-verdict", "This is the worst one we found. It looks like a name. This can be read");
  await lines(Array.from({ length: 10 }, (_, i) => [`(01${i}) 555-0137`, 0.15]), { x: 135, y: 55, w: 260, h: 560 }); await until(page, "#pic-verdict", "only the first 8 of the 10 lines");
});

test("a box around several lines covers every one of them, and the count is for the one that leaks most", async () => {
  const page = await open("picture"), secrets = ["Mara Ellison", "(415) 555-0137", "4000 1234 5678 9012", "tobin.novak@example.com"];
  for (const [step, sigma, sharp] of [[40, 0.15, -1], [56, 0.29, -1], [84, 0.15, -1], [84, 0.4, 1], [70, 0.29, 2]]) for (const shape of ["line", "box"]) {
    const bytes = await page.evaluate(async ({ step, sigma, sharp, secrets }) => {
      const c = new OffscreenCanvas(900, 620), g = c.getContext("2d"); await document.fonts.load('28px "Open Sans"');
      g.fillStyle = "#fff"; g.fillRect(0, 0, 900, 620); g.fillStyle = "#1c2330"; g.font = '28px "Open Sans"';
      g.fillText("Ticket 4821", 120, 60); g.fillText("Leave it at the front desk", 120, 580);
      secrets.forEach((t, i) => { g.filter = i === sharp ? "none" : `blur(${sigma * 28}px)`; g.fillText(t, 120, 180 + i * step); });
      return Array.from(new Uint8Array(await (await c.convertToBlob()).arrayBuffer()));
    }, { step, sigma, sharp, secrets });
    await page.setInputFiles("#file", { name: "lines.png", mimeType: "image/png", buffer: Buffer.from(bytes) }); await idle(page); await page.check(`[name=shape][value=${shape}]`);
    const b = await page.locator("#pic-canvas").boundingBox(), k = b.width / 900;
    await page.mouse.move(b.x + 108 * k, b.y + 150 * k); await page.mouse.down(); await page.mouse.move(b.x + 500 * k, b.y + (190 + 3 * step) * k, { steps: 5 }); await page.mouse.up();
    if (shape === "line" && sharp < 0 && sigma < 0.3) { await until(page, "#pic-verdict", "Your box holds 4 lines"); await until(page, "#pic-verdict", "This can be read"); }
    if (shape === "line" && sharp >= 0) await until(page, "#pic-verdict", "isn't blurred at all");
    await page.click("#fix"); assert.match(await verdictOf(page), /^Covered/);
    const left = await page.evaluate(step => { const c = document.querySelector("#pic-canvas"), g = c.getContext("2d"), odd = (a, b) => { const d = g.getImageData(0, a, c.width, b - a).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 250 && !(d[i] === 27 && d[i + 1] === 42 && d[i + 2] === 92)) n++; return n; }; return { marked: odd(75, 545), others: odd(30, 70) }; }, step);
    assert.equal(left.marked, 0, `${step} px apart, blur ${sigma}, ${shape}`); assert.ok(left.others > 100);
  }
});

test("starting over or opening another picture never says covered", async () => {
  const page = await open("picture"); await idle(page);
  await page.click("#fix"); await page.click("#undo"); await page.waitForTimeout(1500);
  assert.equal(await text(page, "#pic-verdict"), ""); assert.ok(await page.isHidden("#download"));
  assert.equal(await page.evaluate(() => document.activeElement.id), "pic-canvas");
  await openBlurred(page, { text: "(415) 555-0137", sigma: 0.15 }); await page.click("#fix");
  await openBlurred(page, { text: "(212) 555-0199", sigma: 0.15 }); await page.waitForTimeout(800);
  assert.doesNotMatch(await text(page, "#pic-verdict"), /Covered/);
});

test("covering works when the AI never loads", async () => {
  const context = await browser.newContext({ viewport: { width: 1366, height: 700 }, reducedMotion: "reduce" }), page = await context.newPage(), said = [];
  page.setDefaultTimeout(8000); page.on("pageerror", e => said.push(e.message));
  await page.route("**/reader.onnx", r => r.abort());
  await page.goto(`${SITE}/#picture`); await page.waitForTimeout(1200); await page.click("#fix");
  assert.match(await text(page, "#pic-verdict"), /^Covered/); assert.ok(await page.isVisible("#download"));
  await page.evaluate(() => { location.hash = "try"; }); await page.click("#cover-it"); await idle(page);
  assert.match(await text(page, "#try-verdict"), /same cover/); assert.deepEqual(said, []);
});

test("the Try it cover replaces the picture, not just hides it", async () => {
  const page = await open("try"); await idle(page); await page.click("#cover-it"); await idle(page);
  assert.equal(await page.evaluate(() => { const c = document.querySelector("#try-canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, s = new Set(); for (let i = 0; i < d.length; i += 4) s.add(d[i] * 65536 + d[i + 1] * 256 + d[i + 2]); return s.size; }), 1);
});

test("see-through pictures and colored text are measured, and a red button isn't called readable", async () => {
  const page = await open("picture");
  await openBlurred(page, { text: "(415) 555-0137", sigma: 0.12, ink: "#000", paper: null }); await until(page, "#pic-verdict", "This can be read");
  await openBlurred(page, { text: "(415) 555-0137", sigma: 0.12, ink: "#d00000", paper: "#3e3e3e" }); await until(page, "#pic-verdict", "This can be read");
  await openBlurred(page, { text: "\u2588\u2588\u2588\u2588\u2588", sigma: 0.02, ink: "#d00000" }); await page.waitForFunction(() => /couldn't match|doesn't make blur safe|Is your box/.test(document.querySelector("#pic-verdict").innerText));
});

test("the shipped files offer no reader to call", async () => {
  for (const f of ["app.js", "worker.js"]) assert.doesNotMatch(await (await fetch(`${SITE}/js/${f}`)).text(), /\bexport\b/);
  for (const f of ["core/core.js", "core/reader.js", "js/line.js"]) assert.equal((await fetch(`${SITE}/${f}`)).status, 404);
});

test("on a phone, swiping up over a tall picture scrolls, and swiping across marks the line", async () => {
  const page = await open("picture", { size: { width: 390, height: 664 }, hasTouch: true, isMobile: true }); await idle(page);
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (x0, y0, x1, y1) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0 }] });
    for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + (x1 - x0) * i / 8, y: y0 + (y1 - y0) * i / 8 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await idle(page);
  };
  let b = await page.locator("#pic-canvas").boundingBox();
  await swipe(b.x + b.width / 2, b.y + b.height - 20, b.x + b.width / 2, b.y - 60);
  assert.ok(await page.evaluate(() => scrollY) > 60);
  assert.ok(await page.isEnabled("#fix"), "scrolling keeps the box");
  await page.evaluate(() => scrollTo(0, 0)); b = await page.locator("#pic-canvas").boundingBox();
  const at = (x, y) => [b.x + x * b.width / 640, b.y + y * b.height / 680];
  await page.evaluate(() => { document.querySelector("#pic-verdict").textContent = ""; });
  await swipe(...at(170, 318), ...at(420, 320)); await until(page, "#pic-verdict", "This can be read");
});

test("marking a second secret takes back what was said about the first, with or without the AI", async () => {
  for (const blocked of [false, true]) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: "reduce" }), page = await context.newPage(); page.setDefaultTimeout(8000);
    if (blocked) await page.route("**/reader.onnx", r => r.abort());
    await page.goto(`${SITE}/#picture`); await page.waitForFunction(() => document.querySelector("#pic-stamp .status"));
    await page.click("#fix"); assert.match(await text(page, "#pic-verdict"), /^Covered/);
    const b = await page.locator("#pic-canvas").boundingBox();
    await page.mouse.move(b.x + 100, b.y + 330); await page.mouse.down(); await page.mouse.move(b.x + 420, b.y + 370, { steps: 4 });
    const said = async () => await text(page, "#pic-stamp") + await text(page, "#pic-verdict");
    assert.doesNotMatch(await said(), /Covered|none of them|gone from/, "while drawing"); await page.mouse.up();
    assert.doesNotMatch(await said(), /Covered|none of them|gone from/, "right after"); await idle(page);
    if (blocked) assert.match(await said(), /Not checked/);
    await page.click("#download"); assert.match(await text(page, "#pic-hint"), /isn't covered yet/);
    await page.click("#fix"); assert.match(await text(page, "#pic-verdict"), /^Covered/);
    await context.close();
  }
});

test("a failed download is reported on Try it, not left loading", async () => {
  for (const file of ["**/reader.onnx", "**/worker.js", "**/runtime.bin", "**/config.json"]) {
    const context = await browser.newContext(), page = await context.newPage(); page.setDefaultTimeout(8000);
    await page.route(file, r => r.abort()); await page.goto(SITE);
    await page.waitForFunction(() => /didn't load/.test(document.querySelector("#try-verdict").innerText)); await page.waitForTimeout(600);
    assert.match(await text(page, "#try-verdict"), /didn't load/, file); await context.close();
  }
});

test("without the AI, taking the cover off also takes back the word covered", async () => {
  const context = await browser.newContext({ reducedMotion: "reduce" }), page = await context.newPage(); page.setDefaultTimeout(8000);
  await page.route("**/reader.onnx", r => r.abort()); await page.goto(SITE); await until(page, "#try-verdict", "didn't load");
  await page.click("#cover-it"); await until(page, "#try-stamp", "Covered"); await page.click("#cover-it"); await until(page, "#try-stamp", "No count without our AI");
  await page.fill("#secret", ""); await until(page, "#try-stamp", "Waiting"); await page.fill("#secret", "555-0142"); await until(page, "#try-stamp", "No count without our AI");
  assert.match(await text(page, "#try-verdict"), /didn't load/); await context.close();
});

test("a light blur is never called unreadable because our AI trips over it", async () => {
  const page = await open("try"); await until(page, "#try-verdict", "Our AI read it exactly");
  await page.fill("#secret", "4111 1111 1111 1111"); await page.evaluate(() => { const s = document.querySelector("#strength"); s.value = 0.1; s.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForFunction(() => /10%/.test(document.querySelector("#strength-out").textContent)); await idle(page);
  assert.match(await text(page, "#try-stamp"), /Still not safe|Exposed/); assert.match(await text(page, "#try-verdict"), /a person might read it|read it exactly|best guess|got \d+ of/);
});

test("the sample stays hidden until the visitor asks for it, and what they type is theirs to see", async () => {
  const page = await open("try"); await until(page, "#try-verdict", "Our AI read it exactly");
  const dots = () => page.evaluate(() => getComputedStyle(document.querySelector("#secret")).webkitTextSecurity);
  assert.equal(await dots(), "disc"); await page.click("#show"); assert.equal(await dots(), "none");
  await page.click("#make-up"); assert.equal(await dots(), "disc"); await page.focus("#show"); assert.equal(await dots(), "disc");
  await page.fill("#secret", "Mara Ellison"); await page.focus("#strength"); assert.equal(await dots(), "none");
});

// Two blurred lines, one close below the other, on white or on a cloudy photo. Returns a way to drag a box on them.
async function openTwo(page, { cloudy = false, gap = 38, first = true }) {
  const bytes = await page.evaluate(async a => {
    const c = new OffscreenCanvas(900, 500), g = c.getContext("2d"); await document.fonts.load('28px "Open Sans"');
    g.fillStyle = a.cloudy ? "#7f957f" : "#fff"; g.fillRect(0, 0, 900, 500);
    if (a.cloudy) { g.filter = "blur(14px)"; for (let i = 0; i < 500; i++) { g.fillStyle = `hsl(110 ${8 + i % 9}% ${46 + i * 7 % 13}%)`; g.fillRect(i * 6151 % 900, i * 3571 % 500, 40, 40); } }
    g.filter = "blur(5px)"; g.fillStyle = a.cloudy ? "#fff" : "#1c2330"; g.font = '28px "Open Sans"';
    if (a.first) g.fillText("Maria Example", 250, 200); g.fillText("(212) 555-0147", 250, 200 + a.gap);
    return Array.from(new Uint8Array(await (await c.convertToBlob()).arrayBuffer()));
  }, { cloudy, gap, first });
  await page.setInputFiles("#file", { name: "two.png", mimeType: "image/png", buffer: Buffer.from(bytes) }); await idle(page);
  return async (x, y, w, h) => {
    const b = await page.locator("#pic-canvas").boundingBox(), k = b.width / 900;
    await page.mouse.move(b.x + x * k, b.y + y * k); await page.mouse.down(); await page.mouse.move(b.x + (x + w) * k, b.y + (y + h) * k, { steps: 5 }); await page.mouse.up(); await idle(page);
  };
}
const verdictOf = async page => await text(page, "#pic-stamp") + " " + await text(page, "#pic-verdict");

test("covering the same place twice can't turn a doubtful cover into a sure one", async () => {
  const page = await open("picture", { size: { width: 1366, height: 1000 } }), drag = await openTwo(page, { cloudy: true, gap: 45 });
  for (const more of [0, 3, 6]) {
    await drag(240 - more, 176 - more, 260 + 2 * more, 40 + 2 * more); await page.click("#fix");
    assert.match(await verdictOf(page), /Not sure/, `box ${more} px larger`);
  }
});

test("a box on empty space covers nothing and says so, and one that touches the glow hides the line", async () => {
  const page = await open("picture", { size: { width: 1366, height: 1000 } });
  let drag = await openTwo(page, { first: false }); await drag(250, 330, 220, 40); await page.click("#fix");
  assert.doesNotMatch(await verdictOf(page), /Covered|none of them/); assert.match(await verdictOf(page), /anything in this box/i);
  drag = await openTwo(page, { first: false }); await drag(250, 250, 220, 40); await page.click("#fix");
  if (/^Covered/.test(await verdictOf(page))) assert.equal((await traces(page, [255, 255, 255])).odd, 0);
});

test("a cover never ends partway through the next line", async () => {
  const page = await open("picture", { size: { width: 1366, height: 1000 } });
  for (const shape of ["line", "box"]) for (const gap of [36, 40, 46, 54, 64, 90]) {
    const drag = await openTwo(page, { gap }); await page.check(`[name=shape][value=${shape}]`);
    await drag(246, 176, 200, 32); await page.click("#fix"); assert.match(await verdictOf(page), /^Covered/, `${shape}, ${gap} px apart`);
    const { odd } = await traces(page, [255, 255, 255]); assert.ok(odd === 0 || odd > 4000, `${shape}, ${gap} px apart: ${odd} pixels of the next line left`);
  }
});

test("the lines above and below stay readable when a clean gap parts them from the text", async () => {
  const page = await open("picture", { size: { width: 1366, height: 1000 } });
  for (const shape of ["line", "box"]) for (const gap of [64, 90]) {
    const drag = await openTwo(page, { gap }); await page.check(`[name=shape][value=${shape}]`);
    await drag(246, 176, 200, 32); await page.click("#fix"); assert.match(await verdictOf(page), /^Covered/);
    const { odd } = await traces(page, [255, 255, 255]); assert.ok(odd > 4000, `${shape}, ${gap} px apart: the next line was hidden too`);
  }
});

test("the picture stays still while a box is drawn, even at the bottom of the page", async () => {
  const page = await open("picture", { size: { width: 1366, height: 700 } }); await until(page, "#pic-verdict", "This can be read");
  await page.evaluate(() => scrollTo(0, 1e6)); const top = () => page.evaluate(() => document.querySelector("#pic-canvas").getBoundingClientRect().top);
  const b = await page.locator("#pic-canvas").boundingBox(), before = await top();
  await page.mouse.move(b.x + 100, b.y + 300); await page.mouse.down(); await page.mouse.move(b.x + 300, b.y + 330, { steps: 3 }); await page.mouse.move(b.x + 420, b.y + 350, { steps: 3 });
  assert.equal(await top(), before); await page.mouse.up(); await idle(page); assert.equal(await top(), before);
});

test("on a phone the cover is in view after pressing the button, and an early press keeps the opening blur", async () => {
  const page = await open("try", { size: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await page.tap("#cover-it"); await page.waitForTimeout(900);
  assert.ok(await page.evaluate(() => { const r = document.querySelector("#try-window").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
  const context = await browser.newContext({ viewport: { width: 1366, height: 800 } }), other = await context.newPage(); await other.goto(`${SITE}/#try`);
  await other.waitForFunction(() => /guess/.test(document.querySelector("#try-stamp").innerText)); await other.click("#show"); await other.waitForTimeout(600);
  assert.match(await text(other, "#strength-out"), /27%/); await context.close();
});

test("coarse blocks beside the cover are hidden too, even when the box is drawn too small", async () => {
  const page = await open("picture", { size: { width: 1366, height: 1000 } }); await idle(page);
  const bytes = await page.evaluate(async () => {
    const c = new OffscreenCanvas(900, 520), g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, 900, 520);
    const row = (x, y, size, n) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgb(${220 + i * 5 % 11},${221 + i * 5 % 11},${224 + i * 5 % 11})`; g.fillRect(x + i * size, y, size, size); } };
    row(180, 200, 54, 8); row(160, 259, 36, 10);
    return Array.from(new Uint8Array(await (await c.convertToBlob()).arrayBuffer()));
  });
  for (const shape of ["line", "box"]) for (const [x, y, w, h] of [[158, 270, 360, 12], [200, 262, 60, 28], [156, 255, 370, 44]]) {
    await page.setInputFiles("#file", { name: "blocks.png", mimeType: "image/png", buffer: Buffer.from(bytes) }); await idle(page);
    const b = await page.locator("#pic-canvas").boundingBox(), k = b.width / 900; await page.check(`[name=shape][value=${shape}]`);
    await page.mouse.move(b.x + x * k, b.y + y * k); await page.mouse.down(); await page.mouse.move(b.x + (x + w) * k, b.y + (y + h) * k, { steps: 4 }); await page.mouse.up(); await page.click("#fix");
    if (!/^Covered/.test(await text(page, "#pic-verdict"))) continue;
    const { odd } = await traces(page, [255, 255, 255]); assert.ok(odd === 0 || odd === 54 * 54 * 8, `${shape} ${x},${y}: ${odd} pixels left`);
  }
});

});
