"""Tesseract on the very same pictures the network gets, at its best settings.

    python -m blurcore.rivals --run v1 --n 140
Tesseract gets the full-size hidden picture and four tries (as is, enlarged, sharpened, enlarged and
sharpened). We count it right if ANY try is exactly right, which favors Tesseract.
"""
import argparse, json, os, re, multiprocessing as mp
import cv2, numpy as np, pytesseract, torch
from .evaluate import KINDS7, REAL, RUNS, decode_all, load, scores, wilson
from .made_up import CHARSET, MadeUp
from .picture import families, sample

def tess(a):
    os.environ["OMP_THREAD_LIMIT"] = "1"     # for Tesseract only, in this helper process: the same limit on the network's process corrupts its maths
    img, text = a; u = np.clip(img, 0, 255).astype(np.uint8); u = cv2.copyMakeBorder(u, 20, 20, 20, 20, cv2.BORDER_CONSTANT, value=255); out = []
    big = cv2.resize(u, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC)
    for v in (u, big):
        b = cv2.GaussianBlur(v.astype(np.float32), (0, 0), max(2, v.shape[0] / 20)); sh = np.clip(v + 2.5 * (v.astype(np.float32) - b), 0, 255).astype(np.uint8)
        for w in (v, sh):
            t = pytesseract.image_to_string(w, config="--oem 1 --psm 7").strip(); out.append(re.sub(r"\s+", " ", t))
    return any(o == text for o in out), out

def main():
    a = argparse.ArgumentParser(); a.add_argument("--run", default="v1"); a.add_argument("--n", type=int, default=140); a.add_argument("--threads", type=int, default=2); a = a.parse_args()
    model = load(a.run); torch.set_num_threads(a.threads); fams = families("dev"); rows = []
    print("hide    share | network [95%]        | Tesseract, best of 4 [95%]")
    with mp.get_context("fork").Pool(a.threads) as pool:
        for hk, st, size in [(h, s, 32) for h, s in [("none", 0), ("gauss", .05), ("gauss", .1), ("gauss", .15), ("gauss", .2), ("blocks", .1), ("blocks", .15), ("blocks", .2), ("blocks", .25)]] + REAL:
            rng = np.random.default_rng(21); m = MadeUp("dev", f"k2{hk}{st}"); it, big = [], []
            for i in range(a.n):
                k = KINDS7[i % 7]; _, s = m.draw(k); x, img = sample(s, fams[(i // 7) % 4], rng, hk, st, size=size, weight=400, hard=False); it.append(dict(kind=k, text=s, x=x)); big.append((img, s))
            T = [r[0] for r in pool.map(tess, big, chunksize=4)]; N = [t["best"] == t["text"] for t in decode_all(scores(model, it), pool)]
            r = dict(hide=hk, strength=st, size=size, n=a.n, ours=float(np.mean(N)), tesseract=float(np.mean(T))); rows.append(r); f = lambda v: "%5.1f%% [%d-%d]" % (100 * np.mean(v), *(100 * q for q in wilson(sum(v), len(v))))
            print(f"{hk:7} {st:.2f}{'*' if size != 32 else ' '} | {f(N):20} | {f(T)}", flush=True)
    (RUNS / a.run / "k2.json").write_text(json.dumps(rows, indent=1))
if __name__ == "__main__": main()
