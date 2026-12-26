import { about, count, tens } from "./numbers.js";
import { KINDS } from "./kinds.js";
const put = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };

export function drawStamp(el, { left, total, kind }, wait) {
  if (wait) { el.replaceChildren(put("div", "big", "…"), put("div", "of", wait)); return; }
  const k = KINDS[kind], ruledOut = left < total * 0.9;
  const words = ruledOut ? `possible ${left < 1.5 ? k.one : k.many} left, out of ${count(total)}` : `possible ${k.many}. Nothing ruled out.`;
  const t = tens(left, total), row = put("div", "tens", "");
  for (let i = 0; i < t.all; i++) {
    const cell = document.createElement("i");
    cell.style.setProperty("--on", `${100 * Math.max(0, Math.min(1, t.standing - i))}%`);
    row.append(cell);
  }
  const big = !ruledOut ? count(total) : left < 1.5 ? "Only 1" : about(left);
  el.replaceChildren(put("div", "big", big[0].toUpperCase() + big.slice(1)), put("div", "of", words), row);
}
