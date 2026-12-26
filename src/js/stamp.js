import { count } from "./numbers.js";
import { KINDS, everyone } from "./kinds.js";
const put = (cls, text) => { const e = document.createElement("div"); e.className = cls; e.textContent = text; return e; };
const show = (el, tone, status, big, words) => { el.dataset.tone = tone; el.replaceChildren(put("status", status), put("big", big[0].toUpperCase() + big.slice(1)), put("of", words)); };

export const stamp = {
  wait: (el, words) => { el.dataset.tone = ""; el.replaceChildren(put("big", "\u2026"), put("of", words)); },
  // most: the largest count our checks back up. They cover every size for typed text, and up to a thousand for a box drawn by hand.
  guesses(el, kind, left, most = Infinity) {
    if (left > 1000 && left <= most && left < 0.5 * everyone(kind)) return show(el, "exposed", "Still not safe", left < 1e15 ? `About ${count(left)}` : count(left), "guesses needed by our AI. A stronger one might need fewer.");
    if (left > 1000) return show(el, "exposed", "Still not safe", "Not read yet", most < Infinity ? `Our AI would need over ${most.toLocaleString("en-US")} guesses. A stronger one might need fewer.` : "Our AI can't narrow this one down. A stronger one might.");
    const n = count(left), all = everyone(kind), from = all < 1e15 ? `, out of ${count(all)}` : "";
    show(el, "exposed", "Exposed", n === "1" ? "1 guess" : `${n} guesses`, `${n === "1" ? "is" : "are"} likely all our AI needs to find ${/^[aeiou]/.test(KINDS[kind].one) ? "the" : "this"} ${KINDS[kind].one}${from}.`);
  },
  plain: el => show(el, "exposed", "Still not safe", "Not blurred", "What's in this box looks sharp, so anyone can read it."),
  unknown: el => show(el, "exposed", "Still not safe", "No match", "Our AI couldn't check this one. That doesn't make it safe."),
  covered: (el, kind) => show(el, "covered", "Covered", count(everyone(kind)), `possible ${KINDS[kind].many}. The picture rules out none of them.`),
  edges: el => show(el, "exposed", "Not covered yet", "Check the edges", "Something may still show beside the cover."),
};
