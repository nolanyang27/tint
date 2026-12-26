// What a typed secret looks like, how to say it, and made-up ones to try.
const CHARSET = " 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,-_@()+/#:&'!?$%*=";
export const KINDS = {
  phone:   { label: "Phone number",  one: "phone number",  many: "phone numbers" },
  card:    { label: "Card number",   one: "card number",   many: "card numbers" },
  code:    { label: "One-time code", one: "code",          many: "codes" },
  email:   { label: "Email address", one: "email address", many: "email addresses" },
  name:    { label: "Name",          one: "name",          many: "names" },
  address: { label: "Street address",one: "address",       many: "addresses" },
  any:     { label: "Anything else", one: "text",          many: "texts" },
};
const ORDER = ["phone", "card", "code", "email", "address", "name"];
let formats;
export async function loadKinds() { formats = await (await fetch(new URL("../core/formats.json", import.meta.url))).json(); }
export const supported = text => [...text].every(c => CHARSET.includes(c));

function fits(text, { edges, accept }) {
  let now = new Set([0]);
  for (const ch of text) {
    const c = CHARSET.indexOf(ch), then = new Set();
    for (let k = 0; k < edges.length; k += 3) if (edges[k + 1] === c && now.has(edges[k])) then.add(edges[k + 2]);
    if (!then.size) return false;
    now = then;
  }
  return accept.some(q => now.has(q));
}
export const guessKind = text => (formats && ORDER.find(k => fits(text, formats[k]))) ?? "any";

const pick = a => a[Math.floor(Math.random() * a.length)];
const digits = n => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join("");
const FIRST = ["Mara", "Tobin", "Elena", "Jonas", "Priya", "Oscar", "Wendy", "Hugo"], LAST = ["Ellison", "Fairley", "Novak", "Brandt", "Castel", "Whitlow", "Ogden", "Marsh"];
const luhn = s => [...s].reverse().reduce((t, d, i) => { d = d * (1 + i % 2); return t + (d > 9 ? d - 9 : d); }, 0) % 10 === 0;
const MAKE = {
  // 555-01xx numbers are reserved for fiction. Card numbers always fail the check digit.
  phone: () => `(${pick([212, 312, 415, 503, 617, 720])}) 555-01${digits(2)}`,
  card: () => { let s; do s = "4" + digits(15); while (luhn(s)); return s.replace(/(.{4})(?=.)/g, "$1 "); },
  code: () => pick([() => `${digits(3)} ${digits(3)}`, () => Array.from({ length: 9 }, (_, i) => i === 4 ? "-" : pick([..."ABCDEFGHJKLMNPQRSTUVWXYZ23456789"])).join("")])(),
  email: () => `${pick(FIRST)}.${pick(LAST)}@example.com`.toLowerCase(),
  name: () => `${pick(FIRST)} ${pick(LAST)}`,
};
export const makeUp = not => { const k = pick(Object.keys(MAKE).filter(k => k !== not)); return MAKE[k](); };
// Every secret of this kind at every length, so the number itself doesn't give a length away.
export const everyone = kind => kind === "phone" ? 1e10 : kind === "card" ? 1e16
  : formats ? formats[kind].totalByLength.slice(0, 37).reduce((a, b) => a + Number(b), 0) : Infinity;
