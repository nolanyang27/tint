# How the cover works on its own

This code has no license yet, so please ask us before you use it in your own app.

Tint's cover could take the place of the blur button in a screenshot app or a help desk. It's two files with nothing to install: [`src/kit/cover-text.js`](../src/kit/cover-text.js) and [`src/js/cover.js`](../src/js/cover.js). It works on plain pixels, in a browser or in Node. It contains no network, so it can't read anything.

```js
import { coverText } from "./src/kit/cover-text.js";

const picture = context.getImageData(0, 0, canvas.width, canvas.height);
const result = coverText(picture, { x: 120, y: 80, w: 260, h: 40 });
context.putImageData(picture, 0, 0);

if (!result.covered) warn(result.why);
```

Draw one box per line when you can. A box around several lines works too, but in our hardest random tests 2 of 2,101 of those left part of a marked line showing. The block grows past the box to take in the glow of the blur, and stops in the clean gap before the next line when there is one.

| Option | Default | What it does |
|---|---|---|
| `shape` | `"line"` | `"line"` covers from edge to edge. `"box"` draws one fixed size, and switches to a whole line where a box would show how long the text is |
| `lossy` | `false` | Set it to `true` if the picture was ever saved as JPEG or WebP |
| `color` | `[27, 42, 92]` | The block's color |

`result.why` says what to tell the person when `covered` is false:

| `why` | What happened |
|---|---|
| `"empty"` | Nothing was found in the box, so nothing was drawn |
| `"shape"` | The text is covered, but a shape around it, such as a chat bubble, still shows its width |
| `"neighbor"` | The block ends partway through something next to it |
| `"background"` | The background is too busy to tell if something still shows beside the block |

Two things to keep in mind. Run it on the original pixels, not on a picture that already has a block in it. And save the result as a new file, so the old pixels and any location details don't come along.

How often it leaves something behind is measured in [cover-test.md](cover-test.md).
