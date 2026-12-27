"""Score a trained network on made-up secrets it draws itself. Never opens a picture file.

    python -m blurcore.evaluate --run v1 --split dev --n 300
    python -m blurcore.evaluate --shipped --n 210            the exact file the website uses, no training needed
The final sets (splits "test" and "sealed") are locked: they need --open-final-set and should be run once.
"""
import argparse, json, math, pathlib, multiprocessing as mp
import numpy as np, torch
from .decode import read, left, truth
from .made_up import KINDS, MadeUp
from .model import Reader, steps
from .picture import families, sample
from .train import RUNS, collate, greedy
GRID = [("gauss", s) for s in (.1, .15, .2, .25, .35, .42)] + [("blocks", s) for s in (.1, .15, .2, .25, .3, .45)]
REAL = [("gauss", .29, 28), ("gauss", .54, 14), ("blocks", .39, 28), ("blocks", .57, 14)]   # medians of real tools: 2x screen, normal screen
SWAPPY = [("ramps3", .272, 28), ("ramps2", .444, 14)]   # swappy's own filter at its fixed size, on a 2x and a normal screen
KINDS7 = ["phone", "card", "code", "name", "email", "address", "random"]

def load(run, which="ema"):
    c = torch.load(RUNS / run / "last.pt", weights_only=True); m = Reader(**c["cfg"]); m.load_state_dict(c[which]); return m.eval()

def load_shipped():
    """The exact file the browser gets, run by ONNX Runtime."""
    import onnxruntime as ort
    o = ort.SessionOptions(); o.intra_op_num_threads = torch.get_num_threads(); s = ort.InferenceSession(str(RUNS.parent / "web/reader.onnx"), o)
    return lambda x, width: torch.from_numpy(np.concatenate([np.pad(z := s.run(None, {"strip": x[i:i + 1, :, :, :int(w)].numpy()})[0], ((0, 0), (0, 2 * ((x.shape[3] + 3) // 4) - z.shape[1]), (0, 0))) for i, w in enumerate(width)]))

def pictures(split, hide_kind, strength, n, seed=11, kinds=KINDS7, hard=False, fams=None, jpeg=None, size=None):
    fams = fams or families(split); rng = np.random.default_rng([seed, int(strength * 1000), len(hide_kind)]); m = MadeUp("test" if split == "sealed" else split, f"{seed}{hide_kind}{strength}")
    out = []
    for i in range(n):
        k = kinds[i % len(kinds)]; _, s = m.draw(k); f = fams[(i // len(kinds)) % len(fams)]
        x, _ = sample(s, f, rng, hide_kind, strength, hard=hard, jpeg=jpeg, size=size); out.append(dict(kind=k, text=s, font=f["family"], x=x))
    return out

def scores(model, items, bs=64):
    o = sorted(range(len(items)), key=lambda i: items[i]["x"].shape[1])
    for a in range(0, len(o), bs):
        b = [items[i] for i in o[a:a + bs]]; x, nx, _, _ = collate([(t["x"], t["text"]) for t in b])
        with torch.no_grad(), torch.autocast("cpu", torch.bfloat16): y = model(x, nx * 2).float()
        for t, z, k, g in zip(b, y.numpy(), nx.tolist(), greedy(y, nx)): t["z"], t["greedy"] = z[:k].copy(), g
    return items

def edit(a, b):
    p = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        q = [i]
        for j, y in enumerate(b, 1): q.append(min(p[j] + 1, q[-1] + 1, p[j - 1] + (x != y)))
        p = q
    return p[-1]

def wilson(k, n):
    p = k / n; z = 1.96; d = 1 + z * z / n; c = p + z * z / 2 / n; h = z * math.sqrt(p * (1 - p) / n + z * z / 4 / n / n); return (c - h) / d, (c + h) / d

def work(a):
    z, kind, text, temp, n = a; r = read(z, kind, temp, n)
    if r is None: return dict(best="", left=float("inf"), lp=-99.0, above=1.0)
    lp, ab = truth(r, text); return dict(best=r["texts"][0], left=left(r, .9)[0], lp=lp, above=ab)

def decode_all(items, pool, temp=1.0, n=300):
    for t, r in zip(items, pool.map(work, [(t["z"], t["kind"] if t["kind"] not in ("phrase", "password") else "any", t["text"], temp, n) for t in items], chunksize=8)): t.update(r)
    return items

def matched(model, split, n, pool):
    """Garske and Noack 2022, table 1, as closely as we can: 22 px text, block average, short passwords.
    Their tests use Arial, and they don't say if the test words were new. Here fonts and words were never seen."""
    theirs = {4: 65.63, 6: 78.90, 8: 97.66}
    for b in (4, 6, 8):
        it = decode_all(scores(model, pictures(split, "blocks", b / 22, n, seed=31, kinds=["password"], size=22)), pool); ok = [t["best"] == t["text"] for t in it]; lo, hi = wilson(sum(ok), n)
        print(f"22 px text, {b}x{b} blocks, n={n}: whole texts wrong {1 - np.mean(ok):.1%} [{1 - hi:.0%}-{1 - lo:.0%}], theirs {theirs[b]}%  | character error {np.mean([edit(t['best'], t['text']) / len(t['text']) for t in it]):.1%}", flush=True)

def opening(model, split, n, pool):
    """How strong can a blur be and still be read nearly every time? Finer steps, short secrets, 32 px."""
    for hk, grid in (("gauss", np.arange(.12, .311, .02)), ("blocks", np.arange(.12, .311, .02))):
        for st in grid:
            it = decode_all(scores(model, pictures(split, hk, float(st), n, seed=41, kinds=["phone", "name", "code", "email"], size=32)), pool); ok = np.array([t["best"] == t["text"] for t in it])
            print(f"{hk:7}{st:.2f}  all {ok.mean():4.0%}  " + "  ".join(f"{k} {np.mean([o for o, t in zip(ok, it) if t['kind'] == k]):4.0%}" for k in ("phone", "name", "code", "email")) + f"  (n={n})", flush=True)

def main():
    a = argparse.ArgumentParser(); a.add_argument("--opening", action="store_true"); a.add_argument("--shipped", action="store_true"); a.add_argument("--matched", action="store_true"); a.add_argument("--run", default="v1"); a.add_argument("--split", default="dev"); a.add_argument("--n", type=int, default=280); a.add_argument("--threads", type=int, default=2)
    a.add_argument("--hard", action="store_true"); a.add_argument("--jpeg", type=int); a.add_argument("--swappy", action="store_true"); a.add_argument("--open-final-set", action="store_true"); a = a.parse_args()
    if a.split in ("test", "sealed") and not a.open_final_set: raise SystemExit("The final sets are locked.")
    if a.shipped: a.run = json.loads((RUNS.parent / "web/version.json").read_text())["version"]
    (RUNS / a.run).mkdir(parents=True, exist_ok=True); torch.set_num_threads(a.threads); model = load_shipped() if a.shipped else load(a.run); rows = []
    with mp.get_context("fork").Pool(a.threads) as pool:
        if a.matched: return matched(model, a.split, a.n, pool)
        if a.opening: return opening(model, a.split, a.n, pool)
        print(f"run={a.run}{' (shipped 8-bit file)' if a.shipped else ''} split={a.split} n={a.n} per row  fonts={[f['family'] for f in families(a.split)]}")
        print("hide    share  no-rule  with-format [95% range]  char-err | " + " ".join(f"{k[:6]:>6}" for k in KINDS7) + " | by font")
        for hk, st, size in (SWAPPY if a.swappy else [(*g, None) for g in GRID] + REAL):
            it = decode_all(scores(model, pictures(a.split, hk, st, a.n, hard=a.hard, jpeg=a.jpeg, size=size)), pool)
            ok = np.array([t["best"] == t["text"] for t in it]); g = np.mean([t["greedy"] == t["text"] for t in it]); lo, hi = wilson(ok.sum(), len(ok))
            cer = np.mean([edit(t["greedy"], t["text"]) / len(t["text"]) for t in it])
            by = lambda key: {v: float(np.mean([o for o, t in zip(ok, it) if t[key] == v])) for v in dict.fromkeys(t[key] for t in it)}
            bk, bf = by("kind"), by("font"); rows.append(dict(hide=hk, strength=st, size=size, n=a.n, greedy=float(g), exact=float(ok.mean()), lo=lo, hi=hi, cer=float(cer), kind=bk, font=bf))
            print(f"{hk:7} {st:.2f}{'*' if size else ' '}  {g:6.1%}   {ok.mean():6.1%} [{lo:.0%}-{hi:.0%}]        {cer:6.1%} | " + " ".join(f"{bk[k]:6.0%}" for k in KINDS7) + " | " + " ".join(f"{v:.0%}" for v in bf.values()), flush=True)
    (RUNS / a.run / f"eval-{a.split}{'-shipped' if a.shipped else ''}{'-hard' if a.hard else ''}{'-swappy' if a.swappy else ''}{f'-jpeg{a.jpeg}' if a.jpeg else ''}.json").write_text(json.dumps(rows, indent=1))
if __name__ == "__main__": main()
