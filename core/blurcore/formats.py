"""What each kind of secret can look like, as a small state machine per kind.

A state machine lets the decoder keep only answers that fit the format (a phone has
ten digits), and lets the leak meter count how many answers fit in total.
"""
import string
import numpy as np
from .made_up import CHARSET, STREETS, STATES
V = len(CHARSET)
CLS = {"d": string.digits, "U": string.ascii_uppercase, "l": string.ascii_lowercase, "X": "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
       "e": string.ascii_lowercase + string.digits + "._-", "h": string.ascii_lowercase + string.digits + "-",
       "r": CHARSET[1:], "a": CHARSET}

# The same digits in two writing styles are one secret, so the meter adds their probabilities and counts them once.
STYLES = {"phone": ["(ddd) ddd-dddd", "ddd-ddd-dddd", "+1 ddd ddd dddd", "ddd.ddd.dddd", "ddd ddd dddd"], "card": ["dddd dddd dddd dddd", "dddd-dddd-dddd-dddd"]}
def digits(text): return "".join(c for c in text.removeprefix("+1") if c.isdigit())
def restyle(d, style):
    it = iter(d); return "".join(next(it) if c == "d" else c for c in style)

class NFA:
    """Tiny builder: states are ints, edges are (from, set of characters or None, to)."""
    def __init__(self): self.n, self.e = 1, []
    def new(self): self.n += 1; return self.n - 1
    def eps(self, a, b): self.e.append((a, None, b))
    def one(self, a, chars): b = self.new(); self.e.append((a, frozenset(chars), b)); return b
    def lit(self, a, s):
        for c in s: a = self.one(a, c)
        return a
    def many(self, a, chars, lo, hi=None):          # lo..hi copies; hi None means no limit
        for _ in range(lo): a = self.one(a, chars)
        if hi is None: self.e.append((a, frozenset(chars), a)); return a if lo else self.join([a])
        ends = [a]
        for _ in range(hi - lo): a = self.one(a, chars); ends.append(a)
        return self.join(ends)
    def join(self, ends):
        b = self.new()
        for x in ends: self.eps(x, b)
        return b
    def tpl(self, a, t):                            # d = digit, X = code letter, rest literal
        for c in t: a = self.one(a, CLS[c] if c in "dX" else c)
        return a
    def compile(self, end):
        def close(S):
            S, todo = set(S), list(S)
            while todo:
                x = todo.pop()
                for a, c, b in self.e:
                    if a == x and c is None and b not in S: S.add(b); todo.append(b)
            return frozenset(S)
        start = close([0]); ids, order, nxt = {start: 0}, [start], []
        i = 0
        while i < len(order):
            row = [-1] * V
            for j, ch in enumerate(CHARSET):
                T = [b for a, c, b in self.e if c is not None and a in order[i] and ch in c]
                if T:
                    T = close(T)
                    if T not in ids: ids[T] = len(order); order.append(T)
                    row[j] = ids[T]
            nxt.append(row); i += 1
        return np.array(nxt, np.int32), np.array([end in S for S in order])

def build(kind):
    n = NFA()
    if kind in ("phone", "card", "code"):
        T = {**STYLES, "code": ["dddddd", "ddd ddd", "XXXX-XXXX", "XXXXXXXX", "XXXX-XXXX-XXXX"]}[kind]
        return n.compile(n.join([n.tpl(0, t) for t in T]))
    if kind == "name":
        f = n.many(n.one(0, CLS["U"]), CLS["l"], 1); mid = n.lit(n.one(n.lit(f, " "), CLS["U"]), ".")
        g = n.join([f, mid]); return n.compile(n.many(n.one(n.lit(g, " "), CLS["U"]), CLS["l"], 1))
    if kind == "email":
        a = n.many(n.one(0, CLS["l"] + CLS["d"]), CLS["e"], 1); b = n.many(n.lit(a, "@"), CLS["h"], 2)
        return n.compile(n.join([n.lit(b, "." + t) for t in ("com", "org", "net", "edu", "io", "co")]))
    if kind == "address":
        a = n.lit(n.many(0, CLS["d"], 1, 4), " "); w = n.many(n.one(a, CLS["U"]), CLS["l"], 1); s = n.lit(w, " ")
        st = n.join([n.lit(s, x) for x in STREETS])
        apt = n.many(n.lit(st, ", Apt "), CLS["d"], 1, 2); apt = n.join([apt, n.one(apt, "ABC")])
        c = n.many(n.one(n.lit(st, ", "), CLS["U"]), CLS["l"], 1); c = n.lit(c, ", "); c = n.join([n.lit(c, x) for x in STATES])
        return n.compile(n.join([st, apt, c]))
    if kind == "random": return n.compile(n.many(0, CLS["r"], 4))
    return n.compile(n.many(0, CLS["a"], 1))        # "any": no rule at all

def total(kind, length=None):
    """How many secrets fit the format. Open-ended formats need a length."""
    nxt, acc = build(kind); v = np.zeros(len(nxt), object); v[0] = 1; tot = 0
    for i in range(1, 41):
        w = np.zeros(len(nxt), object)
        for q in range(len(nxt)):
            if v[q]:
                for x in nxt[q]:
                    if x >= 0: w[x] += v[q]
        v = w; k = sum(v[acc])
        if length is None: tot += k
        elif i == length: return int(k)
    return int(tot)
