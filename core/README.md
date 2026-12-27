# Core: the reader, the leak meter and the cover

A small network, trained from scratch, that reads blurred and pixelated text it drew itself, in typefaces it was never trained on. It exists so people can see their own blur fail and then cover the text properly.

## Why there is no unblur tool here

Reading hidden text is useful to anyone who finds a badly blurred screenshot, so this code never offers it.

- Every script draws its own made-up secrets. None of them opens a picture file.
- In the browser, `attackTyped` takes a string the visitor typed, never a picture. `riskOnly` takes a picture and returns numbers, never text. The decoder is private to that file.
- A determined person could still build an attack from the network and this code, or from papers published since 2016. That is the point: blur was never safe.

## Layout

| Path | What it does |
|---|---|
| `blurcore/made_up.py` | Makes phone numbers, cards, names, emails, addresses and codes. Card numbers always fail the Luhn check |
| `blurcore/picture.py` | Draws the text, hides it with blur or blocks, prepares the strip for the network, and makes the cover |
| `blurcore/model.py` | The network: convolutions and a CTC output. Version 1 is convolutions only. Version 2 adds four attention layers, so a clear 7 helps read a faint 7. Versions 3 and 4 are the same network, trained for longer. Version 4 also practiced on the filter the swappy screenshot tool uses, and version 5, the one on the site, is the average of 3 and 4 |
| `blurcore/train.py`, `optim.py` | Training, on pictures drawn as it goes |
| `blurcore/formats.py`, `decode.py` | Format rules, exact decoding and the leak meter |
| `blurcore/evaluate.py` | Accuracy on typefaces and names never used in training |
| `blurcore/rivals.py`, `ceiling.py`, `meter_test.py`, `meter_edge.py`, `fix_test.py` | Tesseract on the same pictures; how readable each strength is at best; whether the meter is honest, and where it bends; whether the cover holds |
| `blurcore/final_test.py` | The one-time final test. Its rules were written down before the typefaces were opened |
| `web/reader.js` | The browser version, checked against Python by `tests/test_parity.py` |
| `fonts/FONTS.md` | Every typeface, its license and its split |

## Run it

```sh
pip install -r requirements.txt
python tools/fetch_fonts.py          # downloads the open-license typefaces
python -m blurcore.train --name v1 --fonts train15 --minutes 45
python -m blurcore.train --name v2 --fonts train15,trainmore --vary --muon --lr 1.2e-2 --bs 192 --minutes 404 \
    --init runs/v1/last.pt --cfg '{"na":4,"undo":[2,3,4,5]}'
python -m blurcore.train --name v3 --fonts train15,trainmore --vary --muon --lr 8e-3 --bs 192 --minutes 478 \
    --init runs/v2/last.pt --cfg '{"na":4,"undo":[2,3,4,5]}'
python -m blurcore.train --name v4 --fonts train15,trainmore --vary --ramps .12 --muon --lr 3e-3 --bs 192 --minutes 100 \
    --init runs/v3/last.pt --cfg '{"na":4,"undo":[2,3,4,5]}'
python tools/blend.py --a v3 --b v4 --out v5
python -m blurcore.evaluate --run v5
python -m blurcore.meter_test --run v5
python tools/export_web.py --run v5
python -m pytest tests
```

`web/version.json` says which version the shipped network is. The numbers and their raw test outputs are in [`results/`](results/README.md). Training ran on a 4-core CPU, no graphics card. The version 2 run was stopped in its first minutes and continued with `--resume`. Version 3 was stopped after 438 of its 478 minutes because it had levelled off. Dev names, dev typefaces and the final test typefaces never appear in training.
