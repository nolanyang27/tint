"""One offline page with hidden pictures, for a person to read.

    python tools/make_reading_test.py --out /path/reading-test.html
Answers sit in the page only as salted hashes, so looking at the source gives nothing away. 
    python tools/make_reading_test.py --score v2      # the network on the same 24 pictures, by the same rules
"""
import argparse, base64, hashlib, json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent; sys.path.insert(0, str(ROOT))
import cv2, numpy as np
from blurcore.made_up import MadeUp
from blurcore.picture import families, sample
CELLS = [("gauss", .1), ("gauss", .15), ("gauss", .2), ("gauss", .29), ("blocks", .15), ("blocks", .2), ("blocks", .25), ("blocks", .39)]
def build():
    rng = np.random.default_rng(77); m = MadeUp("dev", "eye"); fams = families("dev"); out = []
    for i in range(24):
        hk, st = CELLS[i % 8]; kind = ["phone", "name", "code"][i // 8]; _, s = m.draw(kind); x, img = sample(s, fams[(i + i // 8) % 4], rng, hk, st, size=32, weight=400, hard=False)
        out.append(dict(kind=kind, text=s, hide=hk, strength=st, x=x, img=img))
    return [out[i] for i in rng.permutation(24)]
PAGE = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Can you read these?</title>
<style>body{font:17px/1.5 system-ui;max-width:680px;margin:32px auto;padding:0 20px;background:#faf8f3;color:#222}figure{margin:0 0 28px;padding:16px;background:#fff;border:1px solid #ddd6c8;border-radius:8px}
img{max-width:100%;height:64px;object-fit:contain;object-position:left;image-rendering:auto;display:block;margin:8px 0}input{font:inherit;width:100%;box-sizing:border-box;padding:10px;border:1px solid #999;border-radius:6px}button{font:inherit;padding:12px 20px;border-radius:6px;border:0;background:#222;color:#fff}pre{white-space:pre-wrap;background:#fff;padding:12px;border:1px solid #ddd6c8}</style>
<h1>Can you read these?</h1><p>24 made-up phone numbers, names and codes. Zoom, squint or step back as much as you like. Type your best guess, or leave it empty. Capitals and spaces don't count. About 6 minutes.</p><div id="q"></div><button id="b">Finish</button><pre id="r" hidden></pre>
<script>const Q=__Q__;const q=document.getElementById("q");Q.forEach((x,i)=>{const f=document.createElement("figure"),l=document.createElement("label"),m=document.createElement("img"),n=document.createElement("input");l.textContent=`${i+1}. A ${x.kind}`;l.htmlFor="i"+i;m.src=x.src;m.alt="Hidden "+x.kind;n.id="i"+i;n.autocomplete="off";n.spellcheck=false;f.append(l,m,n);q.append(f)});
const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,"");async function h(s){return[...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,"0")).join("")}
document.getElementById("b").onclick=async()=>{const c={};let k=0;for(const[i,x]of Q.entries()){const ok=await h(x.salt+norm(document.getElementById("i"+i).value))===x.hash;c[x.cell]??=[0,0];c[x.cell][1]++;if(ok){c[x.cell][0]++;k++}}const r=document.getElementById("r");r.hidden=false;r.textContent=`Exactly right: ${k} of 24\\n`+Object.entries(c).sort().map(([a,b])=>`${a}: ${b[0]} of ${b[1]}`).join("\\n")+"\\n\\nCopy these scores.";r.scrollIntoView()}</script></html>"""
def score(run):
    from collections import defaultdict
    from blurcore.decode import read
    from blurcore.evaluate import load, scores
    norm = lambda t: "".join(c for c in t.lower() if c.isalnum()); it = scores(load(run), build()); C = defaultdict(list)
    for t in it: C[f"{'blur' if t['hide'] == 'gauss' else 'blocks'} {t['strength']}"].append(norm(read(t["z"], t["kind"])["texts"][0]) == norm(t["text"]))
    print(run, "exactly right:", sum(map(sum, C.values())), "of", len(it)); [print(f"  {k}: {sum(v)} of {len(v)}") for k, v in sorted(C.items())]

if __name__ == "__main__":
    a = argparse.ArgumentParser(); a.add_argument("--out"); a.add_argument("--score"); a = a.parse_args()
    if a.score: score(a.score); raise SystemExit
    Q = []; rng = np.random.default_rng()
    for t in build():
        salt = rng.bytes(8).hex(); n = "".join(c for c in t["text"].lower() if c.isalnum()); src = "data:image/png;base64," + base64.b64encode(cv2.imencode(".png", t["img"].astype(np.uint8))[1]).decode()
        Q.append(dict(kind={"code": "code (letters and digits)"}.get(t["kind"], t["kind"] + (" number" if t["kind"] == "phone" else "")), src=src, salt=salt, hash=hashlib.sha256((salt + n).encode()).hexdigest(), cell=f"{'blur' if t['hide'] == 'gauss' else 'blocks'} {t['strength']}"))
    pathlib.Path(a.out).write_text(PAGE.replace("__Q__", json.dumps(Q))); print("wrote", a.out)
