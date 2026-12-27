import { ask, latest, progress } from "./engine.js";
import { KINDS, guessKind, supported, makeUp } from "./kinds.js";
import { gaussianBlur, pixelate } from "../core/reader.js";
import { stamp } from "./stamp.js";
const $ = id => document.getElementById(id);

export function startTry(config, ready) {
  const s = { ...config.start, covered: false, gridX: 0, gridY: 0, shownKind: config.start.kind };
  const win = $("try-window"), canvas = $("try-canvas"), reading = $("try-reading"), verdict = $("try-verdict"), form = $("try-form");
  const secret = $("secret"), slider = $("strength"), font = $("font"), button = $("cover-it"), meter = $("try-stamp");
  let last = null, alive = false;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  secret.value = s.text; secret.maxLength = config.maxLength;
  for (const f of config.fonts) font.append(new Option(f.label, f.family, f.family === s.font, f.family === s.font));
  $("font-hint").textContent = config.fontsNote;
  form.elements.hide.value = s.hide;
  stamp.wait(meter, "Counting the guesses it takes");

  function setSlider() {
    const r = config.slider[s.hide];
    Object.assign(slider, { min: r.min, max: r.max, step: r.step });
    s.strength = Math.min(r.max, Math.max(r.min, s.strength)); slider.value = s.strength;
    $("ticks").replaceChildren(...config.tools[s.hide].filter(t => t.strength <= r.max).map(t => {
      const b = document.createElement("button"); b.type = "button"; b.textContent = t.name;
      b.title = `${t.name}'s default. ${config.toolsNote}`;
      b.setAttribute("aria-label", `Use ${t.name}'s default strength`);
      b.style.left = `${100 * (t.strength - r.min) / (r.max - r.min)}%`;
      b.onclick = () => { s.picked = true; s.strength = t.strength; slider.value = t.strength; label(); read(); };
      return b;
    }));
    label();
  }
  function label() {
    const px = s.strength * config.fontPx, part = Math.round(s.strength * 100);
    $("strength-out").textContent = s.hide === "gauss" ? `Blur ${part}% of letter size` : `Blocks ${part}% of letter size`;
    slider.setAttribute("aria-valuetext", `${part} percent of letter size, ${px.toFixed(1)} pixels`);
  }

  function paint(r) {
    canvas.width = r.w; canvas.height = r.h;
    const x = canvas.getContext("2d"), d = x.createImageData(r.w, r.h);
    for (let i = 0; i < r.gray.length; i++) { d.data[4 * i] = d.data[4 * i + 1] = d.data[4 * i + 2] = r.gray[i]; d.data[4 * i + 3] = 255; }
    x.putImageData(d, 0, 0);
    canvas.style.imageRendering = s.hide === "blocks" ? "pixelated" : "auto"; canvas.classList.toggle("soft", s.hide !== "blocks");
    fit(r);
  }
  function fit(r) {
    const scale = Math.min(win.clientWidth / r.w, win.clientHeight / r.h, 3.1);
    canvas.style.width = `${r.w * scale}px`; canvas.style.height = `${r.h * scale}px`;
    const size = Math.min(config.fontPx * scale * 0.86, reading.clientHeight / 1.26);
    reading.style.fontSize = `${size}px`;
    const at = middles(r.best, r.w);
    reading.replaceChildren(...r.chars.map((c, i) => {
      const b = document.createElement("b"); b.textContent = c.ch;
      b.style.left = `${at[i] * scale}px`;
      b.style.setProperty("--sure", `${Math.round(c.confidence * 100)}%`);
      b.classList.toggle("sure", c.confidence > 0.6);
      return b;
    }));
  }
  // Set each letter the AI read under the ink it came from, using the same typeface's own spacing.
  const ruler = document.createElement("canvas").getContext("2d");
  function middles(text, w) {
    ruler.font = `${config.fontPx}px "${s.font}"`; ruler.fontKerning = "none";
    const margin = 0.75 * config.fontPx, wide = n => ruler.measureText(text.slice(0, n)).width, all = wide(text.length) || 1;
    return [...text].map((_, i) => margin + (wide(i) + wide(i + 1)) / 2 / all * (w - 2 * margin));
  }
  function say(r, kind) {
    const truth = s.text;
    if (r.best === truth) return r.left <= config.trustCountsUpTo ? `${r.left < 1.5 ? `Our AI read it exactly from the ${s.hide === "gauss" ? "blur" : "blocks"}.` : "Our AI's best guess is exactly right, though it isn't sure of it yet."}${kind === "any" ? "" : ` We told it to expect ${/^[aeiou]/.test(KINDS[kind].one) ? "an" : "a"} ${KINDS[kind].one}.`}` : "Our AI's best guess is exactly right, though it isn't sure of it.";
    // Digits are counted alone when the rest is only punctuation, and each one has to be in its place.
    const digits = !/\p{L}/u.test(truth), plain = s => s.replace(digits ? /\D/g : /\s/g, ""), a = plain(truth), b = plain(r.best), n = Math.max(a.length, b.length);
    const right = a.length === b.length ? [...a].filter((c, i) => c === b[i]).length : lcs(a, b);
    if (n && right === n && !digits) return "Our AI got every character right, but not the spacing.";
    if (n && right === n) return "Our AI got every digit right, but not the punctuation.";
    if (n && right / n >= 0.6) return `Our AI got ${right} of ${n} ${digits ? "digits" : "characters"}. The more yellow a letter has, the surer it is.`;
    return r.left <= config.trustCountsUpTo ? "Our AI's first guess is wrong, but its short list is still small." : s.strength <= 0.12 ? "Our AI trips over this one, but it's hidden so lightly that a person might read it." : "Our AI can't read this one. A stronger AI might.";
  }

  // While the AI is still downloading, the slider and the cover already work.
  function preview() {
    const px = config.fontPx, face = `${px}px "${s.font}"`, c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true });
    x.font = face; c.width = Math.ceil(x.measureText(s.text).width + 1.5 * px); c.height = Math.ceil(1.5 * px);
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = "#000"; x.font = face; x.fontKerning = "none"; x.fillText(s.text, 0.75 * px, 1.1 * px);
    const d = x.getImageData(0, 0, c.width, c.height).data, g = new Float32Array(d.length / 4).map((_, i) => d[4 * i]);
    const gray = s.hide === "gauss" ? gaussianBlur(g, c.width, c.height, s.strength * px) : pixelate(g, c.width, c.height, Math.round(s.strength * px));
    last = { gray, w: c.width, h: c.height, best: "", chars: [] };
    paint(last);
  }

  // The cover replaces the picture itself. It is one color and one size, so no secret can be told from another.
  let closing;
  function showCover(kind) {
    stamp.covered(meter, kind);
    const none = document.createElement("span"); none.textContent = "Nothing to read"; reading.replaceChildren(none); reading.style.fontSize = "";
    const own = document.createElement("a"); own.href = "#picture"; own.textContent = "check your own screenshot";
    verdict.replaceChildren("Every secret gets this same cover. Now ", own, ".");
    clearTimeout(closing);
    closing = setTimeout(() => { if (s.covered) wipe(); }, last && !still ? 560 : 0);   // after the window has closed
  }
  function wipe() {
    last = null; canvas.width = config.cover.widthEm * config.fontPx; canvas.height = Math.round(1.5 * config.fontPx);
    const x = canvas.getContext("2d"); x.fillStyle = `rgb(${config.cover.color})`; x.fillRect(0, 0, canvas.width, canvas.height);
  }

  const read = latest(async () => {
    const text = s.text;
    if (!check(text)) return blank();
    if (s.covered) return showCover(guessKind(text));
    if (!alive) { if (failed) unread(); return preview(); }
    const kind = guessKind(text);
    const r = await ask("typed", { text, opts: { font: s.font, fontPx: config.fontPx, hide: s.hide, strength: s.strength, kind, gridX: 0, gridY: 0 } });
    last = r;
    if (s.covered || text !== s.text) return;
    paint(r);
    stamp.guesses(meter, kind, r.best === text ? r.left : Math.max(2, r.left));   // a wrong first guess means at least two
    verdict.textContent = say(r, kind);
  });

  function blank() {
    last = null; canvas.width = canvas.height = 1; reading.replaceChildren(); verdict.textContent = "";
    stamp.wait(meter, "Waiting for a secret");
  }
  // Nobody should have to take the match on trust: a secret the visitor didn't type stays hidden until they press Show.
  const veil = document.querySelector(".veil"), show = $("show");
  function reveal(on) { veil.classList.toggle("shown", on); show.textContent = on ? "Hide" : "Show"; show.setAttribute("aria-pressed", on); check(s.text); }
  function check(text) {
    const hint = $("secret-hint"), bad = !supported(text);
    hint.classList.toggle("wrong", bad);
    hint.textContent = bad ? `Our AI hasn't learned ${[...text].find(c => !supported(c))} yet. Use letters, digits and common symbols.` : text.length >= config.maxLength ? `That's the longest it takes, ${config.maxLength} characters.` : text.trim() ? (veil.classList.contains("shown") ? "Made up is best. It never leaves this page." : "Press Show to check our AI's answer, or type your own.") : "Type something to hide.";
    button.disabled = bad || !text.trim();
    return text.trim() && !bad;
  }

  secret.oninput = () => { s.text = secret.value; reveal(true); read(); };
  show.onclick = () => reveal(!veil.classList.contains("shown"));
  slider.oninput = () => { s.picked = true; s.strength = +slider.value; label(); uncover(); read(); };
  font.onchange = () => { s.font = font.value; read(); };
  form.onchange = e => { if (e.target.name === "hide") { s.hide = e.target.value; setSlider(); uncover(); read(); } };
  $("make-up").onclick = () => { secret.value = s.text = makeUp(guessKind(s.text)); reveal(false); read(); };
  form.onsubmit = e => { e.preventDefault(); s.covered ? uncover() : cover(); read(); inView(); };
  // On a phone the button sits below the picture, so bring the picture back into view.
  const inView = () => { const r = win.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) win.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" }); };
  function cover() { s.covered = true; win.classList.add("covered"); button.textContent = "Take the cover off"; button.classList.add("off"); canvas.setAttribute("aria-label", "A solid cover"); }
  function uncover() { if (!s.covered) return; s.covered = false; win.classList.remove("covered"); button.textContent = "Cover it properly"; button.classList.remove("off"); canvas.setAttribute("aria-label", "Your text, blurred"); if (!alive) unread(); }
  // Without the AI there is no count, and nothing said about the cover may stay up once it is off.
  function unread() { stamp.wait(meter, failed ? "No count without our AI" : "Our AI is still loading"); verdict.textContent = failed ? "Our AI didn't load. Check your connection and refresh the page." : "Not checked yet. Our AI is still loading."; }
  new ResizeObserver(() => { if (last && !s.covered) fit(last); }).observe(win);

  let quiet, failed = false;
  progress.heard = bytes => {
    if (failed) return;
    clearTimeout(quiet); quiet = setTimeout(() => { if (!alive && !failed && !s.covered) verdict.textContent = "Still loading our AI on a slow connection. The slider and the cover already work."; }, 15000);
    if (!s.covered) verdict.textContent = `Loading our AI, ${(bytes / 1e6).toFixed(1)} MB so far. This happens once.`;
  };
  verdict.removeAttribute("role");
  setSlider();
  document.fonts.load(`${config.fontPx}px "${s.font}"`).then(read);
  ready.then(async () => {
    alive = true; verdict.setAttribute("role", "status"); check(s.text);
    await Promise.all(config.fonts.map(f => document.fonts.load(`${config.fontPx}px "${f.family}"`)));
    const end = s.strength;
    if (!still && !s.covered) await sweep(config.slider[s.hide].min, end, 1700, v => { s.strength = v; slider.value = v; label(); return read(); }, () => s.touched);
    if (!s.picked) { s.strength = end; setSlider(); }   // an early click elsewhere ends the opening move, not the blur
    read();
  }).catch(() => { failed = true; if (!s.covered) unread(); else verdict.textContent = "Our AI didn't load, but the cover works without it."; });
  for (const type of ["pointerdown", "keydown", "input"]) form.addEventListener(type, () => { s.touched = true; }, { once: true });
  return {};
}

async function sweep(from, to, ms, step, stopped) {
  const t0 = performance.now();
  for (;;) {
    const t = Math.min(1, (performance.now() - t0) / ms);
    if (stopped()) return;
    await step(from + (to - from) * (1 - (1 - t) ** 3));
    if (t === 1) return;
    await new Promise(requestAnimationFrame);
  }
}
function lcs(a, b) {
  const row = new Array(b.length + 1).fill(0);
  for (const c of a) { let prev = 0; for (let j = 1; j <= b.length; j++) { const keep = row[j]; row[j] = c === b[j - 1] ? prev + 1 : Math.max(row[j], row[j - 1]); prev = keep; } }
  return row[b.length];
}
