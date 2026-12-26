"""The format decoder and the leak meter, checked against counting every string by hand."""
import string, itertools, numpy as np, blurcore.decode as D, blurcore.formats as F

def test_against_brute_force(monkeypatch):
    real = F.build
    def tiny(kind):
        if kind != "tiny": return real(kind)
        n = F.NFA(); return n.compile(n.join([n.tpl(0, "dd"), n.tpl(0, "d-d")]))
    monkeypatch.setattr(D, "build", tiny)
    z = np.random.default_rng(0).normal(size=(9, 1 + F.V)) * 2; z[:, 1 + D.IDX["3"]] += 3; z[:, 1 + D.IDX["7"]] += 3; z[:, 0] += 3
    P = D.softmax(z); every = [a + m + b for m in ("", "-") for a, b in itertools.product(string.digits, repeat=2)]
    lp = np.array([D.logp(P, np.array([D.IDX[c] for c in s], np.int32), len(s)) for s in every]); Z = np.log(np.exp(lp).sum())
    r = D.read(z, "tiny", n=20000); assert abs(r["Z"] - Z) < 1e-9
    p = np.exp(lp - Z); seen = dict(zip(r["texts"], r["cnt"] / r["n"])); assert max(abs(seen.get(s, 0) - q) for s, q in zip(every, p)) < .015
    exact = np.searchsorted(np.cumsum(np.sort(p)[::-1]), .9) + 1; assert abs(D.left(r, .9)[0] - exact) <= 1.5

def test_every_secret_fits_its_format():
    from blurcore.made_up import KINDS, MadeUp
    m = MadeUp("dev", 3)
    for kind in KINDS[:-1]:
        nxt, acc = F.build(kind)
        for _ in range(200):
            q = 0
            for c in m.draw(kind)[1]: q = nxt[q][D.IDX[c]]; assert q >= 0
            assert acc[q]

def test_names_and_fonts_do_not_cross_splits():
    from blurcore.made_up import MadeUp; from blurcore.picture import families
    a, b, c = (MadeUp(s, 0) for s in ("train", "dev", "test"))
    for x, y in ((a, b), (a, c), (b, c)): assert not set(x.first + x.last + x.words) & set(y.first + y.last + y.words)
    f = [set(d["family"] for d in families(*s)) for s in (("train15", "trainmore"), ("dev",), ("test",))]
    assert not f[0] & f[1] and not f[0] & f[2] and not f[1] & f[2]

def test_two_styles_of_one_number_count_once():
    a, b = "415-555-0137", "415 555 0137"; z = np.full((24, 1 + F.V), -9.0)      # a picture that fits both styles equally well
    for i, (x, y) in enumerate(zip(a, b)): z[2 * i, 1 + D.IDX[x]] = z[2 * i, 1 + D.IDX[y]] = 9; z[2 * i + 1, 0] = 9
    r = D.read(z, "phone"); assert D.left(r, .9)[0] < 1.01 and len({F.digits(t) for t in r["texts"]}) == len(r["texts"])
    assert D.truth(r, "(415) 555-0137")[1] == 0
