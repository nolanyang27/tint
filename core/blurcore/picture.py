"""Draw a made-up secret, hide it with blur or blocks, and prepare it for the network.

All strengths are a share of the font size: 0.2 means a Gaussian sigma (or a block
width) of 0.2 x the font size in pixels.
"""
import json, pathlib
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont
cv2.setNumThreads(0)
FONTS = pathlib.Path(__file__).resolve().parent.parent / "fonts"
EM, H = 16, 24          # the network sees text at 16 px font size in a 24 px strip
MARGIN = 0.75           # default space left and right of the text, in font sizes

COVER = 24              # the solid cover is always 24 font sizes wide and 1.5 tall, whatever it hides

def cover(size):
    """The fix. Takes no text and no picture on purpose: the result cannot depend on the secret."""
    return np.zeros((int(np.ceil(1.5 * size)), int(np.ceil(COVER * size))), np.float32)

def families(*splits):
    return [f for f in json.loads((FONTS / "fonts.json").read_text()) if f["split"] in splits]

_cache = {}
def load_font(fam, size, weight):
    files = fam["files"]; var = [f for f in files if "[" in f]
    if var: path = FONTS / fam["dir"] / var[0]
    else:
        names = {400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold"}
        pick = [f for f in files if f.endswith(f"-{names[weight]}.ttf")] or [f for f in files if "Regular" in f] or files
        path = FONTS / fam["dir"] / pick[0]
    key = (str(path), size, weight)
    if key not in _cache:
        if len(_cache) > 1500: _cache.clear()
        font = ImageFont.truetype(str(path), size, layout_engine=ImageFont.Layout.BASIC)
        if var:
            vals = []
            for ax in font.get_variation_axes():
                nm = ax["name"].decode() if isinstance(ax["name"], bytes) else str(ax["name"])
                v = weight if "eight" in nm else size if "ptical" in nm else ax["default"]
                vals.append(min(max(v, ax["minimum"]), ax["maximum"]))
            font.set_variation_by_axes(vals)
        _cache[key] = font
    return _cache[key]

def draw_text(text, font, size, fx, fy, left, right, tracking=0.0):
    """Coverage 0..1 of dark text, in a strip 1.5 font sizes tall. Digits sit near the middle."""
    w = font.getlength(text) + tracking * len(text)
    W = int(np.ceil(w + (left + right) * size)); Ht = int(np.ceil(1.5 * size))
    im = Image.new("L", (max(W, 8), Ht), 0); d = ImageDraw.Draw(im)
    x, y = left * size + fx, 1.10 * size + fy   # baseline
    if tracking:
        for i, c in enumerate(text): d.text((x + font.getlength(text[:i]) + tracking * i, y), c, fill=255, font=font, anchor="ls")
    else: d.text((x, y), text, fill=255, font=font, anchor="ls")
    return np.asarray(im, np.float32) / 255

def blocks(img, b, ox, oy, smooth=False):
    """Average colour inside b x b blocks. The grid starts at a random offset."""
    h, w = img.shape
    ex, ey = np.unique(np.clip(np.arange(-ox, w + b, b), 0, w)), np.unique(np.clip(np.arange(-oy, h + b, b), 0, h))
    s = np.add.reduceat(np.add.reduceat(img, ey[:-1], 0), ex[:-1], 1)
    hh, ww = np.diff(ey), np.diff(ex)
    m = np.round(s / np.outer(hh, ww)).astype(np.float32)
    if smooth: return cv2.resize(m, (w, h), interpolation=cv2.INTER_LINEAR)
    return np.repeat(np.repeat(m, hh, 0), ww, 1)

def ramps(px, passes):
    """The filter swappy really uses (render.c and algebra.c at bfba999): a 4 x 4 bell read out as one row of 16,
    so four ramps side by side and not a smooth curve. At its own size it is 17 px wide. Here it is stretched to spread px."""
    k = np.array([np.exp(-((x - 4) ** 2 + (y - 4) ** 2) / 19.22) for y in range(4) for x in range(4)] + [0.0]); f = px / (4.397 * np.sqrt(passes)); r = int(np.ceil(8 * f))
    k = np.interp(np.arange(-r, r + 1) / f, np.arange(-8, 9), k, left=0, right=0) if abs(f - 1) > .01 else k; return (k / k.sum()).astype(np.float32)

def hide(img, kind, px, rng):
    """img is float 0..255. px is sigma for blurs and block width for blocks."""
    if kind == "none" or px < 0.05: return img
    if kind == "gauss": return cv2.GaussianBlur(img, (0, 0), px, borderType=cv2.BORDER_REPLICATE)
    if kind == "box3":   # how CSS filter: blur() and stack blurs are usually built
        d = max(1, int(px * 3 * np.sqrt(2 * np.pi) / 4 + 0.5))
        for _ in range(3): img = cv2.blur(img, (d, d), borderType=cv2.BORDER_REPLICATE)
        return img
    if kind == "decay":  # exponential fall-off (ksnip); same spread as a Gaussian of this sigma
        r = int(np.ceil(px * 5)); k = np.exp(-np.abs(np.arange(-r, r + 1)) * np.sqrt(2) / px).astype(np.float32); k /= k.sum()
        return cv2.sepFilter2D(img, -1, k, k, borderType=cv2.BORDER_REPLICATE)
    if kind in ("ramps2", "ramps3"):   # swappy: three rounds on a sharp screen, two on a normal one
        n = int(kind[-1]); k = ramps(px, n)
        for i in range(2 * n): img = np.floor(cv2.filter2D(img.astype(np.float32), -1, k[None] if i % 2 == 0 else k[:, None], borderType=cv2.BORDER_REPLICATE) + .01)
        return img
    b = max(1, int(round(px)))
    if kind == "box1":
        d = max(1, int(round(px * np.sqrt(12)))); return cv2.blur(img, (d, d), borderType=cv2.BORDER_REPLICATE)
    if b < 2: return img
    if kind == "blocks_sampled":   # shrink by plain sampling, enlarge without smoothing (ShareX 22)
        h, w = img.shape; s = cv2.resize(img, (max(1, w // b), max(1, h // b)), interpolation=cv2.INTER_LINEAR); return cv2.resize(np.round(s), (w, h), interpolation=cv2.INTER_NEAREST)
    return blocks(img, b, int(rng.integers(b)), int(rng.integers(b)), smooth=kind == "blocks_smooth")

def prepare(img, size, zoom=1.0, dy=0.0):
    """Any grey strip -> 24-px-high float strip with background 0 and ink up to 1."""
    f = EM * zoom / size; w = max(8, int(round(img.shape[1] * f)))
    out = cv2.resize(img.astype(np.float32), (w, max(1, int(round(img.shape[0] * f)))), interpolation=cv2.INTER_AREA if f < 1 else cv2.INTER_LINEAR)
    border = np.concatenate([out[0], out[-1], out[:, 0], out[:, -1]]); bg = float(np.median(border))
    out = out - bg
    if -out.min() > out.max(): out = -out
    out = out / max(float(out.max()), 1.0)
    h = out.shape[0]; top = int(round((H - h) / 2 + dy)); res = np.zeros((H, w), np.float32)
    a, b = max(0, top), min(H, top + h); res[a:b] = out[a - top:b - top]
    return res

def sample(text, fam, rng, hide_kind, strength, size=None, weight=None, hard=True, jpeg=None, rescale=None, vary=False):
    """One training or test picture. hard=True adds random colours, tracking and margins.
    vary=True also stretches, slants and thickens the letters, so no two pictures share quite the same font."""
    size = size or float(np.exp(rng.uniform(np.log(12), np.log(56))))
    size = round(size * 2) / 2
    if hide_kind == "cover": img = cover(size); return prepare(img, size), img
    if hide_kind == "shape":   # something with no text in it: the right answer is "could be anything"
        w = int(size * rng.uniform(3, 20)); img = cv2.GaussianBlur(rng.uniform(0, 255, (6, 24)).astype(np.float32) if rng.random() < .5 else cv2.rectangle(np.full((12, 48), 255, np.float32), (4, 2), (43, 9), 60, -1), (0, 0), float(rng.uniform(.3, 2)))
        img = np.clip(np.round(cv2.resize(img, (w, int(1.5 * size)), interpolation=cv2.INTER_LINEAR)), 0, 255); return prepare(img, size), img
    weight = weight or int(rng.choice([400, 400, 400, 500, 600, 700]))
    if vary and "[" in fam["files"][0] + fam["files"][-1]: weight = int(rng.integers(6, 17)) * 50   # any weight a variable font offers
    font = load_font(fam, size, weight)
    track = float(rng.uniform(-.02, .05)) * size if hard and rng.random() < .25 else 0.0
    left, right = rng.uniform(.3, 1.2, 2) if hard else (MARGIN, MARGIN)
    fy = float(rng.uniform(-.15, .15)) * size if hard else float(rng.uniform(-.5, .5))
    cov = draw_text(text, font, size, float(rng.uniform(0, 1)), fy, left, right, track)
    if vary and rng.random() < .5:
        h, w = cov.shape; sx, sl = float(rng.uniform(.86, 1.16)), float(rng.uniform(-.12, .16)) if rng.random() < .4 else 0.0
        if rng.random() < .3 and size > 20:
            m = float(rng.uniform(.2, .8)); cov = (1 - m) * cov + m * (cv2.dilate if rng.random() < .6 else cv2.erode)(cov, np.ones((2, 2), np.float32))
        cov = cv2.warpAffine(cov, np.float32([[sx, -sl, sl * 1.1 * size + max(0, -sl) * .4 * size], [0, 1, 0]]), (int(np.ceil(w * sx + abs(sl) * size)), h), flags=cv2.INTER_LINEAR)
    if hard:
        bg = float(rng.choice([255, 255, 255, 245, 0, 18, 30, rng.uniform(0, 255)])); fg = float(rng.uniform(0, 255))
        if abs(fg - bg) < 90: fg = 0.0 if bg > 127 else 255.0
    else: bg, fg = 255.0, 0.0
    img = np.round(bg + (fg - bg) * cov)
    if vary and rng.random() < .12:   # some tools average in linear light
        lin = (img / 255) ** 2.2 * 255; img = 255 * (np.clip(hide(lin, hide_kind, strength * size, rng), 0, 255) / 255) ** (1 / 2.2)
    else: img = hide(img, hide_kind, strength * size, rng)
    img = np.clip(np.round(img), 0, 255)
    if rescale is None and hard and rng.random() < .2: rescale = float(rng.uniform(.6, 1.4))
    if rescale and rescale != 1:
        img = np.clip(np.round(cv2.resize(img.astype(np.float32), None, fx=rescale, fy=rescale, interpolation=cv2.INTER_AREA if rescale < 1 else cv2.INTER_LINEAR)), 0, 255); size = size * rescale
    if jpeg is None and hard and rng.random() < .2: jpeg = int(rng.integers(60, 98))
    if jpeg:
        ok, buf = cv2.imencode(".jpg", img.astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, jpeg]); img = cv2.imdecode(buf, 0).astype(np.float32)
    return prepare(img, size, float(rng.uniform(.9, 1.1)) if hard else 1.0, float(rng.uniform(-1, 1)) if hard else 0.0), img

HIDE_KINDS = ["gauss", "box3", "box1", "blocks", "blocks_smooth", "none"]
def random_hide(rng, top=1.0, vary=False, ramps=0.0):
    if rng.random() < ramps: return str(rng.choice(["ramps2", "ramps3"])), float(rng.uniform(.12, .42) if rng.random() < .85 else rng.uniform(.42, 1.0))
    if vary:   # version 2: more tools, and most of the effort where reading is hard but possible
        kind = str(rng.choice(["gauss", "box3", "box1", "decay", "blocks", "blocks_smooth", "blocks_sampled", "none", "cover", "shape"], p=[.27, .12, .03, .03, .41, .05, .05, .02, .005, .015])); u = rng.random()
        if "blocks" in kind: return kind, float(rng.uniform(.16, .42) if u < .6 else rng.uniform(.08, .62) if u < .88 else rng.uniform(0, .1) if u < .91 else rng.uniform(.62, 1.6))
        return kind, float(rng.uniform(.15, .33) if u < .62 else rng.uniform(.05, .4) if u < .84 else rng.uniform(0, .06) if u < .87 else rng.uniform(.4, 1.5) if u < .94 else rng.uniform(.4, .6))
    kind = str(rng.choice(HIDE_KINDS, p=[.3, .15, .05, .4, .07, .03]))
    lim = .75 if "blocks" in kind else .36
    return kind, float(rng.uniform(0, lim * top))
