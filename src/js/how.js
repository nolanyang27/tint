import { ask } from "./engine.js";
import { count, about } from "./numbers.js";
import { guessKind, everyone, KINDS } from "./kinds.js";
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

export function startHow(config, ready, recorded) {
  boxes();
  results(config);
  thousand(recorded, config.start.strength);
  const list = $("steps");
  list.replaceChildren(el("li", {}, el("div", {}, el("p", { textContent: "Loading our AI. This happens once." }))));
  ready.then(async () => {
    const s = config.start, kind = guessKind(s.text);
    const { read, strip, W, H, T, P, charset } = await ask("explain", { text: s.text, opts: { font: s.font, fontPx: config.fontPx, hide: s.hide, strength: s.strength, kind, gridX: 0, gridY: 0 } });
    const answer = el("div", { className: "answer" }, el("span", { textContent: read.best }), el("small", { textContent: `${count(everyone(kind))} ${KINDS[kind].many} fit the format. ${read.left < 1.5 ? "Only 1 is" : `${about(read.left)} are`.replace(/^a/, "A")} still likely after looking at the picture.` }));
    list.replaceChildren(
      step("The AI gets the blurred picture", "It's told to expect a phone number, but not the typeface or a single character.", image(read.gray, read.w, read.h, v => v), "The blurred phone number"),
      step("It becomes a small gray strip", `Every line of text is shrunk to ${H} pixels tall, so letter size stops mattering.`, image(strip, W, H, v => 255 - 255 * Math.max(0, v), true), "The same picture, much smaller"),
      step("The network guesses, sliver by sliver", "Each column is one sliver. Darker means surer. Pale stretches are the gaps between letters.", heat(P, T, charset, read.best), "Grid of guesses: each column is one sliver of the picture, each row one character"),
      step("The format settles close calls", "A phone number has ten digits, so answers that break the rule are thrown out. What's left is a short list that, by our AI's own estimate, holds the right one 9 times in 10.", answer));
  }).catch(() => list.replaceChildren(el("li", {}, el("p", { textContent: "Our AI didn't load. Refresh the page to try again." }))));
  return {};
}

function step(title, words, show, alt) {
  if (alt) { show.setAttribute("role", "img"); show.setAttribute("aria-label", alt); }
  return el("li", {}, el("div", {}, el("h2", { textContent: title }), el("p", { textContent: words })), el("div", { className: "show" }, show));
}
function image(v, w, h, map, crisp) {
  const c = el("canvas", { width: w, height: h }), x = c.getContext("2d"), d = x.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { d.data.fill(map(v[i]), 4 * i, 4 * i + 3); d.data[4 * i + 3] = 255; }
  x.putImageData(d, 0, 0); if (crisp) c.style.imageRendering = "pixelated";
  return c;
}
function heat(P, T, charset, best) {
  const K = charset.length + 1, rows = [...new Set([..."0123456789", ...best])].filter(c => c !== " ");
  const cell = Math.max(8, Math.round(880 / T)), rowH = 19, gutter = 34, c = el("canvas", { width: 2 * (gutter + T * cell), height: 2 * (rows.length * rowH) }), x = c.getContext("2d");
  x.scale(2, 2); x.font = "600 14px Archivo"; x.textBaseline = "middle"; x.textAlign = "center";
  rows.forEach((ch, r) => {
    x.fillStyle = "#525d7a"; x.fillText(ch, gutter / 2 - 4, (r + .55) * rowH);
    for (let t = 0; t < T; t++) {
      const p = P[t * K + charset.indexOf(ch) + 1], blank = P[t * K];
      x.fillStyle = "#e8edf7"; x.fillRect(gutter + t * cell, r * rowH, cell - 1, rowH - 1);
      x.globalAlpha = Math.min(1, p / Math.max(.15, 1 - blank * .85)); x.fillStyle = "#27408b"; x.fillRect(gutter + t * cell, r * rowH, cell - 1, rowH - 1); x.globalAlpha = 1;
    }
  });
  return c;
}

// The point about length, drawn with three made-up names.
function boxes() {
  const names = ["Al Yu", "Mara Ellison", "Bartholomew Fitzgerald"], ruler = document.createElement("canvas").getContext("2d");
  ruler.font = "19px Archivo";
  $("tight").replaceChildren(...names.map(n => { const i = el("i"); i.style.width = `${ruler.measureText(n).width}px`; return el("div", {}, "Name:", i); }));
  $("fixed").replaceChildren(...names.map(() => el("div", {}, "Name:", el("i"))));
}

// rows: { test, strength, right, low, high, before, n }, all out of 100 except n
function results({ results }) {
  if (!results.rows.length) return;
  const cell = (r, share, extra) => el("td", {}, el("i", { className: "share", style: `--share: ${share}%` }), el("b", { textContent: `${share}%` }), extra ? el("small", { textContent: extra }) : "");
  $("results").replaceChildren(
    el("h2", { textContent: "How often it reads the whole secret" }), el("p", { textContent: results.note }),
    el("table", {},
      el("thead", {}, el("tr", {}, ...["How it was hidden", "Our AI now", "Version 1"].map(t => el("th", { scope: "col", textContent: t })))),
      el("tbody", {}, ...results.rows.map(r => el("tr", {},
        el("th", { scope: "row" }, `${r.test} ${Math.round(r.strength * 100)}%`, el("small", { textContent: r.where ?? "" })),
        cell(r, r.right, `${r.low} to ${r.high}%, ${r.n} secrets`), cell(r, r.before))))),
    el("p", { textContent: results.apps }));
}

// 1,000 made-up secrets, recorded with this same reader by tools/thousand.mjs.
async function thousand(recorded, start) {
  const box = $("thousand"), data = await recorded;
  if (!data) return;
  const c = $("dots"), x = c.getContext("2d"), slider = $("dots-strength");
  let hide = "gauss";
  box.hidden = false;
  $("dots-note").textContent = `Recorded run: ${data.n.toLocaleString("en-US")} made-up phone numbers in ${data.fonts.join(", ")}, read by the same AI that runs on this page. The type is 32 pixels, normal text on a sharp screen, and the AI was told to expect a phone number. The table below uses other typefaces and mixes kinds of secrets and sizes, so its scores differ.`;
  function draw() {
    const k = +slider.value, bits = data[hide], cols = innerWidth < 760 ? 25 : 50, rowsN = Math.ceil(data.n / cols), size = 24;
    c.width = cols * size; c.height = rowsN * size;
    let n = 0;
    for (let i = 0; i < data.n; i++) {
      const on = bits[k][i] === "1"; n += on;
      x.fillStyle = on ? "#ffe45c" : "#3a55a6"; x.beginPath(); x.arc((i % cols + .5) * size, (Math.floor(i / cols) + .5) * size, on ? 8.5 : 5, 0, 7); x.fill();
    }
    const pct = Math.round(data.strengths[k] * 100);
    $("dots-count").textContent = `${n.toLocaleString("en-US")} of ${data.n.toLocaleString("en-US")} read exactly`;
    $("dots-out").textContent = `${hide === "gauss" ? "Blur" : "Blocks"} ${pct}% of letter size`;
    $("dots-low").hidden = n > data.n / 10;
    $("dots-search").textContent = hide === "gauss" ? "85% of 96 made-up numbers right at blur 54%" : "84% of 96 made-up numbers right at blocks of 57%";
    slider.setAttribute("aria-valuetext", `${pct} percent of letter size, ${n} of ${data.n} read exactly`);
  }
  slider.max = data.strengths.length - 1; const away = v => Math.abs(v - start); slider.value = data.strengths.indexOf(data.strengths.reduce((a, b) => away(b) < away(a) ? b : a));
  slider.oninput = draw;
  for (const r of box.querySelectorAll("[name=dots-hide]")) r.onchange = () => { hide = r.value; draw(); };
  addEventListener("resize", draw);
  draw();
}
