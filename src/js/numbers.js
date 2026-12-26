// Turns a count of candidates into words people can read.
const WORDS = [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"], [1e3, "thousand"]];
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
export function count(n) {
  if (!isFinite(n)) return "all";
  if (n < 1.5) return "1";
  if (n < 100) return String(Math.round(n));
  if (n < 1000) return String(Math.round(n / 10) * 10);
  if (n >= 1e15) return "10" + [...String(Math.round(Math.log10(n)))].map(d => SUP[d]).join("");
  for (const [v, w] of WORDS) if (n >= v * 0.9995) { const x = n / v; return `${x < 9.95 ? +x.toFixed(1) : Math.round(x)} ${w}`; }
}
export const about = n => (n < 1.5 ? "1" : `about ${count(n)}`);
// How full the meter is, by orders of magnitude: 0 is one secret left, 1 is all of them.
export const fill = (left, total) => left >= total ? 1 : Math.max(0, Math.log10(Math.max(1, left)) / Math.log10(total));
