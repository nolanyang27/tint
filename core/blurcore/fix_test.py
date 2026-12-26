"""Does anything survive the solid cover?   python -m blurcore.fix_test --run v1

1. Cover many secrets and count how many different pictures come out. One means nothing is left.
2. Run the network on the covered pictures and count exact reads.
3. Length: an attacker who knows the font measures the box. Compare a tight box, a box rounded up
   to 16 px, and ours, on guessing the length and on picking the surname from a list. Ours is the
   same width for every secret, so its row is arithmetic: what is left when the box says nothing.
"""
import argparse, hashlib, json, multiprocessing as mp
from collections import Counter
import numpy as np, torch
from .evaluate import KINDS7, RUNS, decode_all, load, scores
from .made_up import MadeUp
from .picture import COVER, cover, families, load_font, sample

def main():
    a = argparse.ArgumentParser(); a.add_argument("--run", default="v1"); a.add_argument("--n", type=int, default=2100); a = a.parse_args(); torch.set_num_threads(2)
    fams, m, rng, S = families("dev"), MadeUp("dev", "k5"), np.random.default_rng(3), 28
    items = []; prints = Counter(); widest = 0
    for i in range(a.n):
        k = KINDS7[i % 7]; _, s = m.draw(k); f = fams[(i // 7) % 4]; x, img = sample(s, f, rng, "cover", 0, size=S, weight=400, hard=False)
        prints[hashlib.sha256(img.tobytes() + str(img.shape).encode()).hexdigest()] += 1; widest = max(widest, load_font(f, S, 700).getlength(s) / S); items.append(dict(kind=k, text=s, x=x))
    with mp.get_context("fork").Pool(2) as pool: hit = np.mean([t["best"] == t["text"] for t in decode_all(scores(load(a.run), items[:700]), pool)])
    print(f"{a.n} secrets covered -> {len(prints)} different picture(s). Widest secret {widest:.1f} font sizes, cover {COVER}. Network exact reads: {hit:.1%} of 700")
    out = dict(n=a.n, pictures=len(prints), network_exact=float(hit), widest=widest, boxes={})
    names = sorted(set(m.last)); test = [names[i] for i in rng.integers(0, len(names), 2000)]; r16 = lambda w: np.ceil(w / 16) * 16
    for label, box in (("tight box", lambda w: np.ceil(w)), ("rounded up to 16 px", r16), ("our fixed cover", lambda w: 0 * w + cover(S).shape[1])):
        top10, length = [], []
        for f in fams:
            font = load_font(f, S, 400); W = box(np.array([font.getlength(n) for n in names])); L = np.array([len(n) for n in names])
            for n in test[:500]:
                i = names.index(n); same = np.nonzero(W == W[i])[0]; top10.append(min(1, 10 / len(same))); length.append(Counter(L[same]).most_common(1)[0][1] / len(same))
        out["boxes"][label] = dict(top10=float(np.mean(top10)), length=float(np.mean(length))); print(f"{label:20} surname in top 10 of {len(names)}: {np.mean(top10):6.1%}   exact length: {np.mean(length):6.1%}")
    print(f"{'guessing blind':20} surname in top 10 of {len(names)}: {10 / len(names):6.1%}   exact length: {Counter(map(len, names)).most_common(1)[0][1] / len(names):6.1%}")
    out["blind"] = dict(top10=10 / len(names), length=Counter(map(len, names)).most_common(1)[0][1] / len(names)); (RUNS / a.run / "k5.json").write_text(json.dumps(out, indent=1))
if __name__ == "__main__": main()
