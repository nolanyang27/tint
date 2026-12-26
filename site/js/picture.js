// Check a picture. The worker answers with numbers only, so hidden text never reaches this file.
import { ask, latest } from "./engine.js";
import { KINDS, makeUp } from "./kinds.js";
import { gaussianBlur } from "../core/core.js";
import { about } from "./numbers.js";
import { drawStamp } from "./stamp.js";
const $ = id => document.getElementById(id);
const MOST_PIXELS = 16e6;
const grayOf = d => { const g = new Float32Array(d.length / 4); for (let i = 0; i < g.length; i++) g[i] = Math.round(0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]); return g; };

export function startPicture(config, ready) {
  const view = $("pic-canvas"), x = view.getContext("2d"), stamp = $("pic-stamp"), verdict = $("pic-verdict"), hint = $("pic-hint"), kind = $("pic-kind");
  const work = document.createElement("canvas"), wx = work.getContext("2d", { willReadFrequently: true });
  let original = null, mark = null, covered = false, drag = null, alive = false;
  for (const [k, v] of Object.entries(KINDS)) kind.append(new Option(v.label, k));

  function load(source, w, h) {
    const f = Math.min(1, Math.sqrt(MOST_PIXELS / (w * h)));
    work.width = view.width = Math.round(w * f); work.height = view.height = Math.round(h * f);
    wx.drawImage(source, 0, 0, work.width, work.height);
    original = wx.getImageData(0, 0, work.width, work.height);
    mark = null; covered = false; refresh();
  }
  function refresh() {
    $("fix").hidden = $("cover-shape").hidden = $("pic-what").hidden = covered; $("after").hidden = !covered; $("fix").disabled = !mark;
    if (!mark && !covered) { drawStamp(stamp, {}, "Drag a box around the blurred part"); verdict.textContent = ""; }
    draw();
  }
  function draw() {
    x.drawImage(work, 0, 0);
    if (!mark || covered) return;
    const unit = work.width / (view.clientWidth || work.width);
    x.lineWidth = 3 * unit; x.strokeStyle = "#d1263a"; x.strokeRect(mark.x, mark.y, mark.w, mark.h);
  }
  const clean = m => { const a = Math.max(0, Math.min(m.x, m.x + m.w)), b = Math.max(0, Math.min(m.y, m.y + m.h)), c = Math.min(work.width, Math.max(m.x, m.x + m.w)), d = Math.min(work.height, Math.max(m.y, m.y + m.h)); return { x: Math.round(a), y: Math.round(b), w: Math.round(c - a), h: Math.round(d - b) }; };

  const measure = latest(async () => {
    if (!alive || !mark || covered) return;
    const m = mark, k = kind.value;
    const r = await ask("risk", { gray: grayOf(wx.getImageData(m.x, m.y, m.w, m.h).data), w: m.w, h: m.h, kind: k });
    if (m !== mark || covered) return;
    drawStamp(stamp, { ...r, kind: k });
    verdict.textContent = r.empty ? "There's nothing in this box. Drag it over the blurred part."
      : r.left <= 1000 ? `This can be read. Our AI narrows it to ${r.left < 1.5 ? "one" : about(r.left)} ${r.left < 1.5 ? KINDS[k].one : KINDS[k].many}.`
      : r.left < r.total * 0.9 ? "This leaks. Our AI rules out most of the possibilities."
      : "Our AI couldn't narrow this down. That doesn't make blur safe, so cover it anyway.";
  });

  function fix() {
    const em = mark.h / 1.5, tall = Math.ceil(Math.max(config.cover.heightEm * em, mark.h * 1.25)), y = Math.max(0, Math.round(mark.y + mark.h / 2 - tall / 2));
    const wide = Math.round(config.cover.widthEm * em), left = Math.max(0, Math.round(mark.x - 0.75 * em));
    const box = document.querySelector("[name=shape]:checked").value === "box" && mark.x + mark.w <= left + wide;
    const area = box ? { x: left, y, w: Math.min(wide, work.width - left) } : { x: 0, y, w: work.width };
    area.h = Math.min(tall, work.height - y);
    wx.fillStyle = `rgb(${config.cover.color})`; wx.fillRect(area.x, area.y, area.w, area.h);
    covered = true; refresh();
    hint.textContent = "Another secret in this picture? Drag a box around it.";
    ask("cover", { gray: grayOf(wx.getImageData(area.x, area.y, area.w, area.h).data), w: area.w, h: area.h, fontPx: em, kind: kind.value }).then(r => {
      drawStamp(stamp, { ...r, kind: kind.value });
      verdict.textContent = r.flat ? "Covered. The pixels underneath are gone from this picture." : "The cover didn't apply. Start over and try again.";
      $("download").focus({ preventScroll: true });
    });
  }

  // drawing the box: pointer, then keyboard
  const spot = e => { const b = view.getBoundingClientRect(); return { x: (e.clientX - b.left) * work.width / b.width, y: (e.clientY - b.top) * work.height / b.height }; };
  view.onpointerdown = e => { view.setPointerCapture(e.pointerId); const p = spot(e); drag = p; };
  view.onpointermove = e => { if (!drag) return; const p = spot(e); if (Math.hypot(p.x - drag.x, p.y - drag.y) < 4) return; covered = false; hint.textContent = ""; mark = clean({ x: drag.x, y: drag.y, w: p.x - drag.x, h: p.y - drag.y }); refresh(); };
  view.onpointerup = view.onpointercancel = () => { if (drag && mark && (mark.w < 8 || mark.h < 8)) { mark = null; refresh(); } drag = null; measure(); };
  view.onkeydown = e => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault(); covered = false;
    const step = Math.max(2, Math.round(work.width / 150));
    mark ??= { x: Math.round(work.width * .3), y: Math.round(work.height * .4), w: Math.round(work.width * .3), h: Math.round(work.width * .05) };
    const m = { ...mark };
    if (e.shiftKey) { m.w = Math.max(8, m.w + d[0] * step); m.h = Math.max(8, m.h + d[1] * step); }
    else { m.x = Math.min(work.width - m.w, Math.max(0, m.x + d[0] * step)); m.y = Math.min(work.height - m.h, Math.max(0, m.y + d[1] * step)); }
    mark = clean(m); refresh(); measure();
  };

  kind.onchange = () => measure();
  $("fix").onclick = fix;
  $("undo").onclick = () => { wx.putImageData(original, 0, 0); covered = false; mark = null; hint.textContent = ""; refresh(); };
  const png = () => new Promise(done => work.toBlob(done, "image/png"));   // re-encoded from pixels, so no metadata comes along
  $("download").onclick = async () => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(await png()); a.download = "covered.png"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000); hint.textContent = "Saved as covered.png, with location and camera details removed.";
  };
  $("copy").onclick = async () => {
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": png() })]); hint.textContent = "Copied. Paste it into your message."; }
    catch { hint.textContent = "This browser won't copy pictures. Download it instead."; }
  };

  async function open(file) {
    if (!file) return;
    try { const b = await createImageBitmap(file); load(b, b.width, b.height); b.close(); hint.textContent = ""; }
    catch { hint.textContent = "This file isn't a picture your browser can open. Try a PNG or JPEG."; }
  }
  $("file").onchange = e => { open(e.target.files[0]); e.target.value = ""; };
  const sheet = $("sheet");
  sheet.ondragover = e => { e.preventDefault(); sheet.classList.add("drop"); };
  sheet.ondragleave = () => sheet.classList.remove("drop");
  sheet.ondrop = e => { e.preventDefault(); sheet.classList.remove("drop"); open(e.dataTransfer.files[0]); };
  addEventListener("paste", e => { if ($("picture").hidden) return; const f = [...(e.clipboardData?.files ?? [])][0]; if (f) { e.preventDefault(); open(f); } });
  new ResizeObserver(draw).observe(sheet);

  Promise.all([400, 600].map(w => document.fonts.load(`${w} 28px Archivo`)).concat(document.fonts.load('28px "Inter"'))).then(() => {
    const s = ticket(config); load(s.canvas, s.canvas.width, s.canvas.height); mark = s.mark; refresh(); measure();
  });
  ready.then(() => { alive = true; measure(); }).catch(() => { verdict.textContent = "Our AI didn't load. You can still cover and save the picture."; });
  return { shown: draw };
}

// A made-up support ticket with a made-up phone number, blurred the way a screenshot tool would do it.
function ticket(config) {
  const c = document.createElement("canvas"); c.width = 1080; c.height = 700;
  const g = c.getContext("2d", { willReadFrequently: true }), px = 28;
  const text = (t, x, y, size = px, color = "#1c2330", weight = 400) => { g.font = `${weight} ${size}px Inter`; g.fontKerning = "none"; g.fillStyle = color; g.fillText(t, x, y); };
  g.fillStyle = "#fff"; g.fillRect(0, 0, 1080, 700);
  g.fillStyle = "#eef0f3"; g.fillRect(0, 0, 1080, 84);
  text("Ticket 4821", 48, 53, 30); text("Open", 960, 53, 26, "#1b7a43");
  text("Can't sign in after changing phones", 48, 158, 40);
  const rows = [["Customer", "M. Ellison"], ["Phone", null], ["Plan", "Family, yearly"], ["Device", "Tablet, version 9.2"]];
  let mark;
  rows.forEach(([a, b], i) => {
    const y = 236 + i * 62;
    text(a, 48, y, px, "#5d6675");
    if (b) return text(b, 250, y);
    let s; do s = makeUp("card"); while (!s.startsWith("("));
    text(s, 250, y);
    const w = Math.ceil(g.measureText(s).width), box = { x: 250 - 21, y: y - 31, w: w + 42, h: 42 };
    const d = g.getImageData(box.x, box.y, box.w, box.h), sigma = config.sampleBlur * px;
    for (let k = 0; k < 3; k++) {
      const plane = new Float32Array(box.w * box.h); for (let j = 0; j < plane.length; j++) plane[j] = d.data[4 * j + k];
      const soft = gaussianBlur(plane, box.w, box.h, sigma); for (let j = 0; j < plane.length; j++) d.data[4 * j + k] = Math.round(soft[j]);
    }
    g.putImageData(d, box.x, box.y); mark = box;
  });
  g.fillStyle = "#f4f6f9"; g.beginPath(); g.roundRect(48, 474, 984, 178, 14); g.fill();
  text("Hi, I got a new phone and the app won't take my code.", 78, 528);
  text("Could you call me on the number above? I tried three", 78, 572);
  text("times and now it says my account is locked.", 78, 616);
  return { canvas: c, mark };
}
