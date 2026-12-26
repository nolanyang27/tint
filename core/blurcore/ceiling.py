"""Is a strength impossible, or is our network just too weak?   python -m blurcore.ceiling

A cheating reader that no real attacker could be: it knows it is a phone number, knows the exact place and
size, and redraws every candidate digit. Case A also knows the exact font. Case B gets the best match among
the 15 version-1 fonts instead. It searches left to right and keeps the best partial numbers. If even A fails, the information is gone. If A works
and B fails, what is missing is knowledge of the font.
"""
import argparse
import cv2, numpy as np
from .made_up import MadeUp
from .picture import MARGIN, blocks, draw_text, families, load_font
CELLS = [("gauss", .29, 28), ("gauss", .54, 14), ("blocks", .39, 28), ("blocks", .57, 14)]

def hidden(cov, kind, px, ox, oy):
    img = np.round(255 - 255 * cov)
    if kind == "gauss": return cv2.GaussianBlur(img, (0, 0), px, borderType=cv2.BORDER_REPLICATE)
    b = max(2, round(px)); h, w = img.shape; ex, ey = np.unique(np.clip(np.arange(-ox, w + b, b), 0, w)), np.unique(np.clip(np.arange(-oy, h + b, b), 0, h))
    return np.add.reduceat(np.add.reduceat(img, ey[:-1], 0), ex[:-1], 1) / np.outer(np.diff(ey), np.diff(ex))

def search(img, tpl, font, size, kind, px, ox, oy, beam):
    """Likeliest digits, left to right. Every partial number is redrawn, hidden the same way, and compared on the
    columns that later digits can no longer change, the same columns for all."""
    sofar = [""]; reach = 2.5 * px if kind == "gauss" else 0
    look = lambda s: hidden(draw_text(s, font, size, 0, 0, MARGIN, MARGIN), kind, px, ox, oy).astype(np.float64)
    for i, c in enumerate(tpl):
        sofar = [s + d for s in sofar for d in ("0123456789" if c == "d" else c)]
        if c != "d": continue
        last = i == len(tpl) - 1; ends = [MARGIN * size + font.getlength(s) for s in sofar]
        cut = img.shape[1] if last else int(min(ends) - reach) if kind == "gauss" else int((min(ends) + ox) // px)
        cut = max(1, min(cut, img.shape[1])); cost = []
        for s in sofar:
            p = look(s); out = np.full((img.shape[0], cut), 255.0); w = min(cut, p.shape[1]); out[:, :w] = p[:img.shape[0], :w]; cost.append(((out - img[:, :cut]) ** 2).sum())
        o = np.argsort(cost)[:beam]; sofar = [sofar[j] for j in o]
    return float(np.sort(cost)[0]), sofar[0]

def main():
    a = argparse.ArgumentParser(); a.add_argument("--n", type=int, default=40); a.add_argument("--beam", type=int, default=60); a.add_argument("--others", type=int, default=0); a.add_argument("--cell", type=int); a = a.parse_args(); fams, others = families("dev"), families("train15"); rng = np.random.default_rng(9); m = MadeUp("dev", "ceiling"); tpl = "ddd-ddd-dddd"
    print(f"phone numbers, n={a.n} per row, digits free, whole number exactly right")
    for kind, st, size in (CELLS if a.cell is None else [CELLS[a.cell]]):
        hit = np.zeros(3); dig = np.zeros(3)
        for i in range(a.n):
            s = m.fill(tpl); font = load_font(fams[i % 4], size, 400); px = st * size; b = max(2, round(px)); ox, oy = int(rng.integers(b)), int(rng.integers(b))
            img = hidden(draw_text(s, font, size, 0, 0, MARGIN, MARGIN), kind, px if kind == 'gauss' else b, ox, oy); img = np.round(img)
            _, A = search(img, tpl, font, size, kind, px if kind == 'gauss' else b, ox, oy, a.beam)
            noisy = img if kind != "gauss" else cv2.imdecode(cv2.imencode(".jpg", img.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 90])[1], 0).astype(np.float64)
            _, J = search(noisy, tpl, font, size, kind, px if kind == 'gauss' else b, ox, oy, a.beam) if kind == "gauss" else (0, A)
            if i >= a.others: hit[:2] += [A == s, J == s]; dig[:2] += [np.mean([x == y for x, y in zip(g, s) if y != '-']) for g in (A, J)]; continue
            B = min(search(img, tpl, load_font(o, size, 400), size, kind, px if kind == 'gauss' else b, ox, oy, a.beam) for o in others)[1]
            for j, g in enumerate((A, J, B)): hit[j] += g == s; dig[j] += np.mean([x == y for x, y in zip(g, s) if y != "-"])
        k = np.array([a.n, a.n, max(1, a.others)]); q, e = hit / k, dig / k
        print(f"{kind:7}{st} at {size} px | exact font known {q[0]:.0%} (digits {e[0]:.0%})" + (f" | same after JPEG 90: {q[1]:.0%} (digits {e[1]:.0%})" if kind == "gauss" else "") + (f" | nearest of 15 other fonts, n={a.others}: {q[2]:.0%} (digits {e[2]:.0%})" if a.others else ""), flush=True)
if __name__ == "__main__": main()
