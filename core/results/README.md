# Results

Typefaces never used in training (Open Sans, Work Sans, Albert Sans, PT Serif) and names never used in training. A result counts only if the whole secret is exactly right. Phones, cards, codes, names, emails, addresses and random strings in equal parts. Brackets are 95% ranges. Capitals, spaces and punctuation count. Strength is a share of the font size. A star marks the median default of real tools: 28 px text for blur 0.29 and blocks 0.39 (sharp screens), 14 px for blur 0.54 and blocks 0.57 (normal screens). Every other row uses random sizes from 12 to 56 px.

| Hiding | Strength | Version 1 | Version 2 | Pictures each | Phones only, version 2 |
|---|---|---|---|---|---|
| Blur | 0.1 | 95% [94%-96%] | 98% [98%-99%] | 1400 | 99% |
| Blur | 0.15 | 89% [87%-90%] | 96% [95%-97%] | 1400 | 98% |
| Blur | 0.2 | 73% [70%-75%] | 92% [91%-94%] | 1400 | 96% |
| Blur | 0.25 | 46% [43%-49%] | 81% [78%-83%] | 1400 | 88% |
| Blur | 0.35 | 6% [5%-8%] | 30% [28%-32%] | 1400 | 52% |
| Blur | 0.42 | 0% [0%-0%] | 5% [4%-7%] | 1400 | 10% |
| Blocks | 0.1 | 97% [96%-97%] | 98% [97%-99%] | 1400 | 100% |
| Blocks | 0.15 | 86% [84%-88%] | 95% [94%-96%] | 1400 | 98% |
| Blocks | 0.2 | 48% [45%-50%] | 82% [80%-84%] | 1400 | 90% |
| Blocks | 0.25 | 15% [13%-17%] | 52% [50%-55%] | 1400 | 64% |
| Blocks | 0.3 | 5% [4%-6%] | 26% [24%-28%] | 1400 | 40% |
| Blocks | 0.45 | 0% [0%-0%] | 1% [0%-1%] | 1400 | 1% |
| Blur | 0.29* | 24% [22%-26%] | 66% [63%-68%] | 1400 | 79% |
| Blur | 0.54* | 0% [0%-0%] | 0% [0%-0%] | 1400 | 0% |
| Blocks | 0.39* | 0% [0%-1%] | 3% [2%-4%] | 1400 | 7% |
| Blocks | 0.57* | 0% [0%-0%] | 0% [0%-0%] | 1400 | 0% |

![Accuracy by strength](accuracy.png)

## Leak meter

When the meter names a group, the true secret was in it **93.1%** of the time [91.9%-94.1%], against the 90% it claims (2,016 pictures, corrected on two typefaces and checked on two others, both ways).

| Count shown | Secret in the group | Pictures |
|---|---|---|
| Exactly 1 | 99.8% | 475 |
| 2 to 10 | 95.3% | 277 |
| 10 to 100 | 94.3% | 122 |
| 100 to 10,000 | 93.8% | 162 |
| 10,000 to 100,000,000 | 89.1% | 220 |
| 100,000,000 to the total | 88.9% | 760 |

This holds up to a strength of about 0.6. Past that the claim breaks: in a separate check inside the app, the secret was in the group only 86% of the time at blur 1.5, 63% at blur 2.14 and 58% at blocks 2.14. The site shows no count there.

![Claimed against actual](meter.png)

## Against Tesseract, on the same pictures

| Hiding | Strength | Version 2 | Tesseract, best of 4 tries | Pictures |
|---|---|---|---|---|
| None | 0 | 99% | 97% | 140 |
| Blur | 0.05 | 99% | 96% | 140 |
| Blur | 0.1 | 99% | 60% | 140 |
| Blur | 0.15 | 94% | 0% | 140 |
| Blur | 0.2 | 94% | 0% | 140 |
| Blocks | 0.1 | 98% | 59% | 140 |
| Blocks | 0.15 | 93% | 2% | 140 |
| Blocks | 0.2 | 85% | 0% | 140 |
| Blocks | 0.25 | 52% | 0% | 140 |
| Blur | 0.29 | 65% | 0% | 140 |
| Blur | 0.54 | 0% | 0% | 140 |
| Blocks | 0.39 | 3% | 0% | 140 |
| Blocks | 0.57 | 0% | 0% | 140 |

## After saving as JPEG, quality 90

| Hiding | Strength | Exactly right | Pictures |
|---|---|---|---|
| Blur | 0.1 | 98% [97%-99%] | 560 |
| Blur | 0.15 | 95% [93%-97%] | 560 |
| Blur | 0.2 | 91% [88%-93%] | 560 |
| Blur | 0.25 | 74% [70%-77%] | 560 |
| Blur | 0.35 | 14% [11%-17%] | 560 |
| Blur | 0.42 | 2% [1%-3%] | 560 |
| Blocks | 0.1 | 99% [97%-99%] | 560 |
| Blocks | 0.15 | 95% [93%-97%] | 560 |
| Blocks | 0.2 | 82% [78%-85%] | 560 |
| Blocks | 0.25 | 51% [47%-56%] | 560 |
| Blocks | 0.3 | 28% [24%-32%] | 560 |
| Blocks | 0.45 | 1% [0%-2%] | 560 |
| Blur | 0.29* | 52% [47%-56%] | 560 |
| Blur | 0.54* | 0% [0%-1%] | 560 |
| Blocks | 0.39* | 2% [1%-4%] | 560 |
| Blocks | 0.57* | 0% [0%-1%] | 560 |

## By eye, on 24 pictures

One person and the network read the same 24 pictures. This test ignores capitals, spaces and punctuation, so it is more forgiving than the main table. One person is not a study.

Scores by strength: `v2-by-eye.json`.

## The cover

The cover takes no text as input, so its picture can't depend on the secret. `v2-k5.json` checks the code does that (2,100 secrets, 1 picture). Its 1.2% for guessing a surname is arithmetic: equal boxes leave only a blind guess. The 82% for a tight box is a real measurement of text widths.

## Other files

- `v2-browser-speed.txt`: time per reading in Chromium, one thread, on the server CPU used for training. No laptop was measured here.
- `known-font-search.txt`: how many phone numbers a search gets right when it is told the exact typeface, size and position. It shows the information is still there at every starred strength, so a picture the network can't read is not safe.
- `v2-garske-noack-remake.txt`: our remake of the test in Garske and Noack 2022 (22 px text, block averages, short random strings). Their tests use Arial, and they don't say whether the test words were new. Here the typefaces and the words were never seen. It is a remake, not their pictures.
- `v2-fine-steps.txt`: finer steps at 32 px, 400 secrets each.
