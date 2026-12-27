// Tint's cover for other apps, such as a screenshot tool or a help desk. It only covers. It can't read anything.
// Works on plain pixels, so it runs in a browser, a worker or Node, with nothing to install.
import { coverArea } from "../js/cover.js";

// picture: { data, width, height } with 4 bytes per pixel, such as a canvas's ImageData. It is changed in place.
// box: { x, y, w, h } in pixels, drawn around the blurred or sharp text. It may hold several lines.
// options.lossy: true if the picture was ever saved as JPEG or WebP. options.shape: "line" for the whole line, or "box"
// for one fixed size. A box that would show how long the text is becomes a whole line.
// Returns { covered, why, area }. If covered is false, a solid block was still drawn, unless why is "empty",
// but something may show beside it, so ask the person to look.
export function coverText(picture, box, { shape = "line", lossy = false, color = [27, 42, 92] } = {}) {
  const { data, width, height } = picture;
  const x = Math.max(0, Math.floor(box.x)), y = Math.max(0, Math.floor(box.y));
  const mark = { x, y, w: Math.min(width, Math.ceil(box.x + box.w)) - x, h: Math.min(height, Math.ceil(box.y + box.h)) - y };
  if (!(mark.w >= 1 && mark.h >= 1)) throw new RangeError("The box is outside the picture.");
  const a = coverArea(picture, mark, { heightEm: 3, widthEm: 24, shape, lossy });
  const area = { x: a.x, y: a.y, w: a.w, h: a.h };
  if (a.blank) return { covered: false, why: "empty", area };
  for (let row = a.y; row < a.y + a.h; row++) for (let col = a.x; col < a.x + a.w; col++) data.set([...color, 255], 4 * (row * width + col));
  const why = a.framed ? "shape" : a.cut ? "neighbor" : !a.sure ? "background" : null;
  return { covered: !why, why, area };
}
