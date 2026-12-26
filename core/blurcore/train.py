"""Train the reader on pictures drawn on the fly. Nothing is saved except the weights.

    python -m blurcore.train --name v1 --fonts train15 --minutes 45
"""
import argparse, copy, json, math, os, time, pathlib
import numpy as np, torch, torch.nn.functional as F
from .made_up import CHARSET, KINDS, MadeUp
from .model import Reader, steps
from .optim import Muon
from .picture import EM, H, families, random_hide, sample
RUNS = pathlib.Path(__file__).resolve().parent.parent / "runs"
IDX = {c: i + 1 for i, c in enumerate(CHARSET)}

def collate(items):
    w = max(x.shape[1] for x, _ in items); w = (w + 7) // 8 * 8
    X = np.zeros((len(items), 1, H, w), np.float32)
    for i, (x, _) in enumerate(items): X[i, 0, :, :x.shape[1]] = x
    return (torch.from_numpy(X), torch.tensor([steps(x.shape[1]) for x, _ in items]),
            torch.tensor([IDX[c] for _, s in items for c in s]), torch.tensor([len(s) for _, s in items]))

class Stream(torch.utils.data.IterableDataset):
    def __init__(self, fonts, bs, top, seed, vary, ramps=0.0): self.fonts, self.bs, self.top, self.seed, self.vary, self.ramps = fonts, bs, top, seed, vary, ramps
    def __iter__(self):
        torch.set_num_threads(1)
        wi = torch.utils.data.get_worker_info(); seed = self.seed + 1000 * (wi.id if wi else 0) + int(time.time()) % 100000
        rng = np.random.default_rng(seed); secrets = MadeUp("train", seed); fams = families(*self.fonts)
        while True:
            items = []
            while len(items) < 8 * self.bs:
                _, s = secrets.draw(); x, _ = sample(s, fams[rng.integers(len(fams))], rng, *random_hide(rng, self.top.item(), self.vary, self.ramps), vary=self.vary)
                if steps(x.shape[1]) >= len(s) + sum(a == b for a, b in zip(s, s[1:])): items.append((x, s))
            items.sort(key=lambda t: t[0].shape[1])
            for j in rng.permutation(8): yield collate(items[j * self.bs:(j + 1) * self.bs])

def greedy(lp, n):
    out = []
    for p, k in zip(lp.argmax(-1).tolist(), n.tolist()):
        s, last = "", 0
        for c in p[:k]:
            if c and c != last: s += CHARSET[c - 1]
            last = c
        out.append(s)
    return out

DEV_CELLS = [("gauss", .1), ("gauss", .2), ("gauss", .29), ("blocks", .2), ("blocks", .3), ("blocks", .39)]
def quick_dev(model, n=96):
    fams = families("dev"); res = {}
    model.eval()
    for kind, st in DEV_CELLS:
        rng = np.random.default_rng(7); m = MadeUp("dev", 7); items = []
        for i in range(n):
            _, s = m.draw(KINDS[i % 7]); items.append((sample(s, fams[i % 4], rng, kind, st, hard=False)[0], s))
        x, nx, _, _ = collate(items)
        with torch.no_grad(), torch.autocast("cpu", torch.bfloat16): y = model(x, nx * 2)
        g = greedy(y, nx); res[f"{kind}{st}"] = round(sum(a == s for a, (_, s) in zip(g, items)) / n, 3)
    return res

def main():
    a = argparse.ArgumentParser(); a.add_argument("--name"); a.add_argument("--fonts", default="train15"); a.add_argument("--minutes", type=float)
    a.add_argument("--bs", type=int, default=64); a.add_argument("--lr", type=float, default=2e-3); a.add_argument("--init"); a.add_argument("--muon", action="store_true"); a.add_argument("--vary", action="store_true"); a.add_argument("--cfg", default="{}"); a.add_argument("--resume", action="store_true")
    a.add_argument("--threads", type=int, default=3); a.add_argument("--ramp", type=float, default=.15); a.add_argument("--ramps", type=float, default=0.0, help="share of pictures hidden with swappy's filter"); a = a.parse_args()
    torch.set_num_threads(a.threads); out = RUNS / a.name; out.mkdir(parents=True, exist_ok=True)
    model = Reader(**json.loads(a.cfg)).to(memory_format=torch.channels_last); ema = copy.deepcopy(model)
    big = [p for n, p in model.named_parameters() if p.ndim > 1 and p[0].numel() > 16 and "head" not in n and "mid" not in n]; ids = {id(p) for p in big}
    opts = [Muon(big, a.lr), torch.optim.AdamW([p for p in model.parameters() if id(p) not in ids], a.lr / 10, betas=(.9, .98), weight_decay=.01)] if a.muon else [torch.optim.AdamW(model.parameters(), a.lr, betas=(.9, .98), weight_decay=.02)]
    peak = [o.param_groups[0]["lr"] for o in opts]
    step, used = 0, 0.0
    if a.init: model.start_from(torch.load(a.init, weights_only=True)["ema"]); ema.load_state_dict(model.state_dict())
    if a.resume and (out / "last.pt").exists():
        c = torch.load(out / "last.pt", weights_only=True); model.load_state_dict(c["model"]); ema.load_state_dict(c["ema"]); [o.load_state_dict(d) for o, d in zip(opts, c["opt"])]; step, used = c["step"], c["used"]
    top = torch.tensor(1.0 if a.init else .35).share_memory_()
    dl = iter(torch.utils.data.DataLoader(Stream(a.fonts.split(","), a.bs, top, 1, a.vary, a.ramps), batch_size=None, num_workers=1, prefetch_factor=24))
    total, t0, tl, run, seen = a.minutes * 60, time.time(), time.time(), 0.0, 0
    log = open(out / "log.txt", "a"); say = lambda s: (print(s, flush=True), log.write(s + "\n"), log.flush())
    def save(): 
        torch.save(dict(model=model.state_dict(), ema=ema.state_dict(), opt=[o.state_dict() for o in opts], step=step, used=used + time.time() - t0, cfg=model.cfg), out / "tmp.pt"); os.replace(out / "tmp.pt", out / "last.pt")
    last_save = time.time()
    while True:
        p = (used + time.time() - t0) / total
        if p >= 1: break
        if not a.init: top.fill_(min(1.0, .35 + .65 * p / a.ramp))
        f = min(1, (step + 1) / 400) * (.02 + .98 * .5 * (1 + math.cos(math.pi * p))); lr = a.lr * f
        for o, k in zip(opts, peak): o.param_groups[0]["lr"] = k * f
        x, nx, y, ny = next(dl); model.train()
        with torch.autocast("cpu", torch.bfloat16): z = model(x.to(memory_format=torch.channels_last), nx * 2, bool(model.look))
        ctc = lambda z: F.ctc_loss(F.log_softmax(z.float(), -1).transpose(0, 1), y, nx, ny, zero_infinity=True)
        loss = .75 * ctc(z[0]) + .25 * ctc(z[1]) if model.look else ctc(z)
        [o.zero_grad() for o in opts]; loss.backward(); gn = torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
        if not torch.isfinite(gn): say(f"skip {step}"); continue
        for o in opts: o.step()
        step += 1; run += loss.item(); seen += len(ny)
        d = min(.999, (step + 1) / (step + 10))
        with torch.no_grad():
            for e, m in zip(ema.state_dict().values(), model.state_dict().values()):
                e.lerp_(m, 1 - d) if e.is_floating_point() else e.copy_(m)
        if step % 250 == 0:
            say(f"{step} p={p:.3f} loss={run / 250:.3f} lr={lr:.1e} top={top.item():.2f} {seen / (time.time() - tl):.0f}/s"); run, seen, tl = 0.0, 0, time.time()
        if step % 2500 == 0: say(f"  dev {json.dumps(quick_dev(ema))}"); tl = time.time()
        if time.time() - last_save > 240: save(); last_save = time.time()
    save(); say(f"done {step} dev {json.dumps(quick_dev(ema))}")
if __name__ == "__main__": main()
