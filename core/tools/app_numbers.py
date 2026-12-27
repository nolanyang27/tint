"""The few numbers the site quotes, taken straight from the test outputs.

    python tools/app_numbers.py --runs v1 v2
"""
import argparse, json, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
a = argparse.ArgumentParser(); a.add_argument("--runs", nargs=2, default=["v1", "v2"]); a = a.parse_args()
old, new = (json.loads((ROOT / "runs" / r / "eval-dev.json").read_text()) for r in a.runs)
WANT = [("gauss", .15), ("gauss", .2), ("gauss", .29), ("gauss", .54), ("blocks", .15), ("blocks", .2), ("blocks", .39), ("blocks", .57)]
def row(k):
    x, y = (next(r for r in t if (r["hide"], r["strength"]) == k) for t in (new, old)); pc = lambda v: round(100 * v, 1)
    sans = [v for f, v in x["font"].items() if f != "PT Serif"]
    return dict(hide=k[0], strength=k[1], pictures=x["n"], right=pc(x["exact"]), low=pc(x["lo"]), high=pc(x["hi"]), sans_only=pc(sum(sans) / len(sans)), serif_only=pc(x["font"]["PT Serif"]), phones_only=pc(x["kind"]["phone"]), before=pc(y["exact"]))
out = dict(covers="Whole secret exactly right. Phones, cards, codes, names, emails, addresses and random strings in equal parts, in four typefaces the network never saw: Open Sans, Work Sans, Albert Sans and PT Serif. 'right' is the shipped version, 'before' is version 1 on the same pictures. All in percent.", version=a.runs[1], rows=[row(k) for k in WANT])
ft = ROOT / "results/final-test.json"
if ft.exists():
    d = json.loads(ft.read_text()); g = {x["name"]: x for x in d["rows"]}; f = []
    for h, st in WANT:
        n = f"{'blur' if h == 'gauss' else 'blocks'} {st}"; v = lambda e, k="share": round(100 * g[n + e][k], 1)
        f.append(dict(hide=h, strength=st, pictures=g[n]["n"], right=v(""), low=v("", "lo"), high=v("", "hi"), sans_only=v(", sans"), serif_only=v(", serif"), phones_only=v(", phones"), before=v(", version 1")))
    out["final"] = dict(covers="The one-time final test, on eight typefaces never trained or tuned on: Arimo, Inter, Roboto, Source Serif 4, Figtree, Asap, Hind and Bitter. Same kinds of secret. 'before' is version 1 on the same pictures. All in percent.", rows=f)
(ROOT / "results").mkdir(exist_ok=True); (ROOT / "results/app-numbers.json").write_text(json.dumps(out, indent=1)); print(json.dumps(out["rows"]))
