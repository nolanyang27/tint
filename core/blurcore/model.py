"""The network: a small convolutional reader with a CTC sequence output.

Input  (N, 1, 24, W)  grey strip from picture.prepare: background 0, ink up to 1.
Output (N, 2*ceil(W/4), 1 + len(CHARSET))  raw scores; index 0 is the CTC blank.
"""
import torch, torch.nn as nn, torch.nn.functional as F
from .made_up import CHARSET
N_OUT = 1 + len(CHARSET)

def gauss(s, r=8):
    x = torch.arange(-r, r + 1.0); k = torch.exp(-x * x / (2 * s * s)); return k / k.sum()

class Bands(nn.Module):
    """Split the strip into fine-to-coarse detail layers and bring each to the same loudness.
    Blur leaves fine detail in the picture, only very faint. This turns it back up."""
    sig = (0.7, 1.2, 2.0, 3.2)
    def __init__(self):
        super().__init__()
        for i, s in enumerate(self.sig): self.register_buffer(f"k{i}", gauss(s), persistent=True)
    def forward(self, x):
        with torch.autocast("cpu", enabled=False): return self.split(x.float())   # 16-bit maths would round the faint detail away
    def split(self, x):
        out, prev = [x], x
        e = x.abs().sum((2, 3), keepdim=True) + 1e-3
        for i in range(len(self.sig)):
            k = getattr(self, f"k{i}")
            y = F.conv2d(F.conv2d(x, k.view(1, 1, -1, 1), padding=(8, 0)), k.view(1, 1, 1, -1), padding=(0, 8))
            b = prev - y; prev = y
            out.append(b / (torch.sqrt((b * b).sum((2, 3), keepdim=True) / e) * 2 + 2e-3))
        return torch.cat(out, 1)

def cb(i, o, k, s=1, g=1): return nn.Sequential(nn.Conv2d(i, o, k, s, k // 2 if isinstance(k, int) else tuple(q // 2 for q in k), groups=g, bias=False), nn.BatchNorm2d(o))

class Res(nn.Module):
    def __init__(self, c):
        super().__init__(); self.a, self.b = cb(c, c, 3), cb(c, c, 3)
    def forward(self, x): return F.relu(x + self.b(F.relu(self.a(x))))

class Line(nn.Module):
    """Looks left and right along the line."""
    def __init__(self, c, k, e=2):
        super().__init__(); self.d, self.u, self.p = cb(c, c, (1, k), g=c), cb(c, c * e, 1), cb(c * e, c, 1)
    def forward(self, x): return x + self.p(F.relu(self.u(self.d(x))))

class Compare(nn.Module):
    """Lets every place on the line look at every other place, so a clear 7 helps read a faint 7
    in the same unknown font."""
    def __init__(self, c, heads=4):
        super().__init__(); self.h = heads; self.n = nn.LayerNorm(c); self.q = nn.Linear(c, 3 * c); self.o = nn.Linear(c, c)
    def forward(self, x, mask=None):
        n, c, _, t = x.shape; z = self.q(self.n(x.squeeze(2).transpose(1, 2))).reshape(n, t, 3, self.h, c // self.h).permute(2, 0, 3, 1, 4)
        a = z[0] @ z[1].transpose(-1, -2) * (c // self.h) ** -0.5
        if mask is not None: a = a.masked_fill(~mask[:, None, None, :], -1e4)
        y = (a.float().softmax(-1).to(z.dtype) @ z[2]).transpose(1, 2).reshape(n, t, c)
        return x + self.o(y).transpose(1, 2).unsqueeze(2)

class Reader(nn.Module):
    def __init__(self, c1=32, c2=64, c3=96, d=256, n2=2, n3=2, nl=8, k=11, na=0):
        super().__init__()
        self.cfg = dict(c1=c1, c2=c2, c3=c3, d=d, n2=n2, n3=n3, nl=nl, k=k, na=na)
        self.bands = Bands()
        self.stem = nn.Sequential(cb(5, c1, 5), nn.ReLU(), cb(c1, c2, 3, (2, 2)), nn.ReLU())        # 12 x W/2
        self.s2 = nn.Sequential(*[Res(c2) for _ in range(n2)], cb(c2, c3, 3, (2, 1)), nn.ReLU())     # 6 x W/2
        self.s3 = nn.Sequential(*[Res(c3) for _ in range(n3)])
        self.flat = nn.Sequential(nn.Conv2d(c3, d, (6, 3), (1, 2), (0, 1), bias=False), nn.BatchNorm2d(d), nn.ReLU())  # 1 x W/4
        self.line = nn.Sequential(*[Line(d, k) for _ in range(nl)])
        self.head = nn.Conv2d(d, 2 * N_OUT, 1)
        self.look = nn.ModuleList([Compare(d) for _ in range(na)])      # spread evenly between the line layers
        if na: self.mid = nn.Conv2d(d, 2 * N_OUT, 1)                    # training aid only: an early guess halfway up
    def forward(self, x, width=None, early=False):
        x = self.flat(self.s3(self.s2(self.stem(self.bands(x))))); na, nl = len(self.look), len(self.line); mask = None
        if width is not None: mask = torch.arange(x.shape[3])[None] < (((width + 1) // 2 + 1) // 2)[:, None]
        for i, layer in enumerate(self.line):
            x = layer(x)
            if na and (i + 1) % (nl // na) == 0: x = self.look[(i + 1) // (nl // na) - 1](x, mask)
            if early and i == nl // 2 - 1: e = self.shape(self.mid(x))
        return (self.shape(self.head(x)), e) if early else self.shape(self.head(x))
    def shape(self, y):
        y = y.squeeze(2)                               # N, 2*V, T
        n, v, t = y.shape
        return y.permute(0, 2, 1).reshape(n, t * 2, v // 2)
def steps(w): return 2 * ((((w + 1) // 2) + 1) // 2)
