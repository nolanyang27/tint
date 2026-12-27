// Check a picture. The worker answers with numbers only, so hidden text never reaches this file.
import { ask, latest } from "./engine.js";
import { KINDS, makeUp } from "./kinds.js";
import { coverArea, linesIn } from "./cover.js";
import { gaussianBlur } from "../core/reader.js";
import { stamp } from "./stamp.js";
const $ = id => document.getElementById(id);
const MOST_PIXELS = 16e6;
const MOST_LINES = 8;        // lines checked in one box
// One plane of brightness. Colored text can match its background in gray, so use the channel where it stands out most.
// The drawn box decides which channel that is, and the same one is read a little way around it.
function planeOf(d, w, box) {
  const mix = [[0.299, 0.587, 0.114], [1, 0, 0], [0, 1, 0], [0, 0, 1]], planes = mix.map(([r, g, b]) => Float32Array.from({ length: d.length / 4 }, (_, i) => Math.round(r * d[4 * i] + g * d[4 * i + 1] + b * d[4 * i + 2])));
  const range = planes.map(p => { let lo = 255, hi = 0; for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) { const v = p[y * w + x]; if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; });
  const best = range.indexOf(Math.max(...range));
  return planes[range[best] > 1.3 * range[0] ? best : 0];
}

// Is the text in this box still crisp? Then the box is probably on the wrong line. Blurred text has no steep steps, and
// pixelated text has them only where one block meets the next.
function isSharp(plane, w, box) {
  const x0 = Math.max(0, Math.round(box.x + box.w * 0.1)), x1 = Math.round(box.x + box.w * 0.9), y0 = Math.round(box.y + box.h * 0.2), y1 = Math.round(box.y + box.h * 0.8);
  let lo = 255, hi = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const v = plane[y * w + x]; if (v < lo) lo = v; if (v > hi) hi = v; }
  if (hi - lo < 24) return false;
  let steep = 0, changes = 0, inked = 0;
  for (let x = x0 + 1; x < x1; x++) {
    let step = 0, ink = false;
    for (let y = y0; y < y1; y++) { step = Math.max(step, Math.abs(plane[y * w + x] - plane[y * w + x - 1])); ink ||= Math.abs(plane[y * w + x] - plane[y0 * w + x0]) > 0.2 * (hi - lo); }
    if (step > 0.5 * (hi - lo)) steep++;
    if (step > 0.03 * (hi - lo)) changes++;
    if (ink) inked++;
  }
  return inked > 0 && steep > 0.47 * inked && changes > 0.6 * inked;
}

export function startPicture(config, ready) {
  const view = $("pic-canvas"), x = view.getContext("2d"), meter = $("pic-stamp"), verdict = $("pic-verdict"), hint = $("pic-hint"), kind = $("pic-kind");
  const work = document.createElement("canvas"), wx = work.getContext("2d", { willReadFrequently: true });
  let warned = false, original = null, mark = null, covered = false, edited = false, drag = null, used = false, ai = "loading", doubts = [], lossy = false, own = false;
  for (const [k, v] of Object.entries(KINDS)) kind.append(new Option(v.label, k));

  const openWords = $("open-hint").textContent, screen = $("picture");
  addEventListener("resize", () => { screen.style.minHeight = ""; });
  function load(source, w, h) {
    const f = Math.min(1, Math.sqrt(MOST_PIXELS / (w * h)));
    work.width = view.width = Math.round(w * f); work.height = view.height = Math.round(h * f);
    screen.style.minHeight = ""; $("sheet").classList.toggle("tall", h > 3 * w);   // a long scrolling screenshot keeps its width and scrolls
    $("open-hint").classList.remove("wrong");
    $("open-hint").textContent = f < 1 ? `That picture is very large, so we're working on a ${work.width} by ${work.height} copy.` : openWords;
    wx.fillStyle = "#fff"; wx.fillRect(0, 0, work.width, work.height);   // see-through pictures are shown on white
    wx.drawImage(source, 0, 0, work.width, work.height);
    original = wx.getImageData(0, 0, work.width, work.height);
    reset();
  }
  function reset() { mark = null; doubts = []; covered = edited = warned = false; hint.textContent = ""; refresh(); }
  function refresh() {
    $("fix").hidden = $("cover-shape").hidden = $("pic-what").hidden = covered; $("after").hidden = !edited; $("fix").disabled = !mark; warned = false;
    $("act").classList.toggle("reach", used && (!!mark || covered));
    if (!mark && !covered) { stamp.wait(meter, "Drag a box around the blurred part"); verdict.textContent = ""; }
    else if (!covered) unchecked();
    draw();
  }
  // A new box has no answer yet, so nothing said about an earlier one may stay up.
  function unchecked() {
    if (ai === "ready") { stamp.wait(meter, "Checking this box"); verdict.textContent = ""; }
    else if (ai === "loading") { stamp.wait(meter, "Our AI is still loading"); verdict.textContent = "Not checked yet. You can already cover it."; }
    else { stamp.unknown(meter); verdict.textContent = "Not checked, because our AI didn't load. Cover it anyway."; }
  }
  function draw() {
    x.drawImage(work, 0, 0);
    if (!mark || covered) return;
    const unit = work.width / (view.clientWidth || work.width);
    x.lineWidth = 3 * unit; x.strokeStyle = "#d1263a"; x.strokeRect(mark.x, mark.y, mark.w, mark.h);
  }
  // On a phone the answer sits over the bottom of the screen, so keep the marked line above it.
  function clear() {
    const low = view.getBoundingClientRect().top + (mark.y + mark.h) * view.clientHeight / work.height, bar = $("act").getBoundingClientRect();
    if (getComputedStyle($("act")).position === "fixed" && low > bar.top - 24) scrollBy({ top: low - bar.top + 24 });
  }
  const clean = m => { const a = Math.max(0, Math.min(m.x, m.x + m.w)), b = Math.max(0, Math.min(m.y, m.y + m.h)), c = Math.min(work.width, Math.max(m.x, m.x + m.w)), d = Math.min(work.height, Math.max(m.y, m.y + m.h)); const x = Math.round(a), y = Math.round(b); return { x, y, w: Math.round(c) - x, h: Math.round(d) - y }; };

  const measure = latest(async () => {
    if (ai !== "ready" || !mark || covered) return;
    const m = mark, k = kind.value, out = Math.round(Math.max(40, 1.5 * m.h));
    if (!m.w || !m.h) return;
    const x0 = Math.max(0, m.x - out), y0 = Math.max(0, m.y - out), w = Math.min(work.width, m.x + m.w + out) - x0, h = Math.min(work.height, m.y + m.h + out) - y0;
    const box = { x: m.x - x0, y: m.y - y0, w: m.w, h: m.h };
    const plane = planeOf(wx.getImageData(x0, y0, w, h).data, w, box);
    // Several lines in one box are checked one at a time, and the page shows the one that leaks most.
    const { lines } = linesIn(original, m, lossy), boxes = lines.length > 1 ? lines.slice(0, MOST_LINES).map(l => ({ x: l.x - x0, y: Math.max(0, l.y - y0), w: l.w, h: l.h })).map(l => ({ ...l, h: Math.min(l.h, h - l.y) })) : [box];
    const fits = r => !r.empty && r.fit >= config.leastFit, sharp = boxes.some(b => isSharp(plane, w, b)), stale = () => m !== mark || covered || kind.value !== k;
    const checks = [], one = r => fits(r) && r.left < 1.5;
    for (const box of boxes) { checks.push({ box, as: k, r: await ask("risk", { gray: plane, w, h, box, kind: k }) }); if (stale()) return; }
    // Not what the visitor said, or the first guess on the list. Try the other kinds, and take one only if it's a clear match.
    // Once a line needs a single guess, no other line can be worse.
    for (const c of checks) if (!c.r.empty && !fits(c.r) && !sharp && !checks.some(d => one(d.r))) {
      stamp.wait(meter, "Trying other kinds of text");
      for (const other of Object.keys(KINDS)) if (other !== k && other !== "any") {
        const r = await ask("risk", { gray: plane, w, h, box: c.box, kind: other }); if (stale()) return;
        if (!r.empty && r.fit >= config.leastFitOther && r.left <= config.trustCountsUpTo && (c.as === k || r.left < c.r.left)) { c.r = r; c.as = other; }
      }
    }
    const { r, as: found } = checks.reduce((a, b) => b.r.empty ? a : a.r.empty || (fits(a.r) !== fits(b.r) ? fits(b.r) : b.r.left < a.r.left) ? b : a);
    if (found !== k) kind.value = found;
    const rest = lines.length > boxes.length ? ` We checked only the first ${boxes.length} of the ${lines.length} lines in your box.` : "";
    const many = boxes.length > 1 ? `Your box holds ${lines.length} lines. This is the worst one we found. ` : "";
    if (r.empty) { stamp.unknown(meter); verdict.textContent = "Our AI found nothing it can check here. If something is hidden in this box, cover it anyway." + rest; }
    else if (sharp) { stamp.plain(meter); verdict.textContent = boxes.length > 1 ? "Some of the text in your box isn't blurred at all. Cover it all, or draw a smaller box." : "Is your box on the blurred part? Move it there, or cover this text as it is."; }
    else if (!fits(r)) { stamp.unknown(meter); verdict.textContent = `We couldn't match this to any kind of text we know. ${k === "any" ? "Cover it anyway." : "Cover it anyway, or pick \"Password or anything else\" below to check it."} Already sent it? If it's a password or a code, change it.` + rest; }
    else if (stamp.guesses(meter, found, r.left, config.trustCountsUpTo), r.left <= config.trustCountsUpTo) verdict.textContent = `${many}${found !== k ? `It looks like ${/^[aeiou]/.test(KINDS[found].one) ? "an" : "a"} ${KINDS[found].one}. ` : ""}This can be read. Cover it before you send it. Already sent it? Treat it as leaked.${rest}`;
    else verdict.textContent = "That doesn't make blur safe, so cover it anyway. Already sent it? If it's a password or a code, change it." + rest;
  });
  // No AI needed: the cover is checked on the pixels themselves, right away.
  function fix() {
    const k = kind.value, shape = document.querySelector("[name=shape]:checked").value;
    // Always measured on the picture as it was opened. An earlier cover's flat color would look like clean background.
    const area = coverArea(original, mark, { ...config.cover, shape, lossy });
    if (area.blank) { stamp.wait(meter, "Drag the box around the blurred part"); verdict.textContent = "We can't see anything in this box, so nothing was covered. If you can, drag a bigger box."; return; }
    wx.fillStyle = `rgb(${config.cover.color})`; wx.fillRect(area.x, area.y, area.w, area.h);
    const now = wx.getImageData(area.x, area.y, area.w, area.h).data;
    const solid = now.every((v, i) => v === (i % 4 === 3 ? 255 : config.cover.color[i % 4]));
    const good = solid && area.sure && !area.framed && !area.cut, inside = d => d.x >= area.x && d.y >= area.y && d.x + d.w <= area.x + area.w && d.y + d.h <= area.y + area.h;
    const sharp = isSharp(planeOf(original.data, work.width, mark), work.width, mark);
    doubts = doubts.filter(d => !inside(d)); if (!good) doubts.push(area);
    covered = edited = used = true; refresh();
    if (good && doubts.length) {
      stamp.edges(meter);
      verdict.textContent = "This one is covered, but something may still show beside an earlier cover in this picture.";
      hint.textContent = "Look closely at the earlier one, or start over.";
    } else if (good) {
      stamp.covered(meter, k);
      verdict.textContent = "Covered. The pixels underneath are gone from this picture.";
      const why = shape !== "box" || area.w < work.width ? "" : area.loose ? "Nothing else starts where this text does, so the place of a box could show how long it is. We covered the whole line. " : "The fixed-size box didn't fit here, so we covered the whole line. ";
      hint.textContent = why + (area.shaped && area.more ? "The shape around the text is covered too, because its width shows how long the text is. " : area.more ? "To be sure nothing shows, this cover takes in the lines next to it too. " : area.grew ? "We made the cover taller so nothing of the text shows. It can hide parts of the lines next to it. " : "") + (area.h > 2.5 * mark.h && area.h > mark.h + 80 ? "This cover is much taller than your box, so check that it doesn't hide too much. " : "") + (sharp ? "The text you covered wasn't blurred. If something blurred still shows, drag a box around that too." : "Another secret in this picture? Drag a box around it.");
    } else {
      stamp.edges(meter);
      verdict.textContent = area.framed ? "The text is covered, but the shape around it still shows. Its width can give away the length." : area.cut ? "This cover ends partway through something next to it. Start over with a taller box." : "We covered your box, but on this background we can't tell if something still shows beside it. Look closely before you send it.";
      hint.textContent = area.framed ? "Drag a box around the whole shape and cover it too." : area.cut ? "" : "That happens on photos and strong color fades. Start over with a bigger box to cover more.";
    }
    $("download").focus({ preventScroll: true });
  }

  // drawing the box: pointer, then keyboard
  const spot = e => { const b = view.getBoundingClientRect(); return { x: (e.clientX - b.left) * work.width / b.width, y: (e.clientY - b.top) * work.height / b.height }; };
  // The words beside the picture change while a box is drawn. Hold the page's height, or the picture could move under the pointer.
  view.onpointerdown = e => { screen.style.minHeight = `${screen.offsetHeight}px`; view.setPointerCapture(e.pointerId); drag = { ...spot(e), before: mark }; };
  view.onpointermove = e => { if (!drag) return; const p = spot(e), unit = work.width / view.clientWidth; if (Math.hypot(p.x - drag.x, p.y - drag.y) < 6 * unit) return; if (!drag.moved && e.pointerType !== "mouse" && Math.abs(p.x - drag.x) < Math.abs(p.y - drag.y)) return;   // that finger is scrolling
    covered = false; used = true; hint.textContent = ""; drag.moved = true; mark = clean({ x: drag.x, y: drag.y, w: p.x - drag.x, h: p.y - drag.y }); refresh(); };
  view.onpointerup = e => {
    if (drag?.moved) {
      if (mark.h < mark.w && e.pointerType !== "mouse") mark = aroundLine(mark);
      if (mark.w < 8 || mark.h < 8) mark = null;
      refresh(); measure(); if (mark) clear();
    }
    drag = null;
  };
  view.onpointercancel = () => { if (drag?.moved) { mark = drag.before; refresh(); measure(); } drag = null; };
  // A finger swipe is a rough line through the text, so take in the rest of that line.
  function aroundLine(m) {
    const d = wx.getImageData(m.x, 0, Math.max(1, m.w), work.height).data, W = Math.max(1, m.w);
    const busy = y => { for (let k = 0; k < 3; k++) { let lo = 255, hi = 0; for (let x = 0; x < W; x++) { const v = d[4 * (y * W + x) + k]; if (v < lo) lo = v; if (v > hi) hi = v; } if (hi - lo > 6) return true; } return false; };
    let a = m.y, b = m.y + m.h; const most = work.width / 8;
    while (a > 0 && m.y - a < most && busy(a - 1)) a--;
    while (b < work.height && b - m.y - m.h < most && busy(b)) b++;
    const pad = Math.round((b - a) * 0.18);
    return clean({ x: m.x, y: a - pad, w: m.w, h: b - a + 2 * pad });
  }
  view.onkeydown = e => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault(); covered = false; used = true;
    const step = Math.max(2, Math.round(work.width / 150));
    mark ??= { x: Math.round(work.width * .3), y: Math.round(work.height * .4), w: Math.round(work.width * .3), h: Math.round(work.width * .05) };
    const m = { ...mark };
    if (e.shiftKey) { m.w = Math.max(8, m.w + d[0] * step); m.h = Math.max(8, m.h + d[1] * step); }
    else { m.x = Math.min(work.width - m.w, Math.max(0, m.x + d[0] * step)); m.y = Math.min(work.height - m.h, Math.max(0, m.y + d[1] * step)); }
    mark = clean(m); refresh(); measure();
  };

  kind.onchange = () => measure();
  $("fix").onclick = fix;
  $("undo").onclick = () => { wx.putImageData(original, 0, 0); reset(); view.focus({ preventScroll: true }); };
  const png = () => new Promise(done => work.toBlob(done, "image/png"));   // re-encoded from pixels, so no metadata comes along
  // A box that was drawn but not covered would go out readable, so say so once.
  const forgot = () => { if (!mark || covered || warned) return false; warned = true; hint.textContent = "The box you just drew isn't covered yet. Cover it, or press again to go on without it."; return true; };
  $("download").onclick = async () => {
    if (forgot()) return;
    const a = document.createElement("a"); a.href = URL.createObjectURL(await png()); a.download = "covered.png"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000); hint.textContent = "Saved as covered.png, with location and camera details removed.";
  };
  $("copy").onclick = async () => {
    if (forgot()) return;
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": png() })]); hint.textContent = "Copied. Paste it into your message."; }
    catch { hint.textContent = "Your browser didn't let us copy the picture. Save it instead."; }
  };

  async function open(file) {
    if (!file) return;
    try { const b = await createImageBitmap(file); lossy = await addsSpeckle(file); own = true; load(b, b.width, b.height); b.close(); $("pic-example").hidden = true; }
    catch { $("open-hint").classList.add("wrong"); $("open-hint").textContent = "This file isn't a picture your browser can open. Try a PNG or JPEG."; }
  }
  $("file").onchange = e => { open(e.target.files[0]); e.target.value = ""; };
  const sheet = $("sheet");
  // Catch drops anywhere, so a near miss doesn't make the browser leave the page.
  addEventListener("dragover", e => { e.preventDefault(); sheet.classList.add("drop"); });
  addEventListener("dragleave", e => { if (!e.relatedTarget) sheet.classList.remove("drop"); });
  addEventListener("drop", e => { e.preventDefault(); sheet.classList.remove("drop"); if (!$("picture").hidden) open(e.dataTransfer.files[0]); });
  addEventListener("paste", e => { if ($("picture").hidden) return; const f = [...(e.clipboardData?.files ?? [])][0]; if (f) { e.preventDefault(); open(f); } });
  new ResizeObserver(draw).observe(sheet);

  Promise.all([400, 600].map(w => document.fonts.load(`${w} 28px Archivo`)).concat(document.fonts.load('28px "Open Sans"'))).then(() => {
    if (own) return;                               // the visitor was faster than the fonts
    const s = ticket(config); load(s.canvas, s.canvas.width, s.canvas.height); mark = s.mark; refresh(); measure();
  });
  ready.then(() => { ai = "ready"; }, () => { ai = "failed"; }).then(() => { refresh(); measure(); });
  return { shown: draw };
}

// JPEG and most WebP files change pixels a little when they're saved. The first bytes say which kind a file is.
async function addsSpeckle(file) {
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer()), word = i => String.fromCharCode(...b.slice(i, i + 4));
  return b[0] === 0xff && b[1] === 0xd8 || word(8) === "WEBP" && word(12) !== "VP8L";
}

// A made-up support ticket with a made-up phone number, blurred the way a screenshot tool would do it.
// Small screens get a narrow one, so its text stays readable.
function ticket(config) {
  const small = innerWidth < 760, W = small ? 640 : 1080, H = 680, left = small ? 28 : 48, at = small ? 190 : 250;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true }), px = 28;
  const text = (t, x, y, size = px, color = "#1c2330", weight = 400) => { g.font = `${weight} ${size}px "Open Sans"`; g.fontKerning = "none"; g.fillStyle = color; g.fillText(t, x, y); };
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#eef0f3"; g.fillRect(0, 0, W, 84);
  text("Ticket 4821", left, 53, 30); text("Open", W - left - 72, 53, 26, "#1b7a43");
  text(small ? "Can't sign in on new phone" : "Can't sign in after changing phones", left, 158, 40);
  let mark;
  [["Priority", "Normal"], ["Phone", null], ["Plan", "Family, yearly"]].forEach(([a, b], i) => {
    const y = 238 + i * 92;
    text(a, left, y, px, "#5d6675");
    if (b) return text(b, at, y);
    let s; do s = makeUp("card"); while (!s.startsWith("("));
    text(s, at, y);
    const w = Math.ceil(g.measureText(s).width), box = { x: at - 21, y: y - 31, w: w + 42, h: 42 };
    const d = g.getImageData(box.x, box.y, box.w, box.h), sigma = config.sampleBlur * px;
    for (let k = 0; k < 3; k++) {
      const plane = new Float32Array(box.w * box.h); for (let j = 0; j < plane.length; j++) plane[j] = d.data[4 * j + k];
      const soft = gaussianBlur(plane, box.w, box.h, sigma); for (let j = 0; j < plane.length; j++) d.data[4 * j + k] = Math.round(soft[j]);
    }
    g.putImageData(d, box.x, box.y); mark = box;
  });
  g.fillStyle = "#f4f6f9"; g.beginPath(); g.roundRect(left, 474, W - 2 * left, 178, 14); g.fill();
  (small ? ["Hi, I got a new phone, and now the", "app won't take my code. Could you", "please call me on that number?"]
    : ["Hi, I got a new phone and the app won't take my code.", "Could you call me on the number above? I tried three", "times and now it says my account is locked."]).forEach((t, i) => text(t, left + (small ? 22 : 30), 528 + 44 * i));
  return { canvas: c, mark };
}
