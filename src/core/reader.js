// Everything the app needs, in one file. The decoder is private: this file exports no function that takes a
// picture and returns text. Mirrors blurcore/picture.py and blurcore/decode.py; tests/test_parity.py checks they agree.
//   attackTyped: draws text the visitor typed, hides it, and reads it back.
//   riskOnly:    takes a picture and returns numbers. The text stays inside and is never returned or logged.
const CHARSET = " 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,-_@()+/#:&'!?$%*=";
const EM = 16, H = 24, V = CHARSET.length;
const INDEX = Object.fromEntries([...CHARSET].map((c, i) => [c, i]));

// ---------- hiding ----------
function gaussianBlur(src, w, h, sigma) {
  if (sigma < 0.05) return Float32Array.from(src);
  const r = Math.max(1, Math.ceil(sigma * 4)), k = new Float64Array(2 * r + 1); let s = 0;
  for (let i = -r; i <= r; i++) s += k[i + r] = Math.exp(-i * i / (2 * sigma * sigma));
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0; for (let i = -r; i <= r; i++) v += k[i + r] * src[y * w + Math.min(w - 1, Math.max(0, x + i))]; tmp[y * w + x] = v / s; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0; for (let i = -r; i <= r; i++) v += k[i + r] * tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x]; out[y * w + x] = v / s; }
  return out;
}
function pixelate(src, w, h, b, ox = 0, oy = 0) {
  if (b < 2) return Float32Array.from(src);
  const out = new Float32Array(w * h);
  for (let y0 = -oy; y0 < h; y0 += b) for (let x0 = -ox; x0 < w; x0 += b) {
    const xa = Math.max(0, x0), xb = Math.min(w, x0 + b), ya = Math.max(0, y0), yb = Math.min(h, y0 + b);
    if (xb <= xa || yb <= ya) continue;
    let s = 0; for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) s += src[y * w + x];
    s = Math.round(s / ((xb - xa) * (yb - ya)));
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) out[y * w + x] = s;
  }
  return out;
}

// The fix. Takes no text and no picture on purpose: the result cannot depend on the secret.
const COVER = 24; // always 24 font sizes wide and 1.5 tall
function cover(fontPx) { const w = Math.ceil(COVER * fontPx), h = Math.ceil(1.5 * fontPx); return { gray: new Float32Array(w * h), w, h }; }

// ---------- picture to strip ----------
function axis(n, m, area) { // weights for resizing n samples to m
  const f = n / m, out = [];
  for (let i = 0; i < m; i++) {
    const row = [];
    if (area) {
      const a = i * f, b = Math.min(n, (i + 1) * f);
      for (let j = Math.floor(a); j < Math.min(n, Math.ceil(b - 1e-9)); j++) { const c = Math.min(b, j + 1) - Math.max(a, j); if (c > 1e-3) row.push([j, c]); }
    } else { const p = (i + .5) * f - .5, j = Math.floor(p), t = p - j; row.push([Math.min(n - 1, Math.max(0, j)), 1 - t], [Math.min(n - 1, Math.max(0, j + 1)), t]); }
    const s = row.reduce((q, r) => q + r[1], 0); for (const r of row) r[1] /= s;
    out.push(row);
  }
  return out;
}
const pyRound = v => { const r = Math.round(v); return Math.abs(v % 1) === .5 && r % 2 ? r - 1 : r; };
const median = a => { const s = Float32Array.from(a).sort(), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
function prepare(gray, w, h, fontPx) {
  const f = EM / fontPx, W = Math.max(8, pyRound(w * f)), h2 = Math.max(1, pyRound(h * f)), ax = axis(w, W, f < 1), ay = axis(h, h2, f < 1);
  const t = new Float32Array(W * h), o = new Float32Array(W * h2);
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) { let v = 0; for (const [j, c] of ax[x]) v += c * gray[y * w + j]; t[y * W + x] = v; }
  for (let y = 0; y < h2; y++) for (let x = 0; x < W; x++) { let v = 0; for (const [j, c] of ay[y]) v += c * t[j * W + x]; o[y * W + x] = v; }
  const edge = []; for (let x = 0; x < W; x++) edge.push(o[x]); for (let x = 0; x < W; x++) edge.push(o[(h2 - 1) * W + x]);
  for (let y = 0; y < h2; y++) edge.push(o[y * W]); for (let y = 0; y < h2; y++) edge.push(o[y * W + W - 1]);
  const bg = median(edge); let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < o.length; i++) { o[i] -= bg; lo = Math.min(lo, o[i]); hi = Math.max(hi, o[i]); }
  let sign = 1; if (-lo > hi) { sign = -1; hi = -lo; } const g = sign / Math.max(hi, 1);
  const strip = new Float32Array(H * W), top = pyRound((H - h2) / 2);
  for (let y = 0; y < h2; y++) if (y + top >= 0 && y + top < H) for (let x = 0; x < W; x++) strip[(y + top) * W + x] = o[y * W + x] * g;
  return { strip, W };
}

// ---------- decoding ----------
function buildMachine(def) { // def: {n, accept:[...], edges:[from, char, to, ...]} with edges grouped by (to, char)
  const E = def.edges.length / 3, eq = new Int32Array(E), ec = new Int32Array(E), et = new Int32Array(E), first = new Int32Array(def.n * V * 2);
  for (let k = 0; k < E; k++) {
    eq[k] = def.edges[3 * k]; ec[k] = def.edges[3 * k + 1]; et[k] = def.edges[3 * k + 2];
    const i = (et[k] * V + ec[k]) * 2; if (!first[i + 1]) first[i] = k; first[i + 1] = k + 1;
  }
  const acc = new Uint8Array(def.n); def.accept.forEach(q => acc[q] = 1);
  const live = Array.from({ length: def.n }, () => []); for (let q = 0; q < def.n; q++) for (let c = 0; c < V; c++) if (first[(q * V + c) * 2 + 1]) live[q].push(c);
  return { styles: def.styles?.map(s => [...s].map(c => c === "d" ? -1 : INDEX[c])), n: def.n, eq, ec, et, first, acc, live };
}
function softmax(z, T, temp) {
  const K = V + 1, P = new Float64Array(T * K);
  for (let t = 0; t < T; t++) { let m = -Infinity, s = 0; for (let i = 0; i < K; i++) m = Math.max(m, z[t * K + i] / temp);
    for (let i = 0; i < K; i++) s += P[t * K + i] = Math.exp(z[t * K + i] / temp - m); for (let i = 0; i < K; i++) P[t * K + i] /= s; }
  return P;
}
function forward(P, T, M) {
  const { n: nQ, eq, ec, et, live } = M, S = nQ * V, K = V + 1, N = new Float64Array((T + 1) * S), B = new Float64Array((T + 1) * nQ), A = new Float64Array(nQ);
  B[0] = 1; let L = 0;
  for (let t = 0; t < T; t++) {
    const n0 = t * S, n1 = n0 + S, b0 = t * nQ, b1 = b0 + nQ, y = t * K; let z = 0;
    for (let q = 0; q < nQ; q++) {
      let a = 0; for (const c of live[q]) { const v = N[n0 + q * V + c]; a += v; N[n1 + q * V + c] = P[y + c + 1] * v; }
      A[q] = a; z += B[b1 + q] = P[y] * (B[b0 + q] + a);
    }
    for (let k = 0; k < eq.length; k++) { const q = eq[k], c = ec[k], g = B[b0 + q] + A[q] - N[n0 + q * V + c]; if (g > 0) N[n1 + et[k] * V + c] += P[y + c + 1] * g; }
    for (let q = 0; q < nQ; q++) for (const c of live[q]) z += N[n1 + q * V + c];
    if (!(z > 0)) return null;
    for (let q = 0; q < nQ; q++) { B[b1 + q] /= z; for (const c of live[q]) N[n1 + q * V + c] /= z; }
    L += Math.log(z);
  }
  return { N, B, L };
}
function mulberry(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function draw({ N, B }, T, M, n, seed) {
  const { n: nQ, eq, first, acc, live } = M, S = nQ * V, R = mulberry(seed), U = new Float64Array(T + 1), out = []; let tot = 0;
  for (let q = 0; q < nQ; q++) if (acc[q]) { tot += B[T * nQ + q]; for (const c of live[q]) tot += N[T * S + q * V + c]; }
  if (!(tot > 0)) return null;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= T; j++) U[j] = R();
    let u = U[T] * tot, q = -1, c = -1;
    pick: for (let a = 0; a < nQ; a++) { if (!acc[a]) continue; u -= B[T * nQ + a]; q = a; c = -1; if (u <= 0) break;
      for (const b of live[a]) { const v = N[T * S + a * V + b]; if (v > 0) { u -= v; c = b; if (u <= 0) break pick; } } }
    const s = [];
    for (let t = T - 1; t >= 0; t--) {
      const n0 = t * S, b0 = t * nQ;
      if (c < 0) {
        let z = B[b0 + q]; for (const b of live[q]) z += N[n0 + q * V + b];
        u = U[t] * z - B[b0 + q];
        if (u > 0) for (const b of live[q]) { const v = N[n0 + q * V + b]; if (v > 0) { u -= v; c = b; if (u <= 0) break; } }
      } else {
        const own = N[n0 + q * V + c], f = (q * V + c) * 2; let z = own;
        for (let j = first[f]; j < first[f + 1]; j++) { const p = eq[j]; z += B[b0 + p]; for (const b of live[p]) if (b !== c) z += N[n0 + p * V + b]; }
        u = U[t] * z - own;
        if (u > 0) { s.push(c); let lp = -1, lb = -1;
          prev: for (let j = first[f]; j < first[f + 1]; j++) { const p = eq[j], v0 = B[b0 + p];
            if (v0 > 0) { u -= v0; lp = p; lb = -1; if (u <= 0) break; }
            for (const b of live[p]) { const v = N[n0 + p * V + b]; if (b !== c && v > 0) { u -= v; lp = p; lb = b; if (u <= 0) break prev; } } }
          q = lp; c = lb; }
      }
    }
    if (c >= 0) s.push(c); out.push(s.reverse());
  }
  return { out, tot };
}
function logp(P, T, s) {
  const m = s.length, J = 2 * m + 1, K = V + 1; let a = new Float64Array(J), b = new Float64Array(J), L = 0; a[0] = 1;
  for (let t = 0; t < T; t++) { let z = 0;
    for (let j = 0; j < J; j++) { let v = a[j]; if (j) v += a[j - 1]; const k = j >> 1; if (j % 2 && j > 1 && s[k] !== s[k - 1]) v += a[j - 2];
      z += b[j] = v * (j % 2 ? P[t * K + s[k] + 1] : P[t * K]); }
    if (!(z > 0)) return -Infinity; for (let j = 0; j < J; j++) b[j] /= z; [a, b] = [b, a]; L += Math.log(z); }
  return L + Math.log(a[2 * m] + (m ? a[2 * m - 1] : 0));
}
// Draw n strings from p(string | picture, format), likeliest first.
function posterior(scores, T, M, { temp = 1, n = 400, seed = 1 } = {}) {
  const P = softmax(scores, T, temp), F = forward(P, T, M); if (!F) return null;
  const D = draw(F, T, M, n, seed); if (!D) return null;
  const Z = F.L + Math.log(D.tot), bag = new Map(), styles = M.styles;
  // The same digits in two writing styles are one secret: add their probabilities, count them once.
  for (const s of D.out) { const k = styles ? digits(s).join() : s.join(), e = bag.get(k); if (e) e.count++; else bag.set(k, { s, count: 1 }); }
  const list = [...bag.values()];
  for (const e of list) {
    if (!styles) { e.lp = logp(P, T, e.s) - Z; continue; }
    const d = digits(e.s); let sum = 0, top = -Infinity;
    for (const st of styles) { let i = 0; const v = st.map(c => c < 0 ? d[i++] : c), p = logp(P, T, v) - Z; sum += Math.exp(p); if (p > top) { top = p; e.s = v; } }
    e.lp = Math.log(sum);
  }
  list.sort((a, b) => b.lp - a.lp);
  return { list, n, P, T, Z };
}
const digits = s => (s[0] === INDEX["+"] ? s.slice(2) : s).filter(c => c >= 1 && c <= 10);
function left(post, level) {
  let cum = 0, sum = 0; for (const e of post.list) { cum += e.count; sum += e.count * Math.exp(-e.lp); if (cum / post.n >= level - 1e-9) break; }
  return Math.max(1, sum / post.n);
}
const toText = s => s.map(c => CHARSET[c]).join("");
const toIndex = t => [...t].map(c => INDEX[c]);
// Where each character sits, and how often the draws agree with it at that place.
function letters(post, s, W, T) {
  const { P } = post, K = V + 1, m = s.length, J = 2 * m + 1; if (!m) return [];
  const D = Array.from({ length: T }, () => new Float64Array(J).fill(-Infinity)), F = Array.from({ length: T }, () => new Int8Array(J)), lg = v => Math.log(v + 1e-300);
  const y = (t, j) => lg(j % 2 ? P[t * K + s[j >> 1] + 1] : P[t * K]); D[0][0] = y(0, 0); D[0][1] = y(0, 1);
  for (let t = 1; t < T; t++) for (let j = 0; j < J; j++) { let b = D[t - 1][j], f = 0; if (j && D[t - 1][j - 1] > b) { b = D[t - 1][j - 1]; f = 1; }
    if (j % 2 && j > 1 && s[j >> 1] !== s[(j >> 1) - 1] && D[t - 1][j - 2] > b) { b = D[t - 1][j - 2]; f = 2; } D[t][j] = b + y(t, j); F[t][j] = f; }
  let j = D[T - 1][J - 1] >= D[T - 1][J - 2] ? J - 1 : J - 2; const at = Array.from({ length: m }, () => [T, 0]);
  for (let t = T - 1; t >= 0; t--) { if (j % 2) { const a = at[j >> 1]; a[0] = Math.min(a[0], t); a[1] = Math.max(a[1], t + 1); } j -= F[t][j]; }
  const same = new Float64Array(m); // agreement: shared start or shared end of the string
  for (const e of post.list) { let a = 0; while (a < m && a < e.s.length && e.s[a] === s[a]) a++; let b = 0; while (b < m - a && b < e.s.length - a && e.s[e.s.length - 1 - b] === s[m - 1 - b]) b++;
    for (let i = 0; i < m; i++) if (i < a || i >= m - b || (e.s.length === m && e.s[i] === s[i])) same[i] += e.count; }
  return s.map((c, i) => ({ ch: CHARSET[c], confidence: same[i] / post.n, x0: at[i][0] * W / T, x1: at[i][1] * W / T }));
}

// ---------- what the app calls ----------
const LINE = 1.5, BASELINE = 1.10, MARGIN = 0.75, LEVEL = 0.9;

export async function loadReader({ ort, base = "./" }) {
  const get = async f => (await fetch(new URL(f, new URL(base, location.href)))).json();
  const [formats, calib] = await Promise.all([get("formats.json"), get("calibration.json").catch(() => ({}))]);
  const session = await ort.InferenceSession.create(new URL("reader.onnx", new URL(base, location.href)).href, { executionProviders: ["wasm"] });
  const machines = {}, machine = k => machines[k] ??= buildMachine(formats[k]);
  const temp = calib.temperature ?? 1;
  // The count at 90%, corrected on typefaces the network never saw. See calibration.json.
  const count = post => { const n = left(post, LEVEL); return calib.levels ? left(post, calib.levels[calib.edges.filter(e => n > e).length]) : n; };

  async function scores(gray, w, h, fontPx) {
    const { strip, W } = prepare(gray, w, h, fontPx);
    const out = await session.run({ strip: new ort.Tensor("float32", strip, [1, 1, H, W]) });
    let lo = 255, hi = 0; for (const v of gray) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return { z: out.scores.data, T: out.scores.dims[1], W, flat: hi - lo <= 1 };   // one grey level or less: there is nothing to read
  }
  // One number per kind, over every length up to 34. A total for the length that was read would give the length away.
  const possible = kind => ({ phone: 1e10, card: 1e16 }[kind] ?? formats[kind].total);

  return {
    // opts: { font: "Inter", fontPx: 32, weight: 400, hide: "gauss" | "blocks" | "none" | "cover", strength: 0.2, kind: "phone", gridX, gridY, draws }
    async attackTyped(text, opts) {
      const { font, fontPx, weight = 400, hide = "gauss", strength = 0.2, kind = "any", gridX = 0, gridY = 0, draws = 400 } = opts;
      for (const c of text) if (!CHARSET.includes(c)) throw new RangeError(`Unsupported character: ${c}`);
      let pic = drawTyped(text, { font, fontPx, weight }); const px = strength * fontPx; let g = pic.gray;
      if (hide === "gauss") g = gaussianBlur(g, pic.w, pic.h, px).map(Math.round);
      if (hide === "blocks") g = pixelate(g, pic.w, pic.h, Math.round(px), gridX, gridY);
      if (hide === "cover") {
        if (pic.w > COVER * fontPx) throw new RangeError("Too long for the fixed cover. Cover the whole line instead.");
        pic = cover(fontPx); g = pic.gray;
      }
      const t0 = performance.now(), { z, T, W, flat } = await scores(g, pic.w, pic.h, fontPx), t1 = performance.now();
      const post = posterior(z, T, machine(kind), { temp, n: draws }), t2 = performance.now();
      const base = { gray: g, w: pic.w, h: pic.h, networkMs: t1 - t0, decodeMs: t2 - t1, ms: t2 - t0, level: LEVEL, total: possible(kind) };
      if (!post || flat) return { ...base, flat, best: "", chars: [], left: base.total };
      const best = post.list[0].s;
      return { ...base, best: toText(best), chars: letters(post, best, W, T).map(c => ({ ...c, x0: c.x0 * fontPx / EM, x1: c.x1 * fontPx / EM })), left: Math.min(base.total, count(post)) };
    },
    async riskOnly(gray, w, h, fontPx, kind = "any") {
      const t0 = performance.now(), { z, T, flat } = await scores(gray, w, h, fontPx), total = possible(kind);
      const post = flat ? null : posterior(z, T, machine(kind), { temp });
      // fit: how well the picture agrees with this kind and text size, per step. Higher is better. It says nothing about the text.
      return { left: post ? Math.min(total, count(post)) : total, total, level: LEVEL, fit: post ? post.Z / T : -Infinity, flat, ms: performance.now() - t0 };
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

export { CHARSET, COVER, cover, gaussianBlur, pixelate };
