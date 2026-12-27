"""Download the open-license fonts used here from the google/fonts repository.

Every family sits in exactly one split. Look-alikes of the dev and test fonts
(Noto Sans/Droid for Open Sans, Heebo/Roboto Flex/Roboto Slab for Roboto, Liberation for Arimo,
Inter Tight for Inter) are left out of training on purpose.
"""
import concurrent.futures as cf, json, pathlib, re, urllib.parse, urllib.request
ROOT = pathlib.Path(__file__).resolve().parent.parent / "fonts"
BASE = "https://raw.githubusercontent.com/google/fonts/main/"
SPLITS = {
  # version 1 trains on these 15
  "train15": "lato montserrat poppins ibmplexsans sourcesans3 dmsans ptsans firasans karla rubik barlow merriweather lora jetbrainsmono courierprime".split(),
  # version 2 adds these
  "trainmore": "mulish cabin publicsans librefranklin manrope outfit urbanist plusjakartasans lexend titilliumweb archivo overpass exo2 signika oxygen quicksand nunito raleway sora spacegrotesk notoserif ebgaramond crimsonpro playfairdisplay librebaskerville zillaslab ibmplexmono sourcecodepro spacemono inconsolata comicneue atkinsonhyperlegible assistant varelaround carlito tinos gelasio redhatdisplay redhattext bevietnampro epilogue onest instrumentsans schibstedgrotesk hankengrotesk".split(),
  "dev": "opensans worksans albertsans ptserif".split(),
  "test": "arimo inter roboto sourceserif4".split(),        # never trained on; an early version of the site showed them
  "sealed": "figtree asap bitter hind".split(),              # never trained on and never shown anywhere before the final test
}
def get(url):
    for i in range(3):
        try: return urllib.request.urlopen(url, timeout=60).read()
        except Exception as e: err = e
    raise err
def family(split, fam):
    for lic in ("ofl", "apache", "ufl"):
        try: meta = get(f"{BASE}{lic}/{fam}/METADATA.pb").decode(); break
        except Exception: meta = None
    if meta is None: return {"family": fam, "split": split, "error": "not found"}
    files = []
    for block in re.findall(r"fonts \{(.*?)\n\}", meta, re.S):
        f = re.search(r'filename: "(.*?)"', block)[1]; w = int(re.search(r"weight: (\d+)", block)[1])
        if 'style: "normal"' in block and ("[" in f or w in (400, 500, 600, 700)): files.append(f)
    files = sorted(set(files)); d = ROOT / fam; d.mkdir(parents=True, exist_ok=True)
    for f in files:
        if not (d / f).exists(): (d / f).write_bytes(get(f"{BASE}{lic}/{fam}/{urllib.parse.quote(f)}"))
    for t in ("OFL.txt", "LICENSE.txt", "UFL.txt"):
        try: (d / t).write_bytes(get(f"{BASE}{lic}/{fam}/{t}")); break
        except Exception: pass
    return {"family": re.search(r'name: "(.*?)"', meta)[1], "dir": fam, "split": split, "files": files,
            "license": re.search(r'license: "(.*?)"', meta)[1], "source": f"https://github.com/google/fonts/tree/main/{lic}/{fam}"}
if __name__ == "__main__":
    with cf.ThreadPoolExecutor(16) as ex:
        out = list(ex.map(lambda a: family(*a), [(s, f) for s, fs in SPLITS.items() for f in fs]))
    bad = [o for o in out if "error" in o or not o["files"]]
    (ROOT / "fonts.json").write_text(json.dumps([o for o in out if o not in bad], indent=1))
    rows = ["# Fonts and licenses", "", "| Font | Split | License | Source |", "|---|---|---|---|"]
    rows += [f"| {o['family']} | {o['split']} | {o['license']} | {o['source']} |" for o in out if o not in bad]
    (ROOT / "FONTS.md").write_text("\n".join(rows) + "\n")
    print(len(out) - len(bad), "families; missing:", bad)
