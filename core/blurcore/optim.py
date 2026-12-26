"""Muon (Jordan et al. 2024) for weight matrices and convolutions, AdamW for the rest."""
import torch
class Muon(torch.optim.Optimizer):
    def __init__(self, params, lr, wd=.01, mom=.95): super().__init__(params, dict(lr=lr, wd=wd, mom=mom))
    @torch.no_grad()
    def step(self):
        for g in self.param_groups:
            for p in g["params"]:
                if p.grad is None: continue
                s = self.state[p]; m = s.setdefault("m", torch.zeros_like(p)); m.mul_(g["mom"]).add_(p.grad); u = p.grad + g["mom"] * m
                X = u.reshape(len(u), -1).float(); t = X.shape[0] > X.shape[1]
                if t: X = X.T
                X = X / (X.norm() + 1e-7)
                X = X.bfloat16()                 # fast on this CPU, and accurate enough here
                for _ in range(5): A = X @ X.T; X = 3.4445 * X - 4.7750 * (A @ X) + 2.0315 * (A @ (A @ X))
                if t: X = X.T
                p.mul_(1 - g["lr"] * g["wd"]).add_(X.reshape(p.shape).to(p.dtype), alpha=-g["lr"] * max(1, X.shape[0] / X.shape[1]) ** .5)
