"""The one-time final test, on the exact file the browser gets.

    python -m blurcore.final_test --old v1 --open-final-set        (python -m blurcore.final_test --rehearse uses the tuning set)

Fixed before opening, Saturday morning:
  - Two sets of typefaces nobody trained or tuned on. "test" is shown in the app (Arimo, Inter, Roboto, Source Serif 4).
    "sealed" was never shown anywhere (Figtree, Asap, Hind, Bitter). Names are from the test third of the word lists.
  - Main result: whole secrets exactly right at the four typical strengths, 700 pictures per set and strength, both sets together.
  - Narrow claim to confirm or drop: sans-serif typefaces at blur 0.29.
  - The leak meter, with the shipped calibration left as it is, must hold the true secret 90% of the time.
  - Known contact with these typefaces before today: the site showed the "test" four, a rough version 1 was once scored
    on 1,000 phone numbers in them, and one wording check used Liberation Sans, a near twin of Arimo. No weights or
    calibration came from either. The "sealed" four were never touched, so they are also reported on their own.
  - Whatever comes out is reported. Nothing is changed afterwards.
"""
import argparse, json, multiprocessing as mp
import numpy as np, torch
from .decode import left, read, truth
from .evaluate import KINDS7, REAL, RUNS, decode_all, load, load_shipped, pictures, scores, wilson
SERIF = {"PT Serif", "Source Serif 4", "Bitter"}
CELLS = REAL + [("gauss", .15, None), ("gauss", .2, None), ("blocks", .15, None), ("blocks", .2, None)]
CAL = json.loads((RUNS.parent / "web/calibration.json").read_text())

def meter(a):
    """What the browser does: count once at 90%, then again at the level that belongs to that size of count."""
    z, kind, text = a; r = read(z, kind, CAL["temperature"], 400)
    if r is None: return False, float("inf")
    level = CAL["levels"][int(np.searchsorted(CAL["edges"], left(r, .9)[0], side="left"))]
    return bool(truth(r, text)[1] <= level), float(left(r, level)[0])

def main():
    a = argparse.ArgumentParser(); a.add_argument("--old", default="v1"); a.add_argument("--n", type=int, default=700); a.add_argument("--threads", type=int, default=2); a.add_argument("--open-final-set", action="store_true"); a.add_argument("--rehearse", action="store_true"); a = a.parse_args()
    if a.open_final_set == a.rehearse: raise SystemExit("Locked. Use --rehearse, or --open-final-set once, after the freeze.")
    out = RUNS.parent / "results" / ("rehearsal.json" if a.rehearse else "final-test.json")
    if out.exists() and a.open_final_set: raise SystemExit("The final test was already run.")
    torch.set_num_threads(a.threads); new, old = load_shipped(), load(a.old); T = []
    with mp.get_context("fork").Pool(a.threads) as pool:
        for hk, st, size in CELLS:
            for sp in (["dev"] if a.rehearse else ["test", "sealed"]):
                it = pictures(sp, hk, st, a.n, seed=78 if sp == "sealed" else 77, size=size); before = [t["best"] == t["text"] for t in decode_all(scores(old, it), pool)]
                decode_all(scores(new, it), pool); held = pool.map(meter, [(t["z"], t["kind"], t["text"]) for t in it], chunksize=8)
                T += [dict(hide=hk, strength=st, set=sp, kind=t["kind"], font=t["font"], right=t["best"] == t["text"], old=b, held=h, left=c) for t, b, (h, c) in zip(it, before, held)]
            print(hk, st, "scored", flush=True)
    def row(name, R, key="right"):
        k, n = sum(t[key] for t in R), len(R); lo, hi = wilson(k, n); print(f"{name:42} {k / n:6.1%} [{lo:.1%}-{hi:.1%}] of {n}"); return dict(name=name, share=k / n, lo=lo, hi=hi, n=n)
    res = dict(typefaces=sorted({t["font"] for t in T}), rows=[])
    for hk, st, _ in CELLS:
        R = [t for t in T if (t["hide"], t["strength"]) == (hk, st)]; nm = f"{'blur' if hk == 'gauss' else 'blocks'} {st}"
        res["rows"] += [row(nm, R), row(nm + ", version 1", R, "old"), row(nm + ", sans", [t for t in R if t["font"] not in SERIF]), row(nm + ", serif", [t for t in R if t["font"] in SERIF]), row(nm + ", phones", [t for t in R if t["kind"] == "phone"])]
        res["rows"] += [row(f"{nm}, {f}", [t for t in R if t["font"] == f]) for f in res["typefaces"]]
        if not a.rehearse: res["rows"] += [row(f"{nm}, {s} set", [t for t in R if t["set"] == s]) for s in ("test", "sealed")]
    res["meter"] = [row("meter holds the secret", T, "held")] + [row(f"meter, {k}", [t for t in T if t["kind"] == k], "held") for k in KINDS7]
    res["meter"] += [row(f"meter, count {lo:g} to {hi:g}", R, "held") for lo, hi in ((1, 1.5), (1.5, 1e3), (1e3, 1e8), (1e8, float("inf"))) if (R := [t for t in T if lo <= t["left"] < hi or t["left"] == hi == float("inf")])]
    out.write_text(json.dumps(res, indent=1))
if __name__ == "__main__": main()
