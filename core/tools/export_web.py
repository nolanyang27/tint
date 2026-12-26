"""Write everything the browser needs: network, format rules, calibration and check values.

    python tools/export_web.py --run v1
"""
import argparse, json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(ROOT))
import numpy as np, onnx, torch, warnings
from onnx import TensorProto, numpy_helper, helper
from blurcore.decode import left, machine, read
from blurcore.evaluate import load
from blurcore.formats import STYLES, total
from blurcore.made_up import CHARSET, MadeUp
from blurcore.picture import EM, families, hide, load_font, draw_text, prepare
a = argparse.ArgumentParser(); a.add_argument("--run", default="v1"); a = a.parse_args(); OUT = ROOT / "web"

class Named(torch.nn.Module):
    def __init__(s, m): super().__init__(); s.m = m
    def forward(s, strip): return s.m(strip)
def fold(m):   # merge each normalisation layer into the convolution before it
    for c in m.children(): fold(c)
    if isinstance(m, torch.nn.Sequential):
        k = list(m._modules)
        for x, y in zip(k, k[1:]):
            if isinstance(m._modules[x], torch.nn.Conv2d) and isinstance(m._modules[y], torch.nn.BatchNorm2d):
                m._modules[x] = torch.nn.utils.fusion.fuse_conv_bn_eval(m._modules[x], m._modules[y]); m._modules[y] = torch.nn.Identity()
    return m
raw = load(a.run); model_info = dict(weights=sum(p.numel() for n, p in raw.named_parameters() if not n.startswith("mid.")), attention_layers=len(raw.look)); model = fold(raw); tmp = "/tmp/reader32.onnx"; warnings.filterwarnings("ignore")
torch.onnx.export(Named(model), (torch.zeros(1, 1, 24, 160),), tmp, input_names=["strip"], output_names=["scores"], dynamic_axes={"strip": {3: "W"}, "scores": {1: "T"}}, opset_version=17, dynamo=False)
g = onnx.load(tmp); keep, casts = [], []
for t in g.graph.initializer:              # store weights as 8-bit, one scale per output channel; compute in 32-bit
    if t.data_type == TensorProto.FLOAT and np.prod(t.dims) > 2000 and len(t.dims) in (2, 4):
        w = numpy_helper.to_array(t); n = t.name; ax = 0 if w.ndim == 4 else 1; sc = np.abs(w).max(tuple(i for i in range(w.ndim) if i != ax), keepdims=True) / 127 + 1e-12
        keep += [numpy_helper.from_array(np.round(w / sc).astype(np.int8), n + "_i8"), numpy_helper.from_array(sc.ravel().astype(np.float32), n + "_scale")]
        casts.append(helper.make_node("DequantizeLinear", [n + "_i8", n + "_scale"], [n], axis=ax))
    else: keep.append(t)
del g.graph.initializer[:]; g.graph.initializer.extend(keep); nodes = casts + list(g.graph.node); del g.graph.node[:]; g.graph.node.extend(nodes)
onnx.checker.check_model(g); onnx.save(g, OUT / "reader.onnx")

F = {}
for k in ("phone", "card", "code", "name", "email", "address", "random", "any"):
    nxt, acc, eq, ec, et = machine(k)
    F[k] = dict(n=len(nxt), accept=np.nonzero(acc)[0].tolist(), edges=np.stack([eq, ec, et], 1).ravel().tolist(), total=float(sum(total(k, n) for n in range(1, 35))) / len(STYLES.get(k, [1])), **({"styles": STYLES[k]} if k in STYLES else {}))
(OUT / "formats.json").write_text(json.dumps(F, separators=(",", ":")))

import onnxruntime as ort
s = ort.InferenceSession(str(OUT / "reader.onnx")); cases = []; rng = np.random.default_rng(5); mk = MadeUp("dev", 5); fams = families("dev")
for i, (kind, hk, st) in enumerate([("phone", "gauss", .2), ("card", "blocks", .25), ("name", "gauss", .15), ("email", "blocks", .2), ("random", "gauss", .3), ("code", "blocks", .4)]):
    text = mk.draw(kind)[1]; size = [20, 13.5, 32, 16, 27, 40][i]; font = load_font(fams[i % 4], size, 400); cov = draw_text(text, font, size, 0, 0, .75, .75)
    clean = np.round(255 - 255 * cov); px = st * size; b = max(1, round(px))
    if hk == "gauss": hid = hide(clean, hk, px, rng); ox = oy = 0
    else:
        class R:      # fixed grid start
            v = iter([3 % b, 1 % b])
            def integers(self, n): return next(self.v)
        hid = hide(clean, hk, px, R()); ox, oy = 3 % b, 1 % b
    hid = np.clip(np.round(hid), 0, 255); strip = prepare(hid, size); z = s.run(None, {"strip": strip[None, None]})[0][0]
    zt = model(torch.from_numpy(strip)[None, None]).detach().numpy()[0]; z = np.round(z, 4); r = read(z, kind)
    cases.append(dict(text=text, kind=kind, hide=hk, strength=st, fontPx=size, ox=ox, oy=oy, w=clean.shape[1], h=clean.shape[0], clean=clean.astype(int).ravel().tolist(), hidden=hid.astype(int).ravel().tolist(),
        strip=np.round(strip, 5).ravel().tolist(), scores=[round(float(v), 4) for v in z.ravel()], T=len(z), best=r["texts"][0], left90=left(r, .9)[0], torch_gap=float(np.abs(z - zt).max())))
(OUT / "sample.json").write_text(json.dumps(cases, separators=(",", ":")))
(OUT / "version.json").write_text(json.dumps(dict(version=a.run, **model_info)))
print("reader.onnx %.2f MB" % ((OUT / "reader.onnx").stat().st_size / 1e6), "| torch vs onnx max gap", max(c["torch_gap"] for c in cases))
for c in cases: print(c["kind"], c["hide"], c["strength"], repr(c["text"]), "->", repr(c["best"]), "left", round(c["left90"], 1))
