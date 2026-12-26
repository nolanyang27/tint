"""Turn the network's scores into an answer and an honest count of what is left.

This only ever runs on pictures that blurcore.picture drew itself from a made-up secret. Nothing in this
folder opens an image file, and there is no command that takes a picture and prints text. Keep it that way.

The network gives a score per step and character. Let p(s) be the total CTC
probability of string s. For a format L (say, phone numbers) the chance that the
secret is s, given that it fits L, is p(s) / Z with Z the sum of p over all of L.
Z comes from one exact pass over (step, format state, last character).

The leak meter then draws strings from that distribution and estimates how many
strings are at least as likely as a given one (Dell'Amico and Filippone 2015,
"Monte Carlo Strength Evaluation"): the average of 1/p over the likelier draws.
"""
import functools
import numpy as np, numba as nb
from .formats import STYLES, build, digits, restyle
from .made_up import CHARSET
IDX = {c: i for i, c in enumerate(CHARSET)}

@functools.lru_cache(None)
def machine(kind):
    nxt, acc = build(kind); q, c = np.nonzero(nxt >= 0); to = nxt[q, c]
    order = np.argsort(to * 1000 + c, kind="stable")       # edges grouped by where they land
    return nxt, acc, q[order].astype(np.int32), c[order].astype(np.int32), to[order].astype(np.int32)

@nb.njit(cache=True)
def forward(P, nQ, eq, ec, et):
    """P is steps x (1 + V) probabilities. Returns scaled tables and log scale."""
    T, V = P.shape[0], P.shape[1] - 1
    N = np.zeros((T + 1, nQ, V)); B = np.zeros((T + 1, nQ)); B[0, 0] = 1.0; L = 0.0
    for t in range(T):
        y = P[t]; A = np.zeros(nQ); z = 0.0
        for q in range(nQ):
            a = 0.0
            for c in range(V): a += N[t, q, c]
            A[q] = a
            B[t + 1, q] = y[0] * (B[t, q] + a); z += B[t + 1, q]
        for q in range(nQ):
            for c in range(V):
                if N[t, q, c] > 0: N[t + 1, q, c] = y[c + 1] * N[t, q, c]
        for k in range(len(eq)):
            q, c = eq[k], ec[k]; g = B[t, q] + A[q] - N[t, q, c]
            if g > 0: N[t + 1, et[k], c] += y[c + 1] * g
        for q in range(nQ):
            for c in range(V): z += N[t + 1, q, c]
        if z <= 0: return N, B, -np.inf
        for q in range(nQ):
            B[t + 1, q] /= z
            for c in range(V): N[t + 1, q, c] /= z
        L += np.log(z)
    return N, B, L

@nb.njit(cache=True)
def draw(N, B, acc, eq, ec, et, first, n, U):
    """n strings drawn exactly from p(s | format). U holds uniform random numbers."""
    T, nQ, V = N.shape[0] - 1, N.shape[1], N.shape[2]
    S = np.zeros((nQ, V)); S0 = B[T] * acc; tot = 0.0
    for q in range(nQ):
        tot += S0[q]
        if acc[q]:
            for c in range(V): tot += N[T, q, c]
    out = np.full((n, T), -1, np.int32); ln = np.zeros(n, np.int32)
    for i in range(n):
        u = U[i, T] * tot; q = -1; c = -1
        for a in range(nQ):
            if not acc[a]: continue
            u -= B[T, a]; q = a; c = -1
            if u <= 0: break
            for b in range(V):
                if N[T, a, b] > 0:
                    u -= N[T, a, b]; c = b
                    if u <= 0: break
            if u <= 0: break
        k = 0
        for t in range(T - 1, -1, -1):
            if c < 0:                                   # blank at step t: any last character before it
                s = B[t, q]
                for b in range(V): s += N[t, q, b]
                u = U[i, t] * s - B[t, q]
                if u > 0:
                    for b in range(V):
                        if N[t, q, b] > 0:
                            u -= N[t, q, b]; c = b
                            if u <= 0: break
            else:                                       # character c at step t: carried on, or just written
                s = N[t, q, c]; j0, j1 = first[q, c, 0], first[q, c, 1]
                for j in range(j0, j1):
                    p = eq[j]; s += B[t, p]
                    for b in range(V):
                        if b != c: s += N[t, p, b]
                u = U[i, t] * s - N[t, q, c]
                if u > 0:
                    out[i, k] = c; k += 1; done = False; lastp, lastb = -1, -1
                    for j in range(j0, j1):
                        p = eq[j]
                        if B[t, p] > 0:
                            u -= B[t, p]; lastp, lastb = p, -1
                            if u <= 0: break
                        for b in range(V):
                            if b != c and N[t, p, b] > 0:
                                u -= N[t, p, b]; lastp, lastb = p, b
                                if u <= 0: done = True; break
                        if done: break
                    q, c = lastp, lastb
        if c >= 0: out[i, k] = c; k += 1
        ln[i] = k
        for a in range(k // 2): out[i, a], out[i, k - 1 - a] = out[i, k - 1 - a], out[i, a]
    return out, ln, tot

@nb.njit(cache=True)
def logp(P, s, m):
    """log of the total CTC probability of one string."""
    T = P.shape[0]; a = np.zeros(2 * m + 1); a[0] = 1.0; L = 0.0; b = np.zeros(2 * m + 1)
    for t in range(T):
        z = 0.0
        for j in range(2 * m + 1):
            v = a[j]
            if j > 0: v += a[j - 1]
            if j % 2 == 1 and j > 1 and s[j // 2] != s[j // 2 - 1]: v += a[j - 2]
            b[j] = v * (P[t, 0] if j % 2 == 0 else P[t, s[j // 2] + 1]); z += b[j]
        if z <= 0: return -np.inf
        for j in range(2 * m + 1): a[j] = b[j] / z
        L += np.log(z)
    e = a[2 * m] + (a[2 * m - 1] if m else 0.0)
    return L + np.log(e) if e > 0 else -np.inf

@functools.lru_cache(None)
def _first(kind):
    nxt, acc, eq, ec, et = machine(kind); f = np.zeros((len(nxt), nxt.shape[1], 2), np.int32)
    for j in range(len(eq)):
        if f[et[j], ec[j], 1] == 0: f[et[j], ec[j], 0] = j
        f[et[j], ec[j], 1] = j + 1
    return f

@nb.njit(cache=True)
def uniforms(seed, rows, cols):
    """mulberry32, so the browser code can draw the very same numbers."""
    M = 0xFFFFFFFF; a = seed & M; out = np.zeros((rows, cols))
    for i in range(rows):
        for j in range(cols):
            a = (a + 0x6D2B79F5) & M
            t = ((a ^ (a >> 15)) * (1 | a)) & M
            t = ((t + (((t ^ (t >> 7)) * (61 | t)) & M)) & M) ^ t
            out[i, j] = ((t ^ (t >> 14)) & M) / 4294967296.0
    return out

def softmax(z, temp=1.0):
    z = np.asarray(z, np.float64) / temp; z -= z.max(-1, keepdims=True); e = np.exp(z); return e / e.sum(-1, keepdims=True)

def read(scores, kind="any", temp=1.0, n=400, seed=1):
    """scores: steps x (1 + V) raw network output. Returns dict with the draws, best first."""
    P = softmax(scores, temp); nxt, acc, eq, ec, et = machine(kind)
    N, B, L = forward(P, len(nxt), eq, ec, et)
    if not np.isfinite(L): return None
    U = uniforms(seed, n, len(P) + 1)
    out, ln, tot = draw(N, B, acc, eq, ec, et, _first(kind), n, U)
    if tot <= 0: return None
    Z = L + np.log(tot); seen, cnt = np.unique(out, axis=0, return_counts=True)
    texts = ["".join(CHARSET[c] for c in s if c >= 0) for s in seen]; score = lambda t: logp(P, np.array([IDX[c] for c in t], np.int32), len(t)) - Z
    if kind in STYLES:
        bag = {}
        for t, c in zip(texts, cnt): bag[digits(t)] = bag.get(digits(t), 0) + c
        rows = []
        for d, c in bag.items():
            v = [score(restyle(d, st)) for st in STYLES[kind]]; j = int(np.argmax(v)); rows.append((restyle(d, STYLES[kind][j]), c, float(np.logaddexp.reduce(v))))
        texts, cnt, lp = [r[0] for r in rows], np.array([r[1] for r in rows]), np.array([r[2] for r in rows])
    else: lp = np.array([score(t) for t in texts])
    o = np.argsort(-lp, kind="stable")
    return dict(P=P, Z=Z, lp=lp[o], cnt=cnt[o], texts=[texts[i] for i in o], n=n, kind=kind)

def left(r, level):
    """Smallest group of likeliest strings holding `level` of the probability: its size, and its cut-off."""
    cum = np.cumsum(r["cnt"]) / r["n"]; k = int(np.searchsorted(cum, level - 1e-9)); k = min(k, len(cum) - 1)
    return max(1.0, float(np.sum(r["cnt"][:k + 1] * np.exp(-r["lp"][:k + 1])) / r["n"])), r["lp"][k]

def truth(r, text):
    """log probability of the true secret, and the share of probability on likelier ones."""
    same = [restyle(digits(text), st) for st in STYLES[r["kind"]]] if r["kind"] in STYLES else [text]
    lp = float(np.logaddexp.reduce([logp(r["P"], np.array([IDX[c] for c in t], np.int32), len(t)) for t in same]) - r["Z"])
    return lp, float(np.sum(r["cnt"][r["lp"] > lp + 1e-9]) / r["n"])
