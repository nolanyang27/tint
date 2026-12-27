# Tint

**Tint is for people who send customer screenshots. Its own AI tries to read your blur, shows what still leaks, then covers it with a block built to hide its length.** Everything runs in your browser. Nothing is uploaded.

![A blurred phone number with the AI's exact reading underneath](docs/try-it.png)

**[Try it](https://tint-flame.vercel.app)**

## Judges, start here

1. Open [the site](https://tint-flame.vercel.app). A made-up phone number is already blurred, and the AI has already read it. Press **Show** to check its answer.
2. Drag the slider to the right. The reading falls apart, and the number of guesses the AI needs climbs.
3. Press **Cover it properly**. There's nothing left to read, and on this screen the cover is the same size whatever you typed.

**Screenshot apps blur text at a default strength. At the median of the nine defaults we could read, on a sharp (2x) screen, the AI read 69.3% of 1,400 made-up secrets exactly in our one-time final test.** Our goal, set on the first night, was 70%, so we just missed it. The test used eight typefaces the AI never trained on. The AI was told the kind of secret, such as a phone number, but not the typeface. On sans-serif typefaces alone it read 73.4%, a narrower claim we chose after the tuning test and wrote down before this one. At the median blur and pixelation defaults on a normal screen it read 2 of 2,800, and a miss doesn't mean a picture is safe. The rules and the code are in [`core/blurcore/final_test.py`](core/blurcore/final_test.py), and the full table is under [Results](#results).

## What it does

| Screen | What happens |
|---|---|
| **Try it** | Type a secret, pick blur or pixelation and drag the slider. The AI reads it live, and a leak meter shows how many guesses it would likely need. Past 1,000 it says "Still not safe". |
| **Check a picture** | Open a screenshot and mark the blurred part, one line or several. You get the risk, never the text. Cover it, then copy or save a clean image without metadata. |
| **How it works** | One made-up phone number goes through the network step by step, and 1,000 recorded readings in our tuning typefaces sit on one screen. |

**What's different here:** the AI isn't told the font, the count of guesses it needs has been tested, and the cover is built to hide the length. Others have done each part in some form, and [PixelProof](https://github.com/aaditripi18/pixelproof) is the closest project we know, but we found no other tool that does all three. More under [Prior work](#prior-work).

## How it works

```mermaid
flowchart LR
  A[Blurred line of text] --> B[Gray strip, 24 pixels tall]
  B --> C[Split into fine and coarse detail]
  C --> D[Our neural network]
  D --> E[Scores for 82 characters at each step]
  E --> F[Format rules, such as ten digits]
  F --> G[Reading, only for text you typed]
  F --> H[Leak meter: how many guesses the AI needs]
```

- **Network.** Convolutional layers, then four attention layers, with a CTC output, about 4.2 million weights. Trained from scratch on made-up secrets drawn as training runs. No pretrained weights. See [`core/blurcore/model.py`](core/blurcore/model.py) and [`core/blurcore/train.py`](core/blurcore/train.py).
- **Leak meter.** The format rules and the network's scores give the probability of every secret that fits. The meter reports how many of the likeliest ones together hold 90% of it, shown as the number of guesses our AI needs. Above 1,000 guesses it takes in more than 90%, because larger counts ran too low on typefaces the network never saw. That count is estimated by sampling, after Dell'Amico and Filippone's "Monte Carlo Strength Evaluation" (2015). See [`core/blurcore/decode.py`](core/blurcore/decode.py).
- **Cover.** A solid block at one fixed width, or across the whole line. Blur spreads past the letters, so the cover grows to take in the glow. A box around several lines should cover all of them, but one box per line is safest. When it can't tell text from background, as on a photo, it says so. It has limits. When lines sit close together or the text is on a small card, the cover can hide neighboring lines too, and the page usually says so. The whole-line cover hides the length best: the fixed box switches to a whole line when the text is too long for it, or when no other line starts where the text does, as with right-aligned text. The whole-line cover's width says nothing about the text, but its height can vary a little. See [`src/js/cover.js`](src/js/cover.js). A screenshot app or help desk could try the same cover in [two small files](docs/use-the-cover.md) that can't read anything.
- **Browser.** ONNX Runtime Web in a worker. Tests check that it matches the Python version.

## Results

Every test uses made-up secrets, typefaces the network never trained on, and names held back from training. The network is told what kind of secret to expect, such as a phone number, but not the typeface. A reading counts only if the whole secret is exactly right. Strength is a share of the font size, so 0.29 on 28-pixel text is a blur with a sigma of about 8 pixels.

### Final test

Run once, on December 26 at 7 pm Pacific, after everything was frozen, on the exact network file the site uses. Eight typefaces: Arimo, Inter, Roboto, Source Serif 4, Figtree, Asap, Bitter and Hind.

| Test | Strength | Tint | 95% range | Version 1, same pictures |
|---|---|---|---|---|
| Blur | 0.15 | 97.6% | 97 to 98% | 83.6% |
| Blur | 0.20 | 94.4% | 93 to 95% | 66.2% |
| **Blur, median tool default on a sharp (2x) screen** | **0.29** | **69.3%** | 67 to 72% | 21.4% |
| Blur, median tool default on a normal screen | 0.54 | 0.1% | 0 to 0.5% | 0% |
| Pixelation | 0.15 | 96.9% | 96 to 98% | 80.6% |
| Pixelation | 0.20 | 83.1% | 81 to 85% | 45.0% |
| Pixelation, median tool default on a sharp (2x) screen | 0.39 | 2.1% | 1 to 3% | 0.3% |
| Pixelation, median tool default on a normal screen | 0.57 | 0% | 0 to 0.3% | 0% |

At blur 0.29:

| Part of the final test | Tint | 95% range | Pictures |
|---|---|---|---|
| Four typefaces no version had ever touched: Figtree, Asap, Bitter, Hind | 71.4% | 68 to 75% | 700 |
| Four that an early version once read for a demo picture: Arimo, Inter, Roboto, Source Serif 4 | 67.1% | 64 to 71% | 700 |
| The six sans-serifs, the narrower claim chosen after the tuning test and written down before this one | 73.4% | 71 to 76% | 1,050 |
| The two serifs | 56.9% | 52 to 62% | 350 |
| Phone numbers only | 87.5% | 82 to 91% | 200 |

The leak meter aims to have the true secret in its group 90% of the time. In the final test it was there for 96.4% of 11,200 pictures. Raw numbers are in [`core/results/final-test.json`](core/results/final-test.json).

### Tuning test

The reading tests from here down used four other typefaces the network never trained on: Open Sans, Work Sans, Albert Sans and PT Serif. We did use them to make choices, so the final test is the fairer number.

| Test | Strength | Tint | 95% range | Version 1, same pictures |
|---|---|---|---|---|
| Blur, about the default in Greenshot and GIMP on a normal screen | 0.10 | 99% | 98 to 99% | 95% |
| Blur | 0.20 | 94% | 92 to 95% | 73% |
| **Blur, median tool default on a sharp (2x) screen** | **0.29** | **71%** | 69 to 74% | 24% |
| Blur, median tool default on a normal screen | 0.54 | 0.1% | 0 to 0.4% | 0% |
| Pixelation | 0.20 | 85% | 83 to 87% | 48% |
| Pixelation, median tool default on a sharp (2x) screen | 0.39 | 3.7% | 3 to 5% | 0.4% |
| Pixelation, median tool default on a normal screen | 0.57 | 0% | 0 to 0.3% | 0% |

In both tests, each row is 1,400 secrets: phone numbers, cards, codes, names, emails, addresses and random strings in equal parts. Version 1 had 15 training typefaces and no attention layers. The network now has 60 and four, and about 16.4 hours of training in all, on a 4-core CPU. It is the average of two networks' weights: one trained longer, and one that also practiced on a copy of swappy's filter, added after the real app beat us.

The tables mix seven kinds of secret. The four median rows use 28-pixel text for a sharp screen and 14-pixel text for a normal one. The other rows use random sizes from 12 to 56 pixels. The 1,000 dots on the site are phone numbers only, on 32-pixel text, so they are a different test: 761 of 1,000 at blur 0.29, and none at 0.54.

In the tuning test, saving as JPEG at quality 90 brings the 71% down to 57% (560 pictures).

| Check | Result |
|---|---|
| Leak meter in the tuning test, when it claims 90% | The true secret was in the group for 93.0% of 2,240 pictures (92 to 94%), adjusted on two typefaces and checked on the other two, both ways. Weakest: codes 88%, and our copy of swappy's filter on a sharp screen, 87% in a larger check of 1,400, or 85% on varied pictures when the count was 1,000 or less. In a separate check of opened pictures at blur 0.35 and 0.40, counts of 1,000 or less held the secret in only 27 of 38. Secrets that are nearly all 1s, such as 4111 1111 1111 1111, trip the network up even at light blur |
| Cover, on 245 pictures with one line of text, 210 of them blurred, covered four ways each: seven backgrounds, seven strengths | The site said "Covered" for 944 of 980, and none of those had text left outside the cover. For the other 36 it said the edges still needed a look. One box around two to five blurred lines covered every line in 320 of 320. In harder random tests, one line per box left no marked text outside in 4,628 covers, and one box around several lines left some in 2 of 2,101. [Table](docs/cover-test.md) |
| Pictures saved by three real Linux apps at their default blur: 12 made-up tickets per app on a sharp screen | Right on the first guess: ksnip 12 of 12, an older KDE Spectacle, which blurs lightly, 12 of 12, swappy 3 of 12. We trained on swappy's kind of blur after an earlier version got 1 of these 12. On a normal screen, 1 of 36. ksnip's pixelation, 0 of 24. [Table and picture](docs/real-tools.md) |
| Right surname in the top 10 of 868, for an attacker who knows the font and measures the box | 82% with a snug box. With a cover whose size says nothing it's 1.2%, the same as guessing blind. We calculated that one (10 out of 868), we didn't measure it |
| Tesseract, best of four tries, on 140 other pictures per strength, the same ones for both. Tint was told the kind of secret and Tesseract wasn't | Blur 0.10: 60%, Tint 99%. Blur 0.15: 0%, Tint 98%. Blur 0.29: 0%, Tint 69% |
| By eye: one person, the same 24 pictures of phone numbers, names and codes, 3 at each of 8 strengths. Both were told the kind of secret. Capitals, spaces and punctuation didn't count | 4 of 24 for the person, 20 for Tint. On the 12 blurred ones alone, 3 and 11. Too few for a claim about people in general |
| Closest published test, Garske and Noack (2022), share of pixelated texts read wrong | 4x4 blocks: theirs 65.6%, Tint 9.1%. 6x6: 78.9%, 49.9%. 8x8: 97.7%, 87.9%. This is our remake of their test, not their pictures. Their test used Arial at 22 points, and ours used typefaces the network never saw at 22 pixels |
| A search told the exact font, size, position, blur or block size, and phone number format. 96 numbers per strength | Blur 0.29: 100%. Blur 0.54: 85%, or 57% after JPEG. Pixelation 0.39: 99%. Pixelation 0.57: 84%. This isn't our network, and it was given what a real attacker would have to find out. With the closest of 15 other fonts instead, it got 0 of 12 at blur 0.29 and 0 of 12 at pixelation 0.39. We didn't try that at the two normal-screen strengths |
| Speed | 35 to 90 ms per reading in Chromium, on one thread of a server CPU. Those are the middle times for each of 24 test pictures |
| Network size | 4.24 million weights, 4.4 MB |

Both results tables use clean black text on white, and so does the final test's leak meter result. The tuning test checked the meter on harder pictures, with varied colors, resizing and JPEG, so its 93.0% is the tougher number.

The tool defaults come from source code. The blur medians cover the nine apps whose code we could read, two of them Signal's phone apps, and the pixelation medians cover seven. For blur on desktop tools alone, the medians are 0.27 and 0.52. Sources are in [`docs/blur-strengths.md`](docs/blur-strengths.md). Accuracy, leak meter, Tesseract and search results, with the raw test outputs, are in [`core/results/`](core/results/README.md).

**How the final test stayed fair.** Four typefaces (Arimo, Inter, Roboto and Source Serif 4) were set aside at the start and never used for training. An early version of the site showed them, and an early network read 1,000 phone numbers in them for a demo picture. Nothing was tuned on that. So the final test added four more that no version had touched: Figtree, Asap, Bitter and Hind, and we report the two groups separately. One check of the app's wording also used Liberation Sans, a near twin of Arimo. No weights or calibration came from it. We committed the rules that morning, ran the test once after the 7 pm freeze, and changed nothing in the network afterwards.

## Why there is no unblur tool here

Tint reads a secret back only when you typed that secret into the page. For an uploaded picture, the part that runs the AI sends the page numbers and never text, so there is no reading to show, log or save.

The repository has no ready-made tool that takes a picture and prints its text. The training and test code does decode text, because that is how we score the network, but it only works on made-up secrets it drew itself. None of those scripts opens a picture file. We left that step out on purpose. Tint is meant to get people to stop trusting blur, not to read their screenshots.

The network and its code are public, so a determined person who changes the code could still build an attack from them, just as they could from research published since 2016. That is one more reason to use a solid cover.

**A low reading from Tint is not proof that a blur is safe.** The search in the table above reads strengths our network can't, once it's told the font. Only a solid cover removes the text.

All secrets in training, tests, samples and the video are made up. Card numbers we draw always fail the check digit. The only two that pass it are public test numbers from a payment company's documentation, 4111 1111 1111 1111 and 4000 1111 1111 1115, used in one check. The site's sample phone numbers are in the 555-01xx range reserved for fiction.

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

To score the exact network file the site uses, run this in `core` too. It needs no training and takes a minute or two:

```
python -m blurcore.evaluate --shipped --split dev --n 210
```

With 210 pictures per row, each result can land about 6 points either side of the table above, which used 1,400.

The commands for the final network are in [`core/README.md`](core/README.md).

## Where things are

| Folder | What |
|---|---|
| `src/` | The site's source |
| `site/` | The site to host. Run `npm start` or `npm run build` first, which adds its scripts |
| `src/kit/` | The cover on its own, for other apps. [How it works](docs/use-the-cover.md) |
| `tests/` | End-to-end checks of the promises the page makes |
| `core/blurcore/` | Secret generator, network, training, decoder, leak meter and tests |
| `core/fonts/` | Font list, with the split and license of each one |
| `docs/` | Numbers, tool strengths, the real-app test and screenshots |

## Prior work

- [PixelProof](https://github.com/aaditripi18/pixelproof) (2026) tested a neural attack and a search attack on 368 blur and pixelation settings, including with the font unknown. Its site has an in-browser redactor that pads the box and checks its own output. The attacks themselves run offline.
- [DataBlur's study](https://datablur.app/blog/blur-recovery-study) (2026) ran a search attack on 480 cases, with the font known and no machine learning.
- [UnPixel](https://github.com/oioio-space/unpixel) is a command-line tool and Go library that guesses pixelated and blurred text. It tries nine bundled fonts, and works best when you tell it the font.
- [Redaction Checker](https://maxintel.org/redaction-checker.html) guesses blurred or pixelated text in the browser with a search attack. You mark and type a readable word in the same font, and that font has to be installed on your computer. It shows its best guesses, and advises a solid box but doesn't add one. Tint isn't told the font, counts the guesses, never shows the text in an uploaded picture, and covers it.
- [BlurShot](https://blurshot.io/unblur-image) redacts pictures in the browser and has a live demo that cracks a blurred or pixelated four-digit PIN when it knows the font.
- [redacted.to](https://www.redacted.to/tools/text-unredactor/) guesses pixelated text in the browser once you pick from four fonts.
- [Unredacter](https://github.com/BishopFox/unredacter) (2022) searches for pixelated text, given the font and size. [Depix](https://codeberg.org/spipm/Depixelization_poc/) matches pixel blocks to a sample in the same font.
- [Hill, Zhou, Saul and Shacham (2016)](https://crysp.petsymposium.org/popets/2016/popets-2016-0047.pdf) recovered blurred and pixelated text with hidden Markov models and recommended solid bars.
- [Garske and Noack (2022)](https://dl.gi.de/items/d8861544-22ae-4058-9fd9-f0a3bd8c7cb0/full) read pixelated passwords in Arial with a CNN, LSTM and CTC network.
- [Yicai (December 2026)](https://www.yicaiglobal.com/news/expert-suggests-complete-redaction-of-sensitive-content-after-gpt63-astra-cracks-pixel-censored-text) reported that a general AI, GPT-6.3 Astra, guessed most of a pixelated chat in 22 minutes with some text around it still visible. It failed on three texts without that context. The expert it quotes recommends solid blocks.
- [Vasa (2026, preprint)](https://www.preprints.org/manuscript/202612.0270) measured how much a box's size reveals about a surname, including, in a separate test, with the font unknown.

## Credits and licenses

- **Fonts:** 72 families from Google Fonts, used for training, tuning and testing, all under the SIL Open Font License 1.1. The list is in [`core/fonts/FONTS.md`](core/fonts/FONTS.md).
- **Names:** 1990 US Census frequency lists, public domain. First and last names are paired at random.
- **Libraries:** ONNX Runtime Web (MIT), ONNX and ONNX Runtime, PyTorch, NumPy, Numba, OpenCV, Pillow, Matplotlib, pytest, Playwright and esbuild. Tesseract (Apache 2.0), through pytesseract, is used only for comparison.
- **This code:** no license has been chosen yet, so please ask before you reuse it.
