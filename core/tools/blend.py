"""Average the weights of two trained versions of the same network.

    python tools/blend.py --a v3 --b v4 --share .5 --out v5
Extra training on a new kind of blur costs a little everywhere else. Averaging before and after often keeps both
(Wortsman et al. 2022, "Robust fine-tuning of zero-shot models").
"""
import argparse, pathlib, torch
RUNS = pathlib.Path(__file__).resolve().parent.parent / "runs"
p = argparse.ArgumentParser(); p.add_argument("--a"); p.add_argument("--b"); p.add_argument("--share", type=float, default=.5); p.add_argument("--out"); p = p.parse_args()
a, b = (torch.load(RUNS / r / "last.pt", weights_only=True) for r in (p.a, p.b)); assert a["cfg"] == b["cfg"]
mix = {k: v + p.share * (b["ema"][k] - v) if v.is_floating_point() else b["ema"][k] for k, v in a["ema"].items()}
(RUNS / p.out).mkdir(exist_ok=True); torch.save(dict(ema=mix, cfg=a["cfg"], blend=[p.a, p.b, p.share]), RUNS / p.out / "last.pt")
