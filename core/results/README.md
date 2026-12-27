# Results

## The final test

Run once, Saturday at 7:00 pm Pacific, after everything was frozen, on the exact file the website uses. Eight typefaces nobody trained or tuned on: Arimo, Inter, Roboto and Source Serif 4, which an early version of the site showed, and Figtree, Asap, Hind and Bitter, which were never used anywhere before. The rules were committed that morning in `blurcore/final_test.py`. 1,400 pictures per row, whole secret exactly right, and names never used in training or tuning.

| Hiding | Final version | Version 1 | Sans-serif only | Serif only | Phones only |
|---|---|---|---|---|---|
| Blur 0.15 | **97.6% [97%-98%]** | 83.6% [82%-85%] | 97.6% [97%-98%] | 97.4% [95%-99%] | 99.0% [96%-100%] |
| Blur 0.2 | **94.4% [93%-95%]** | 66.2% [64%-69%] | 95.8% [94%-97%] | 90.0% [86%-93%] | 98.0% [95%-99%] |
| Blur 0.29* | **69.3% [67%-72%]** | 21.4% [19%-24%] | 73.4% [71%-76%] | 56.9% [52%-62%] | 87.5% [82%-91%] |
| Blur 0.54* | **0.1% [0%-1%]** | 0.0% [0%-0%] | 0.2% [0%-1%] | 0.0% [0%-1%] | 0.0% [0%-2%] |
| Blocks 0.15 | **96.9% [96%-98%]** | 80.6% [78%-83%] | 97.2% [96%-98%] | 95.7% [93%-97%] | 100.0% [98%-100%] |
| Blocks 0.2 | **83.1% [81%-85%]** | 45.0% [42%-48%] | 86.6% [84%-89%] | 72.9% [68%-77%] | 94.0% [90%-97%] |
| Blocks 0.39* | **2.1% [1%-3%]** | 0.3% [0%-1%] | 2.6% [2%-4%] | 0.6% [0%-2%] | 6.0% [3%-10%] |
| Blocks 0.57* | **0.0% [0%-0%]** | 0.0% [0%-0%] | 0.0% [0%-0%] | 0.0% [0%-1%] | 0.0% [0%-2%] |

A star marks the median default of real tools.

- **Our goal was 70% at blur 0.29, and we just missed it.** The narrower claim we wrote down in advance, sans-serif typefaces, passes.
- **At the other three typical strengths the network fails.** That does not make them safe: a search that is told the typeface still reads 84% or more of phone numbers there.
- By typeface at blur 0.29: Roboto 81%, Figtree 78%, Inter 73%, Asap 72%, Arimo 71%, Bitter 70%, Hind 65%, Source Serif 4 43%. The four never shown anywhere: 71.4% [68%-75%].
- The leak meter claims 90%. The secret was in its group 96.4% [96%-97%] of the time, over 11,200 pictures at these eight settings.
- Earlier contact with the four the site once showed is listed at the top of `blurcore/final_test.py`. No weights or calibration came from it.

Everything below was measured on the tuning typefaces, before the final test.

## Tuning typefaces

Typefaces never used in training (Open Sans, Work Sans, Albert Sans, PT Serif) and names never used in training. A result counts only if the whole secret is exactly right. Phones, cards, codes, names, emails, addresses and random strings in equal parts. Brackets are 95% ranges. Capitals, spaces and punctuation count. Strength is a share of the font size. A star marks the median default of real tools: 28 px text for blur 0.29 and blocks 0.39 (sharp screens), 14 px for blur 0.54 and blocks 0.57 (normal screens). Every other row uses random sizes from 12 to 56 px.

| Hiding | Strength | Version 1 | Version 5 | Pictures each | Phones only, version 5 |
|---|---|---|---|---|---|
| Blur | 0.1 | 95% [94%-96%] | 99% [98%-99%] | 1400 | 100% |
| Blur | 0.15 | 89% [87%-90%] | 97% [96%-98%] | 1400 | 98% |
| Blur | 0.2 | 73% [70%-75%] | 94% [92%-95%] | 1400 | 97% |
| Blur | 0.25 | 46% [43%-49%] | 83% [80%-84%] | 1400 | 90% |
| Blur | 0.35 | 6% [5%-8%] | 37% [34%-39%] | 1400 | 56% |
| Blur | 0.42 | 0% [0%-0%] | 8% [7%-10%] | 1400 | 13% |
| Blocks | 0.1 | 97% [96%-97%] | 99% [98%-99%] | 1400 | 100% |
| Blocks | 0.15 | 86% [84%-88%] | 96% [95%-97%] | 1400 | 99% |
| Blocks | 0.2 | 48% [45%-50%] | 85% [83%-87%] | 1400 | 90% |
| Blocks | 0.25 | 15% [13%-17%] | 59% [56%-62%] | 1400 | 73% |
| Blocks | 0.3 | 5% [4%-6%] | 30% [27%-32%] | 1400 | 40% |
| Blocks | 0.45 | 0% [0%-0%] | 1% [0%-1%] | 1400 | 2% |
| Blur | 0.29* | 24% [22%-26%] | 71% [69%-74%] | 1400 | 84% |
| Blur | 0.54* | 0% [0%-0%] | 0% [0%-0%] | 1400 | 0% |
| Blocks | 0.39* | 0% [0%-1%] | 4% [3%-5%] | 1400 | 8% |
| Blocks | 0.57* | 0% [0%-0%] | 0% [0%-0%] | 1400 | 0% |

![Accuracy by strength](accuracy.png)

## Leak meter

When the meter names a group, the true secret was in it **93.0%** of the time [91.9%-94.0%], against the 90% it claims (2,240 pictures, corrected on two typefaces and checked on two others, both ways). To get there, the shipped meter keeps enough candidates for 90% of the network's own certainty when the count is up to 1,000, 93.5% up to 100 million, and 97.5% above that (`web/calibration.json`).

| Count shown | Secret in the group | Pictures |
|---|---|---|
| Exactly 1 | 99.8% | 535 |
| 2 to 10 | 92.0% | 286 |
| 10 to 100 | 92.9% | 140 |
| 100 to 10,000 | 94.1% | 153 |
| 10,000 to 100,000,000 | 91.3% | 275 |
| 100,000,000 to the total | 89.5% | 851 |

This holds up to a strength of about 0.6. Past that the claim breaks: in a separate check of version 2 inside the app, the secret was in the group only 86% of the time at blur 1.5, 63% at blur 2.14 and 58% at blocks 2.14. The site shows no count there.

Weak spots, all below the 90% it claims:

- swappy's filter on a sharp screen: 85% to 87%, also when the count is 1,000 or less (`meter-edge.json`).
- Codes: 88%.
- Secrets that are nearly all 1s confuse the network even at light blur or none. 4111 1111 1111 1111 was read right in 7 of 16 pictures at blur 0.10, and the count was usually in the millions or higher. (111) 111-1111 was right in 11 of 16. One other digit near the end mostly fixes it: 4000 1111 1111 1115 was right in 16 of 16. A high count there is wrong, and the blur is not safe.
- Opened pictures at blur 0.35 to 0.40, where the site has to work out the text size itself: when the count was 1,000 or less, the secret was in the group in only 27 of 38 pictures. With the size known it was 91% and 94% at 0.35, and 91% and 89% at 0.40.

![Claimed against actual](meter.png)

## Against Tesseract, on the same pictures

| Hiding | Strength | Version 5 | Tesseract, best of 4 tries | Pictures |
|---|---|---|---|---|
| None | 0 | 98% | 97% | 140 |
| Blur | 0.05 | 99% | 96% | 140 |
| Blur | 0.1 | 99% | 60% | 140 |
| Blur | 0.15 | 98% | 0% | 140 |
| Blur | 0.2 | 96% | 0% | 140 |
| Blocks | 0.1 | 98% | 59% | 140 |
| Blocks | 0.15 | 91% | 2% | 140 |
| Blocks | 0.2 | 86% | 0% | 140 |
| Blocks | 0.25 | 59% | 0% | 140 |
| Blur | 0.29 | 69% | 0% | 140 |
| Blur | 0.54 | 1% | 0% | 140 |
| Blocks | 0.39 | 3% | 0% | 140 |
| Blocks | 0.57 | 1% | 0% | 140 |

## After saving as JPEG, quality 90

| Hiding | Strength | Exactly right | Pictures |
|---|---|---|---|
| Blur | 0.1 | 98% [97%-99%] | 560 |
| Blur | 0.15 | 97% [95%-98%] | 560 |
| Blur | 0.2 | 92% [90%-94%] | 560 |
| Blur | 0.25 | 76% [73%-80%] | 560 |
| Blur | 0.35 | 19% [16%-23%] | 560 |
| Blur | 0.42 | 2% [1%-3%] | 560 |
| Blocks | 0.1 | 99% [97%-99%] | 560 |
| Blocks | 0.15 | 97% [95%-98%] | 560 |
| Blocks | 0.2 | 86% [83%-88%] | 560 |
| Blocks | 0.25 | 58% [54%-62%] | 560 |
| Blocks | 0.3 | 29% [26%-33%] | 560 |
| Blocks | 0.45 | 1% [0%-2%] | 560 |
| Blur | 0.29* | 57% [52%-61%] | 560 |
| Blur | 0.54* | 0% [0%-1%] | 560 |
| Blocks | 0.39* | 4% [3%-6%] | 560 |
| Blocks | 0.57* | 0% [0%-1%] | 560 |

## swappy's own filter

The swappy screenshot tool doesn't blur with a smooth curve. Its filter is four ramps side by side, so networks trained on smooth blurs read it badly. This is our copy of the filter at its fixed size, on 28 px text (sharp screen). Version 4 practiced on it but lost about a point on most smooth blurs, so the site uses version 5, the average of versions 3 and 4.

| Version | Exactly right | Pictures |
|---|---|---|
| 2 | 10% [7%-12%] | 560 |
| 3 | 12% [9%-15%] | 560 |
| 4 | 33% [29%-37%] | 560 |
| 5 | 24% [20%-27%] | 560 |

## By eye, on 24 pictures

One person and the network read the same 24 pictures. This test ignores capitals, spaces and punctuation, so it is more forgiving than the main table. One person is not a study.

Scores by strength: `by-eye.json`.

## The cover

The cover takes no text as input, so its picture can't depend on the secret. `v5-k5.json` checks the code does that (2,100 secrets, 1 picture). Its 1.2% for guessing a surname is arithmetic: equal boxes leave only a blind guess. The 82% for a tight box is a real measurement of text widths.

## Other files

- `v5-browser-speed.txt`: time per reading in Chromium, one thread, on the server CPU used for training. No laptop was measured here.
- `known-font-search.txt`: how many phone numbers a search gets right when it is told the exact typeface, size and position. It shows the information is still there at every starred strength, so a picture the network can't read is not safe.
- `v5-garske-noack-remake.txt`: our remake of the test in Garske and Noack 2022 (22 px text, block averages, short random strings). Their tests use Arial, and they don't say whether the test words were new. Here the typefaces and the words were never seen. It is a remake, not their pictures.
- `v5-fine-steps.txt`: finer steps at 32 px, 400 secrets each.
