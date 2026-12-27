# Tint on pictures from real screenshot tools

The other tests draw the blur in our own code. For this one we ran the real apps. We made 24 support tickets, opened each one in ksnip, swappy and KDE Spectacle, dragged the app's own blur tool over the secret at its default setting, and saved. Then we opened the saved file in Tint's "Check a picture" and drew a box around the blurred part.

![A ticket blurred in ksnip. Tint says 1 guess, then covers it](real-tool.png)

*A made-up number blurred in ksnip 1.10.1 at its default, on a 2x screen, in 21-pixel text. Tint shows the risk but not the number.*

## Results

Each row is 12 tickets: four phone numbers, four names and four card numbers.

| Tool, default setting | Screen | Tint said "Exposed", 1,000 guesses or fewer | Right on the first guess | Covered afterwards |
|---|---|---|---|---|
| ksnip 1.10.1, blur | 2x | 12 of 12 | 12 of 12 | 12 of 12 |
| ksnip 1.10.1, blur | normal | 5 of 12 | 1 of 12 | 12 of 12 |
| KDE Spectacle 23.08.5, blur | 2x | 12 of 12 | 12 of 12 | 12 of 12 |
| KDE Spectacle 23.08.5, blur | normal | 0 of 12 | 0 of 12 | 12 of 12 |
| swappy, blur | 2x | 12 of 12 | 3 of 12 | 12 of 12 |
| swappy, blur | normal | 0 of 12 | 0 of 12 | 12 of 12 |
| ksnip 1.10.1, pixelate | 2x | 0 of 12 | 0 of 12 | 12 of 12 |
| ksnip 1.10.1, pixelate | normal | 0 of 12 | 0 of 12 | 12 of 12 |

"Covered" means the page said so. The pixel-by-pixel check of covers is in [cover-test.md](cover-test.md).

## How to read this

- **Blur on a sharp screen leaked. On a normal screen our network mostly couldn't read it**, and it read no pixelated ticket at all. For tickets it couldn't read, the page says "Still not safe", because a miss proves nothing.
- **swappy is harder, and its row isn't a fair surprise.** Its blur isn't a smooth curve. An earlier version of our network got 1 of 12 here and pointed to the wrong group of guesses for 3 of the 10 tickets it called exposed. So we trained the network further on swappy's kind of blur, then ran the same tickets again. Now it needs between 1 and 260 guesses, and the secret was in the group all 12 times.
- **On a normal screen, ksnip is close to the edge.** Five tickets were called exposed, at 8 to 810 guesses, and the secret was in the group for four of them. The meter aims for nine in ten.
- **Spectacle was an old release.** We used the version Ubuntu 24.04 installs. On a 2x screen it blurs at about 0.14 of the font size. The newer code listed in [blur-strengths.md](blur-strengths.md) blurs at 0.51. We didn't test that strength. At 0.54 our network reads almost nothing.
- **It's a small test**, with 24 tickets of black text on white, in four typefaces: Open Sans, Work Sans, Albert Sans and PT Serif. The network never trained on those, but we did use them for tuning, so this isn't the final test.
- **People can partly read some of the 2x tickets too**, mostly the larger text. So we made 18 more in ksnip with smaller text, 21 to 25 pixels tall on a 2x screen, in the three sans-serifs: nine phone numbers and nine names. All 18 were exposed, at 1 guess each, and the first guess was right for all 18. The picture above is one of those.

swappy was built from commit `bfba999`. All three apps ran on Linux. We checked the first guesses in our own test setup against the text we had typed. The site never shows them for an opened picture.
