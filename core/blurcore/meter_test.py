"""Is the leak meter honest?   python -m blurcore.meter_test --run v1

Fit one temperature and one coverage level on two unseen fonts, then check on two other unseen fonts,
then swap. The shipped values use all four. The claim tested: the true secret is among the
"N left" 90% of the time.
"""
import argparse, json, multiprocessing as mp, pathlib
import numpy as np, torch
from .evaluate import KINDS7, RUNS, load, pictures, scores
from .decode import read, truth, left
from .picture import families
CELLS = [("gauss", s) for s in (.1, .15, .2, .25, .29, .35, .54, 1., 1.5)] + [("blocks", s) for s in (.15, .2, .25, .3, .39, .5, .57, 1., 1.5)]

def one(a):
    z, kind, text, temp = a; r = read(z, kind, temp, 400)
    if r is None: return -60.0, 1.0, [(1.0, 0)] * 0
    lp, above = truth(r, text); return max(lp, -200.0), above, [left(r, q)[0] for q in LEVELS]
LEVELS = [.5, .6, .7, .8, .85, .9, .93, .95, .97, .98, .99]
TEMPS = [.8, .9, 1.0, 1.15, 1.3, 1.5, 1.75]

def main():
    a = argparse.ArgumentParser(); a.add_argument("--run", default="v1"); a.add_argument("--n", type=int, default=28); a.add_argument("--threads", type=int, default=2); a = a.parse_args(); torch.set_num_threads(a.threads)
    model = load(a.run); fams = families("dev"); D = []
    for j, f in enumerate(fams):
        for hk, st in CELLS:
            for t in pictures("dev", hk, st, a.n, seed=100 + j, hard=True, fams=[f]): t.update(f=j, hide=hk, st=st); D.append(t)
    scores(model, D); fid = np.array([t["f"] for t in D]); R = {}
    with mp.get_context("fork").Pool(a.threads) as pool:
        for T in TEMPS: R[T] = pool.map(one, [(t["z"], t["kind"], t["text"], T) for t in D], chunksize=16)
    lp = {T: np.array([r[0] for r in R[T]]) for T in TEMPS}; ab = {T: np.array([r[1] for r in R[T]]) for T in TEMPS}
    def fit(m):
        T = min(TEMPS, key=lambda T: -np.mean(np.maximum(lp[T][m], -40))); u = np.sort(ab[T][m]); k = min(len(u) - 1, int(np.ceil(.9 * (len(u) + 1))) - 1); return T, float(u[k])
    report = {"n": len(D), "folds": []}; hits = np.zeros(len(D), bool); curve = np.zeros((2, len(LEVELS))); N = np.zeros(len(D))
    for fold, cal in enumerate(((0, 3), (1, 2))):
        m = np.isin(fid, cal); T, lev = fit(m); chk = ~m; cov = ab[T][chk] <= lev; hits[chk] = cov
        k = int(np.argmin([abs(q - lev) for q in LEVELS])); N[chk] = np.array([r[2][k] if r[2] else np.inf for r in R[T]])[chk]
        curve[fold] = [(ab[T][chk] < q).mean() for q in LEVELS]
        raw = (ab[1.0][chk] < .9).mean(); print(f"fit on {[fams[i]['family'] for i in cal]}: temperature {T}, level {lev:.3f} | on the other two: claimed 90%, raw {raw:.1%}, corrected {cov.mean():.1%} (n={chk.sum()})")
        report["folds"].append(dict(cal=[fams[i]["family"] for i in cal], temp=T, level=lev, raw=float(raw), corrected=float(cov.mean()), n=int(chk.sum())))
    print("claimed", LEVELS, "\nactual ", np.round(curve.mean(0), 3).tolist()); report["claimed"], report["actual"] = LEVELS, curve.mean(0).tolist(); report["by_left"] = []
    for lo, hi in ((1, 1.5), (1.5, 10), (10, 100), (100, 1e4), (1e4, 1e8), (1e8, np.inf)):
        s = (N >= lo) & (N < hi)
        if s.sum(): print(f"meter says {lo:g}-{hi:g} left: truth inside {hits[s].mean():.1%} of {s.sum()}"); report["by_left"].append(dict(lo=lo, hi=float(hi), inside=float(hits[s].mean()), n=int(s.sum())))
    for hk in ("gauss", "blocks"):
        s = np.array([t["hide"] == hk for t in D]); print(hk, f"inside {hits[s].mean():.1%} of {s.sum()}"); report[hk] = float(hits[s].mean())
    print("median count for a phone number (out of 10 billion), by strength:"); report["phones"] = []
    for hk, st in CELLS:
        v = [n for n, t in zip(N, D) if t["kind"] == "phone" and t["hide"] == hk and t["st"] == st]; report["phones"].append(dict(hide=hk, strength=st, median=float(np.median(v)), n=len(v))); print(f"  {hk} {st}: {np.median(v):.3g} (n={len(v)})")
    T, lev = fit(np.ones(len(D), bool)); (RUNS / a.run / "k3.json").write_text(json.dumps(report, indent=1))
    pathlib.Path(__file__).parent.parent.joinpath("web/calibration.json").write_text(json.dumps(dict(temperature=T, level90=lev, run=a.run, n=len(D)))); print("shipped", T, round(lev, 4))
if __name__ == "__main__": main()
