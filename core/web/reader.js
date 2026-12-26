// The only entry points the app should use.
//   attackTyped: draws text the visitor typed, hides it, and reads it back.
//   riskOnly:    takes a picture and returns numbers. The text stays inside and is never returned or logged.
import * as core from "./core.js";
const LINE = 1.5, BASELINE = 1.10, MARGIN = 0.75, LEVEL = 0.9;

export async function loadReader({ ort, base = "./" }) {
  const get = async f => (await fetch(new URL(f, new URL(base, location.href)))).json();
  const [formats, calib] = await Promise.all([get("formats.json"), get("calibration.json").catch(() => ({}))]);
  const session = await ort.InferenceSession.create(new URL("reader.onnx", new URL(base, location.href)).href, { executionProviders: ["wasm"] });
  const machines = {}, machine = k => machines[k] ??= core.machine(formats[k]);
  const temp = calib.temperature ?? 1, level = calib.level90 ?? LEVEL;

  async function scores(gray, w, h, fontPx) {
    const { strip, W } = core.prepare(gray, w, h, fontPx);
    const out = await session.run({ strip: new ort.Tensor("float32", strip, [1, 1, core.H, W]) });
    return { z: out.scores.data, T: out.scores.dims[1], W };
  }
  const possible = (kind, len) => ({ phone: 1e10, card: 1e16 }[kind] ?? Number(formats[kind].totalByLength[Math.min(len, 36)]));

  return {
    // opts: { font: "Inter", fontPx: 32, weight: 400, hide: "gauss" | "blocks" | "none" | "cover", strength: 0.2, kind: "phone", gridX, gridY, draws }
    async attackTyped(text, opts) {
      const { font, fontPx, weight = 400, hide = "gauss", strength = 0.2, kind = "any", gridX = 0, gridY = 0, draws = 400 } = opts;
      for (const c of text) if (!core.CHARSET.includes(c)) throw new RangeError(`Unsupported character: ${c}`);
      let pic = drawTyped(text, { font, fontPx, weight }); const px = strength * fontPx; let g = pic.gray;
      if (hide === "gauss") g = core.gaussianBlur(g, pic.w, pic.h, px).map(Math.round);
      if (hide === "blocks") g = core.pixelate(g, pic.w, pic.h, Math.round(px), gridX, gridY);
      if (hide === "cover") {
        if (pic.w > core.COVER * fontPx) throw new RangeError("Too long for the fixed cover. Cover the whole line instead.");
        pic = core.cover(fontPx); g = pic.gray;
      }
      const t0 = performance.now(), { z, T, W } = await scores(g, pic.w, pic.h, fontPx), t1 = performance.now();
      const post = core.posterior(z, T, machine(kind), { temp, n: draws }), t2 = performance.now();
      const base = { gray: g, w: pic.w, h: pic.h, networkMs: t1 - t0, decodeMs: t2 - t1, ms: t2 - t0, level: LEVEL, total: possible(kind, text.length) };
      if (!post) return { ...base, best: "", chars: [], left: base.total };
      const best = post.list[0].s;
      return { ...base, best: core.toText(best), chars: core.letters(post, best, W, T).map(c => ({ ...c, x0: c.x0 * fontPx / core.EM, x1: c.x1 * fontPx / core.EM })), left: Math.min(base.total, core.left(post, level)) };
    },
    async riskOnly(gray, w, h, fontPx, kind = "any") {
      const t0 = performance.now(), { z, T } = await scores(gray, w, h, fontPx), post = core.posterior(z, T, machine(kind), { temp });
      const len = post ? post.list[0].s.length : 36, total = possible(kind, len);
      return { left: post ? Math.min(total, core.left(post, level)) : total, total, level: LEVEL, ms: performance.now() - t0 };
    },
  };
}

function drawTyped(text, { font, fontPx, weight }) {
  const css = `${weight} ${fontPx}px "${font}"`; let c = new OffscreenCanvas(8, 8), x = c.getContext("2d"); x.font = css;
  const w = Math.ceil(x.measureText(text).width + 2 * MARGIN * fontPx), h = Math.ceil(LINE * fontPx);
  c = new OffscreenCanvas(w, h); x = c.getContext("2d", { willReadFrequently: true });
  x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.fillStyle = "#000"; x.font = css; x.fontKerning = "none"; x.textBaseline = "alphabetic"; x.fillText(text, MARGIN * fontPx, BASELINE * fontPx);
  const d = x.getImageData(0, 0, w, h).data, gray = new Float32Array(w * h); for (let i = 0; i < gray.length; i++) gray[i] = d[4 * i];
  return { gray, w, h };
}
