// Runs the reader off the main thread so the slider never stutters.
// Safety: text comes back only from "typed", which draws the visitor's own words.
// "risk" takes an outside picture and answers with numbers alone.
import * as ort from "../ort/ort.wasm.min.mjs";
import { loadReader } from "../core/reader.js";
import * as core from "../core/core.js";
import { lineCrops } from "./line.js";
import { unpack, watched } from "./download.js";

const at = p => new URL(p, import.meta.url).href;
ort.env.wasm.numThreads = 1;
ort.env.logLevel = "error";

let reader, model, session, settledAt = Infinity;

let got = 0;
const heard = bytes => self.postMessage({ progress: got += bytes });

async function boot({ fonts }) {
  await Promise.all(fonts.map(async f => {
    const face = await new FontFace(f.family, `url(${at("../fonts/" + f.file)})`).load();
    self.fonts.add(face);
  }));
  [ort.env.wasm.wasmBinary, model] = await Promise.all([unpack(at("../ort/runtime.bin"), heard), watched(at("../core/reader.onnx"), heard)]);
  reader = await loadReader({ ort: { ...ort, InferenceSession: { create: (_, how) => ort.InferenceSession.create(new Uint8Array(model), how) } }, base: at("../core/") });
  await reader.attackTyped("warm up", { font: fonts[0].family, fontPx: 32, hide: "gauss", strength: 0.1, kind: "any" });
  settledAt = performance.now();
  return {};
}

// The attacker does not know the text size either, so try several and keep the likeliest one.
async function risk({ gray, w, h, kind }) {
  let best = null, ms = 0;
  for (const c of lineCrops(gray, w, h)) {
    const r = await reader.riskOnly(c.gray, c.w, c.h, c.fontPx, kind);
    ms += r.ms;
    const better = !best || (r.fit !== undefined ? r.fit > best.fit : r.left < best.left);
    if (better) best = { left: r.left, total: r.total, fit: r.fit };
  }
  if (!best) return { empty: true, ms };
  return { left: best.left, total: best.total, ms };
}

// For "How it works": the visitor's typed sample, stopped at every stage.
async function explain({ text, opts }) {
  const read = await reader.attackTyped(text, opts);
  const { strip, W } = core.prepare(read.gray, read.w, read.h, opts.fontPx);
  session ??= await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ["wasm"] });
  const out = await session.run({ strip: new ort.Tensor("float32", strip, [1, 1, core.H, W]) });
  const T = out.scores.dims[1], P = core.softmax(out.scores.data, T, 1);
  return { read, strip, W, H: core.H, T, P, charset: core.CHARSET };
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
