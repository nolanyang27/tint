import { about, count, fill } from "./numbers.js";
import { KINDS } from "./kinds.js";
const put = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };

export function drawStamp(el, { left, total, kind, word }, wait) {
  if (wait) { el.replaceChildren(put("div", "big", "\u2026"), put("div", "of", wait)); return; }
  if (word) { el.replaceChildren(put("div", "big", word), put("div", "of", "Blur can leak more than our AI finds.")); return; }
  const k = KINDS[kind], open = left >= total * 0.9, row = put("div", "tens", "");
  const size = open ? count(total) : left < 1.5 ? "Only 1" : about(left);
  const words = open ? `possible ${k.many}. Nothing ruled out.` : `likely ${left < 1.5 ? k.one : k.many} left, out of ${count(total)}. Our AI puts 90% of its bets here.`;
  for (let i = 0, full = fill(left, total); i < 10; i++) {
    const cell = document.createElement("i");
    cell.style.setProperty("--on", `${100 * Math.max(0, Math.min(1, full * 10 - i))}%`);
    row.append(cell);
  }
  el.replaceChildren(put("div", "big", size[0].toUpperCase() + size.slice(1)), put("div", "of", words), row);
}
