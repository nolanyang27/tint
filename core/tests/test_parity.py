"""The browser code must give the same answers as the Python code."""
import json, pathlib, shutil, subprocess, pytest
ROOT = pathlib.Path(__file__).resolve().parent.parent

@pytest.mark.skipif(not (ROOT / "web/sample.json").exists() or not shutil.which("node"), reason="run tools/export_web.py first")
def test_browser_matches_python():
    rows = json.loads(subprocess.run(["node", ROOT / "tests/parity.mjs"], capture_output=True, text=True, check=True).stdout)
    for r in rows:
        assert r["hide"] <= 1, r          # at most one grey level, from rounding
        assert r["strip"] < 2e-3, r
        assert r["best"], r
        assert abs(r["left"] - r["wantLeft"]) <= .02 * r["wantLeft"] + .02, r

def test_shipped_file_keeps_the_decoder_private():
    src = (ROOT / "web/reader.js").read_text(); names = [n.strip() for line in src.splitlines() if line.startswith("export {") for n in line[8:line.index("}")].split(",")]
    assert sorted(names) == sorted(["CHARSET", "COVER", "cover", "gaussianBlur", "pixelate"])
    assert "console." not in src
    risk = src[src.index("async riskOnly"):]; risk = risk[:risk.index("\n    },")]
    assert "toText" not in risk and "best" not in risk and "letters" not in risk
