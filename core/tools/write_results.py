"""Collect the test outputs in runs/ into results/: the raw JSON, one table and two charts.

    python tools/write_results.py --runs v1 v2
"""
import argparse, json, pathlib, shutil
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / "results"
INK, SOFT, GRID, PAPER, BLUE, ORANGE = "#191919", "#666666", "#e4e4e4", "#ffffff", "#257de0", "#f47230"
NAME = {"gauss": "Blur", "blocks": "Blocks"}
a = argparse.ArgumentParser(); a.add_argument("--runs", nargs="+", default=["v1", "v2"]); a = a.parse_args(); OUT.mkdir(exist_ok=True)
R = {}
for r in a.runs:
    for f in sorted(q for q in (ROOT / "runs" / r).iterdir() if q.suffix == ".json" or q.name == "browser-speed.txt"): shutil.copy(f, OUT / f"{r}-{f.name}")
    R[r] = json.loads((ROOT / "runs" / r / "eval-dev.json").read_text())
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 10, "text.color": INK, "axes.edgecolor": GRID, "axes.labelcolor": SOFT, "xtick.color": SOFT, "ytick.color": SOFT, "figure.facecolor": PAPER, "axes.facecolor": PAPER, "svg.fonttype": "none"})
def frame(ax):
    for s in ("top", "right", "left"): ax.spines[s].set_visible(False)
    ax.grid(axis="y", color=GRID, lw=.8); ax.set_axisbelow(True); ax.tick_params(length=0)
last = a.runs[-1]
fig, axes = plt.subplots(1, 2, figsize=(9, 3.9), sharey=True)
for ax, h in zip(axes, NAME):
    frame(ax)
    for r, c in zip(a.runs, (ORANGE, BLUE)):
        p = sorted((x["strength"], x["exact"], x["lo"], x["hi"]) for x in R[r] if x["hide"] == h); X = [q[0] for q in p]
        ax.fill_between(X, [100 * q[2] for q in p], [100 * q[3] for q in p], color=c, alpha=.12, lw=0); ax.plot(X, [100 * q[1] for q in p], color=c, lw=2, marker="o", ms=6, mec=PAPER, mew=1.5, label=f"Version {r[1]}")
    ax.set_title(NAME[h], loc="left", fontsize=11, fontweight="bold"); ax.set_xlabel("Strength, as a share of the font size"); ax.set_ylim(-2, 102); ax.yaxis.set_major_formatter(lambda v, _: f"{v:.0f}%")
    for x in ((.29, .54) if h == "gauss" else (.39, .57)): ax.axvline(x, color=SOFT, lw=.8, ls=(0, (2, 3)))
axes[1].legend(frameon=False, loc="upper right", bbox_to_anchor=(.99, 1.13), ncol=2); axes[0].annotate("dotted: typical real tools", (.30, 96), color=SOFT, fontsize=8.5)
fig.suptitle("Whole secrets read exactly right, in typefaces the network never saw", x=.02, ha="left", fontsize=12); fig.tight_layout(); fig.savefig(OUT / "accuracy.png", dpi=200); fig.savefig(OUT / "accuracy.svg"); plt.close(fig)
m = json.loads((ROOT / "runs" / last / "k3.json").read_text())
fig, ax = plt.subplots(figsize=(4.8, 4.6)); frame(ax); ax.grid(axis="x", color=GRID, lw=.8); ax.plot([50, 100], [50, 100], color=SOFT, lw=1, ls=(0, (4, 3))); ax.plot([100 * v for v in m["claimed"]], [100 * v for v in m["actual"]], color=BLUE, lw=2, marker="o", ms=7, mec=PAPER, mew=1.5)
ax.plot([90], [100 * m["inside"]], color=ORANGE, marker="o", ms=9, mec=PAPER, mew=1.5); ax.annotate("as shipped", (90, 100 * m["inside"]), xytext=(-8, 6), textcoords="offset points", ha="right", color=INK, fontsize=9)
ax.annotate("perfectly honest", (60, 56.5), rotation=42, color=SOFT, fontsize=9); ax.set_xlabel("What the meter claims, before correction"); ax.set_ylabel("How often the secret was in the group"); [q.set_major_formatter(lambda v, _: f"{v:.0f}%") for q in (ax.xaxis, ax.yaxis)]
ax.set_title(f"Is the leak meter honest? ({m['n']:,} pictures)", loc="left", fontsize=11); fig.tight_layout(); fig.savefig(OUT / "meter.png", dpi=200); fig.savefig(OUT / "meter.svg")
F = []
ft = OUT / "final-test.json"
if ft.exists():
    d = json.loads(ft.read_text()); g = {x["name"]: x for x in d["rows"] + d["meter"]}; q = lambda n: f"{g[n]['share']:.1%} [{g[n]['lo']:.0%}-{g[n]['hi']:.0%}]"
    F = ["# Results", "", "## The final test", "", "Run once, Saturday at 7:00 pm Pacific, after everything was frozen, on the exact file the website uses. Eight typefaces nobody trained or tuned on: Arimo, Inter, Roboto and Source Serif 4, which an early version of the site showed, and Figtree, Asap, Hind and Bitter, which were never used anywhere before. The rules were committed that morning in `blurcore/final_test.py`. 1,400 pictures per row, whole secret exactly right, and names never used in training or tuning.", "",
         "| Hiding | Final version | Version 1 | Sans-serif only | Serif only | Phones only |", "|---|---|---|---|---|---|"]
    F += [f"| {n[0].upper() + n[1:]}{'*' if n in ('blur 0.29', 'blur 0.54', 'blocks 0.39', 'blocks 0.57') else ''} | **{q(n)}** | {q(n + ', version 1')} | {q(n + ', sans')} | {q(n + ', serif')} | {q(n + ', phones')} |" for n in ("blur 0.15", "blur 0.2", "blur 0.29", "blur 0.54", "blocks 0.15", "blocks 0.2", "blocks 0.39", "blocks 0.57")]
    F += ["", "A star marks the median default of real tools.", "", "- **Our goal was 70% at blur 0.29, and we just missed it.** The narrower claim we wrote down in advance, sans-serif typefaces, passes.", "- **At the other three typical strengths the network fails.** That does not make them safe: a search that is told the typeface still reads 84% or more of phone numbers there.",
          f"- By typeface at blur 0.29: " + ", ".join(f"{f} {g['blur 0.29, ' + f]['share']:.0%}" for f in sorted(d["typefaces"], key=lambda f: -g["blur 0.29, " + f]["share"])) + f". The four never shown anywhere: {q('blur 0.29, sealed set')}.",
          f"- The leak meter claims 90%. The secret was in its group {q('meter holds the secret')} of the time, over {g['meter holds the secret']['n']:,} pictures at these eight settings.", "- Earlier contact with the four the site once showed is listed at the top of `blurcore/final_test.py`. No weights or calibration came from it.", "", "Everything below was measured on the tuning typefaces, before the final test."]
T = F + (["", "## Tuning typefaces"] if F else ["# Results"]) + ["", "Typefaces never used in training (Open Sans, Work Sans, Albert Sans, PT Serif) and names never used in training. A result counts only if the whole secret is exactly right. Phones, cards, codes, names, emails, addresses and random strings in equal parts. Brackets are 95% ranges. Capitals, spaces and punctuation count. Strength is a share of the font size. A star marks the median default of real tools: 28 px text for blur 0.29 and blocks 0.39 (sharp screens), 14 px for blur 0.54 and blocks 0.57 (normal screens). Every other row uses random sizes from 12 to 56 px.", "",
     "| Hiding | Strength | " + " | ".join(f"Version {r[1]}" for r in a.runs) + f" | Pictures each | Phones only, version {last[1]} |", "|" + "---|" * (4 + len(a.runs))]
for x in R[last]:
    row = [next(y for y in R[r] if (y["hide"], y["strength"]) == (x["hide"], x["strength"])) for r in a.runs]
    T.append(f"| {NAME[x['hide']]} | {x['strength']}{'*' if x['size'] else ''} | " + " | ".join(f"{y['exact']:.0%} [{y['lo']:.0%}-{y['hi']:.0%}]" for y in row) + f" | {'/'.join(dict.fromkeys(str(y['n']) for y in row))} | {x['kind']['phone']:.0%} |")
T += ["", "![Accuracy by strength](accuracy.png)", "", "## Leak meter", "", f"When the meter names a group, the true secret was in it **{m['inside']:.1%}** of the time [{m['lo']:.1%}-{m['hi']:.1%}], against the 90% it claims ({m['n']:,} pictures, corrected on two typefaces and checked on two others, both ways). To get there, the shipped meter keeps enough candidates for 90% of the network's own certainty when the count is up to 1,000, 93.5% up to 100 million, and 97.5% above that (`web/calibration.json`).", "", "| Count shown | Secret in the group | Pictures |", "|---|---|---|"]
T += [f"| {'Exactly 1' if b['hi'] == 1.5 else format(max(2, b['lo']), ',.0f') + ' to ' + ('the total' if b['hi'] == float('inf') else format(b['hi'], ',.0f'))} | {b['inside']:.1%} | {b['n']} |" for b in m["by_left"]]
T += ["", "This holds up to a strength of about 0.6. Past that the claim breaks: in a separate check of version 2 inside the app, the secret was in the group only 86% of the time at blur 1.5, 63% at blur 2.14 and 58% at blocks 2.14. The site shows no count there.", "", "Weak spots, all below the 90% it claims:", "", "- swappy's filter on a sharp screen: 85% to 87%, also when the count is 1,000 or less (`meter-edge.json`).", "- Codes: 88%.", "- Secrets that are nearly all 1s confuse the network even at light blur or none. 4111 1111 1111 1111 was read right in 7 of 16 pictures at blur 0.10, and the count was usually in the millions or higher. (111) 111-1111 was right in 11 of 16. One other digit near the end mostly fixes it: 4000 1111 1111 1115 was right in 16 of 16. A high count there is wrong, and the blur is not safe.", "- Opened pictures at blur 0.35 to 0.40, where the site has to work out the text size itself: when the count was 1,000 or less, the secret was in the group in only 27 of 38 pictures. With the size known it was 91% and 94% at 0.35, and 91% and 89% at 0.40.",
      "", "![Claimed against actual](meter.png)"]
k2 = ROOT / "runs" / last / "k2.json"
if k2.exists():
    T += ["", "## Against Tesseract, on the same pictures", "", f"| Hiding | Strength | Version {last[1]} | Tesseract, best of 4 tries | Pictures |", "|---|---|---|---|---|"] + [f"| {NAME.get(x['hide'], 'None')} | {x['strength']} | {x['ours']:.0%} | {x['tesseract']:.0%} | {x['n']} |" for x in json.loads(k2.read_text())]
jp = ROOT / "runs" / last / "eval-dev-jpeg90.json"
if jp.exists():
    T += ["", "## After saving as JPEG, quality 90", "", "| Hiding | Strength | Exactly right | Pictures |", "|---|---|---|---|"] + [f"| {NAME[x['hide']]} | {x['strength']}{'*' if x['size'] else ''} | {x['exact']:.0%} [{x['lo']:.0%}-{x['hi']:.0%}] | {x['n']} |" for x in json.loads(jp.read_text())]
sw = [ROOT / "runs" / r / "eval-dev-swappy.json" for r in ("v2", "v3", "v4", last)]
if all(f.exists() for f in sw):
    v = dict(zip(("v2", "v3", "v4", last), (json.loads(f.read_text())[0] for f in sw)))
    T += ["", "## swappy's own filter", "", "The swappy screenshot tool doesn't blur with a smooth curve. Its filter is four ramps side by side, so networks trained on smooth blurs read it badly. This is our copy of the filter at its fixed size, on 28 px text (sharp screen). Version 4 practiced on it but lost about a point on most smooth blurs, so the site uses version 5, the average of versions 3 and 4.", "", "| Version | Exactly right | Pictures |", "|---|---|---|"] + [f"| {r[1]} | {x['exact']:.0%} [{x['lo']:.0%}-{x['hi']:.0%}] | {x['n']} |" for r, x in v.items()]
T += ["", "## By eye, on 24 pictures", "", "One person and the network read the same 24 pictures. This test ignores capitals, spaces and punctuation, so it is more forgiving than the main table. One person is not a study.", "", "Scores by strength: `by-eye.json`.",
      "", "## The cover", "", f"The cover takes no text as input, so its picture can't depend on the secret. `{last}-k5.json` checks the code does that (2,100 secrets, 1 picture). Its 1.2% for guessing a surname is arithmetic: equal boxes leave only a blind guess. The 82% for a tight box is a real measurement of text widths.",
      "", "## Other files", "", f"- `{last}-browser-speed.txt`: time per reading in Chromium, one thread, on the server CPU used for training. No laptop was measured here.", "- `known-font-search.txt`: how many phone numbers a search gets right when it is told the exact typeface, size and position. It shows the information is still there at every starred strength, so a picture the network can't read is not safe.",
      f"- `{last}-garske-noack-remake.txt`: our remake of the test in Garske and Noack 2022 (22 px text, block averages, short random strings). Their tests use Arial, and they don't say whether the test words were new. Here the typefaces and the words were never seen. It is a remake, not their pictures.", f"- `{last}-fine-steps.txt`: finer steps at 32 px, 400 secrets each."]
(OUT / "README.md").write_text("\n".join(T) + "\n"); print("\n".join(T))
