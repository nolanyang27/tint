# Tint

**Tint is for people who send customer screenshots. Its own AI tries to read your blur, shows what still leaks, then covers the text and its length.** Everything runs in your browser. Nothing is uploaded.

![A blurred phone number with the AI's exact reading underneath](docs/try-it.png)

**[Try it](https://tint-flame.vercel.app)**

## Judges, start here

1. Open [the site](https://tint-flame.vercel.app). A made-up phone number is already blurred, and the AI has already read it.
2. Drag the slider, or switch to Pixelate, and watch how many guesses our AI needs.
3. Press **Cover it properly**. There's nothing left to read, and the cover is the same size whatever you typed.

To check our main result, look at [`core/blurcore/evaluate.py`](core/blurcore/evaluate.py). It scores the network on typefaces and names it never trained on.

## What it does

| Screen | What happens |
|---|---|
| **Try it** | Type a secret, pick blur or pixelation and drag the slider. The AI reads it live, and a leak meter shows how many guesses it still needs. |
| **Check a picture** | Open a screenshot and mark the blurred part. You get the risk, never the text. Cover it, then copy or download a clean image without metadata. |
| **How it works** | One made-up phone number goes through the network step by step, and 1,000 recorded readings sit on one screen. |

## How it works

```mermaid
flowchart LR
  A[Blurred line of text] --> B[Gray strip, 24 pixels tall]
  B --> C[Split into fine and coarse detail]
  C --> D[Our neural network]
  D --> E[Scores for 82 characters at each step]
  E --> F[Format rules, such as ten digits]
  F --> G[Reading, only for text you typed]
  F --> H[Leak meter: how many guesses it needs]
```

- **Network.** Convolutional layers, then four attention layers, with a CTC output, trained from scratch on made-up secrets drawn as training runs. No pretrained weights. See [`core/blurcore/model.py`](core/blurcore/model.py) and [`core/blurcore/train.py`](core/blurcore/train.py).
- **Leak meter.** The format rules and the network's scores give the probability of every secret that fits. The meter reports how many of the likeliest ones together hold 90% of it. Above 1,000 it takes in more than 90%, because large counts ran too low on typefaces the network never saw. That count is estimated by sampling, after Dell'Amico and Filippone's "Monte Carlo Strength Evaluation" (2015). See [`core/blurcore/decode.py`](core/blurcore/decode.py).
- **Cover.** A solid block at one fixed width, or across the whole line. Blur spreads past the letters, so the cover grows to take in the glow. See [`src/js/cover.js`](src/js/cover.js).
- **Browser.** ONNX Runtime Web in a worker. Tests check that it matches the Python version.

## Tests

Every test uses made-up secrets, typefaces the network never trained on, and names held back from training. A reading counts only if the whole secret is exactly right. Strength is a share of the font size, so 0.29 on 28-pixel text is a blur with a sigma of about 8 pixels. Default strengths of common tools, with sources, are in [`docs/blur-strengths.md`](docs/blur-strengths.md).

**How the final test stayed fair.** Four typefaces (Arimo, Inter, Roboto and Source Serif 4) were set aside at the start and never used for training. An early version did read 1,000 phone numbers in them for a demo picture, and nothing was tuned on that. So the final test adds four more that no version had touched: Figtree, Asap, Bitter and Hind.

## Why there is no unblur tool here
Tint reads a secret back only when you typed that secret into the page. For an uploaded picture, the part that runs the AI sends back numbers and never text, and the built site exports nothing that can be called to read one.
The repository has no ready-made tool that takes a picture and prints its text. The training and test code does decode text, because that is how we score the network, but it only works on made-up secrets it drew itself. None of those scripts opens a picture file. We left that step out on purpose. Tint is meant to get people to stop trusting blur, not to read their screenshots.
The network and its code are public, so a determined person could still build an attack from them, just as they could from research published since 2016. That is one more reason to use a solid cover.
**A low reading from Tint is not proof that a blur is safe.** A stronger attack may exist. Only a solid cover removes the text.
All secrets in training, tests, samples and the video are made up. Card numbers always fail the check digit. The site's sample phone numbers are in the 555-01xx range reserved for fiction.
## Run it

You need Node.js. The network is already in the repository.

```
npm install
npx playwright install chromium   # only needed for the tests
npm start        # builds the site and serves it at http://localhost:8123
npm test         # end-to-end checks, in a second terminal while the site is running
```

To retrain or rescore the network, use Python and the `core` folder:

```
cd core
pip install -r requirements.txt
python tools/fetch_fonts.py                                         # downloads the open-license fonts
python -m blurcore.train --name v1 --fonts train15 --minutes 45     # version 1
python -m blurcore.evaluate --run v1 --split dev --n 300            # scores it on the tuning typefaces
```

## Where things are

| Folder | What |
|---|---|
| `src/` | The site's source |
| `site/` | The site to host. Run `npm start` or `npm run build` first, which adds its scripts |
| `tests/` | End-to-end checks of the promises the page makes |
| `core/blurcore/` | Secret generator, network, training, decoder, leak meter and tests |
| `core/fonts/` | Font list, with the split and license of each one |
| `docs/` | Tool strengths and screenshots |

## Prior work

- [PixelProof](https://github.com/aaditripi18/pixelproof) (2026) is the closest project. It measured neural and search attacks offline across 368 settings, tried an unknown font, and pads its boxes to a multiple of twice their height. Tint runs the attack live on your own text, counts what is left, and covers one fixed width or the whole line.
- [Hill, Zhou, Saul and Shacham (2016)](https://crysp.petsymposium.org/popets/2016/popets-2016-0047.pdf) recovered blurred and pixelated text with hidden Markov models and recommended solid bars.
- [Garske and Noack (2022)](https://dl.gi.de/items/d8861544-22ae-4058-9fd9-f0a3bd8c7cb0/full) read pixelated passwords in Arial with a CNN, LSTM and CTC network.
- [Vasa (2026, preprint)](https://www.preprints.org/manuscript/202612.0270) measured how much a box's width reveals about a surname.

## Credits and licenses

- **Fonts:** 72 families from Google Fonts, used for training, tuning and testing, all under the SIL Open Font License 1.1. The list is in [`core/fonts/FONTS.md`](core/fonts/FONTS.md).
- **Names:** 1990 US Census frequency lists, public domain. First and last names are paired at random.
- **Libraries:** ONNX Runtime Web (MIT), PyTorch, NumPy, Numba, OpenCV, Pillow, Playwright and esbuild. Tesseract (Apache 2.0) is used only for comparison.
