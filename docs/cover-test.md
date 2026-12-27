# Does anything show around the cover?

Written by `tools/covers.mjs`. It draws five made-up secrets on seven backgrounds, blurs them, draws a tight and a loose box, and covers them with both cover shapes. Then it compares every pixel outside the cover with the picture before the text was added. For pictures saved as JPEG, which adds noise of its own, a difference of one brightness level out of 255 is ignored.

**980 pictures. The site said "Covered" for 944. Of those, 0 had a pixel of the text left outside the cover.** For the other 36 the site said the edges still needed a look, which is what it should do when a shape or a busy edge might show.

Each cell is how often the site said "Covered", out of 20, and how many of those had traces. Blur is sigma over font size.

| Background | Blur 0 | Blur 0.15 | Blur 0.29 | Blur 0.54 | Blur 0.75 | Blur 1.07 | Blur 2.14 |
|---|---|---|---|---|---|---|---|
| plain white | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 |
| dark mode | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 |
| chat bubble | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 |
| tall chat bubble | 10 / 0 | 10 / 0 | 10 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 18 / 0 |
| table with lines | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 16 / 0 | 20 / 0 |
| saved as JPEG | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 |
| soft gradient | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 | 20 / 0 |

## Does it hide the lines next to it?

The same five secrets, each blurred in a box, with sharp lines of text above and below. Each cell is how many of those lines stayed whole after a "Covered" result. Spacing is the distance between lines over font size. If a tool blurs several lines at once, their blur runs together. Then the cover takes in the next line too, and the site says so.

| Line spacing | Blur 0.15 | Blur 0.29 | Blur 0.54 | Blur 0.75 |
|---|---|---|---|---|
| 1.3 | 20 of 20 | 20 of 20 | 20 of 20 | 20 of 20 |
| 1.5 | 20 of 20 | 20 of 20 | 20 of 20 | 20 of 20 |
| 1.8 | 20 of 20 | 20 of 20 | 20 of 20 | 20 of 20 |
| 2.4 | 20 of 20 | 20 of 20 | 20 of 20 | 20 of 20 |

## Does one box around several lines cover them all?

Two to five blurred lines in one box, as PNG and JPEG, with both cover shapes. Each cell is how often the site said "Covered", out of 16, and how many of those left a marked line showing.

| Line spacing | Blur 0.15 | Blur 0.29 | Blur 0.54 | Blur 0.75 |
|---|---|---|---|---|
| 1.3 | 16 / 0 | 16 / 0 | 16 / 0 | 16 / 0 |
| 1.5 | 16 / 0 | 16 / 0 | 16 / 0 | 16 / 0 |
| 1.8 | 16 / 0 | 16 / 0 | 16 / 0 | 16 / 0 |
| 2.4 | 16 / 0 | 16 / 0 | 16 / 0 | 16 / 0 |
| 3 | 16 / 0 | 16 / 0 | 16 / 0 | 16 / 0 |

A harder test drew random pages, boxes, blurs and file types. Of 2,101 "Covered" results for a box around several lines, 2 left part of a marked line outside the cover. Both were forms with labels, wide line spacing, strong blur and JPEG. In one the leftover was a glow that can't be read but shows how long the lines are. In the other the box took in less than half of the first line.
