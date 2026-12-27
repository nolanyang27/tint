"""Where does the leak meter bend?   python -m blurcore.meter_edge

The shipped file and shipped calibration, at strengths where the network is close to giving up. The risky case is a
small count that is wrong, so counts up to 1,000 are also shown on their own. This only measures. Nothing is fitted here.
"""
import json, multiprocessing as mp
import numpy as np, torch
from .evaluate import RUNS, load_shipped, pictures, scores, wilson
from .final_test import meter
CELLS = [("gauss", .29), ("gauss", .35), ("gauss", .4), ("blocks", .25), ("blocks", .3), ("blocks", .39), ("ramps3", .272)]

def main(n=700):
    torch.set_num_threads(2); m = load_shipped(); out = []
    with mp.get_context("fork").Pool(2) as pool:
        for hk, st in CELLS:
            for hard in (False, True):
                it = scores(m, pictures("dev", hk, st, n, seed=55, hard=hard, size=28 if hk == "ramps3" else None)); r = pool.map(meter, [(t["z"], t["kind"], t["text"]) for t in it], chunksize=8)
                few = [a for a, b in r if b <= 1000]; a = sum(h for h, _ in r); lo, hi = wilson(sum(few), len(few)) if few else (0, 1)
                out.append(dict(hide=hk, strength=st, varied=hard, n=n, held=a / n, few=len(few), few_held=float(np.mean(few)) if few else None, lo=lo, hi=hi))
                print(f"{hk:6} {st:.2f} {'varied' if hard else 'clean '} all {a / n:.0%} of {n} | counts up to 1,000: {np.mean(few) if few else 0:.0%} [{lo:.0%}-{hi:.0%}] of {len(few)}", flush=True)
    (RUNS.parent / "results/meter-edge.json").write_text(json.dumps(out, indent=1))
if __name__ == "__main__": main()
