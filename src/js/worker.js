// Runs the reader off the main thread so the slider never stutters.
// Safety: text comes back only from "typed", which draws the visitor's own words.
// "risk" takes an outside picture and answers with numbers alone.
import * as ort from "../ort/ort.wasm.min.mjs";
import { loadReader, CHARSET } from "../core/reader.js";
import { lineCrops } from "./line.js";
import { unpack, watched } from "./download.js";

const at = p => new URL(p, import.meta.url).href;
ort.env.wasm.numThreads = 1;
ort.env.logLevel = "error";

let reader, model, last, settledAt = Infinity;

let got = 0;
const heard = bytes => self.postMessage({ progress: got += bytes });

async function boot({ fonts }) {
  await Promise.all(fonts.map(async f => {
    const face = await new FontFace(f.family, `url(${at("../fonts/" + f.file)})`).load();
    self.fonts.add(face);
  }));
  [ort.env.wasm.wasmBinary, model] = await Promise.all([unpack(at("../ort/runtime.bin"), heard), watched(at("../core/reader.onnx"), heard)]);
  // Hand over the downloaded weights, and keep what last went in and out for "How it works".
  const create = async (_, how) => {
    const session = await ort.InferenceSession.create(new Uint8Array(model), how);
    // The same strip is asked about once per kind of text. The network's answer doesn't depend on the kind, so run it once.
    const seen = [], same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
    return { run: async feeds => {
      let out = seen.find(e => same(e.strip, feeds.strip.data))?.out;
      if (!out) { const strip = feeds.strip.data.slice(); out = await session.run(feeds); seen.push({ strip, out }); if (seen.length > 64) seen.shift(); }
      last = { strip: feeds.strip, scores: out.scores }; return out;
    } };
  };
  reader = await loadReader({ ort: { ...ort, InferenceSession: { create } }, base: at("../core/") });
  await reader.attackTyped("warm up", { font: fonts[0].family, fontPx: 32, hide: "gauss", strength: 0.1, kind: "any" });
  settledAt = performance.now();
  return {};
}

// The attacker does not know the text size either, so try several and keep the likeliest one.
async function risk({ gray, w, h, box, kind }) {
  let best = null, ms = 0;
  for (const c of lineCrops(gray, w, h, box)) {
    const r = await reader.riskOnly(c.gray, c.w, c.h, c.fontPx, kind);
    ms += r.ms;
    if (!best || r.fit > best.fit) best = { left: r.left, total: r.total, fit: r.fit };
  }
  if (!best) return { empty: true, ms };
  return { left: best.left, total: best.total, fit: best.fit, ms };
}

// For "How it works": the visitor's typed sample, stopped at every stage.
async function explain({ text, opts }) {
  const read = await reader.attackTyped(text, opts);
  const { strip, scores } = last, [, , H, W] = strip.dims, [, T, K] = scores.dims, P = new Float64Array(T * K);
  for (let t = 0; t < T; t++) {
    const row = scores.data.subarray(t * K, (t + 1) * K), top = Math.max(...row), sum = row.reduce((s, v) => s + Math.exp(v - top), 0);
    row.forEach((v, i) => { P[t * K + i] = Math.exp(v - top) / sum; });
  }
  return { read, strip: strip.data, W, H, T, P, charset: CHARSET };
}

const jobs = {
  boot, risk, explain,
  typed: ({ text, opts }) => reader.attackTyped(text, opts),
  requests: async () => performance.getEntriesByType("resource").filter(e => e.startTime > settledAt).length,
};

self.onmessage = async ({ data: { id, job, args } }) => {
  try { self.postMessage({ id, ok: await jobs[job](args) }); }
  catch (e) { self.postMessage({ id, error: e.name === "RangeError" ? "unsupported" : "failed" }); }
};
