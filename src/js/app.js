import { ask } from "./engine.js";
import { loadKinds } from "./kinds.js";
import { startTry } from "./try.js";
import { startPicture } from "./picture.js";
import { startHow } from "./how.js";

const config = await fetch("config.json").then(r => r.json()).catch(() => {
  document.getElementById("try-verdict").textContent = "This page didn't load all the way. Check your connection and refresh.";
});

document.querySelector("[data-name]").textContent = config.name;
if (config.repo) Object.assign(document.getElementById("source"), { href: config.repo, hidden: false });

const recorded = fetch("thousand.json").then(r => r.ok ? r.json() : null).catch(() => null);
const ready = (async () => {
  await Promise.all([loadKinds(), recorded]);
  await ask("boot", { fonts: config.fonts });
})();

const screens = { try: startTry(config, ready), picture: null, how: null };
const starters = { picture: () => startPicture(config, ready), how: () => startHow(config, ready, recorded) };

const title = document.title;
function show() {
  const id = location.hash.slice(1) in screens ? location.hash.slice(1) : "try";
  for (const v of document.querySelectorAll("[data-view]")) v.hidden = v.id !== id;
  for (const a of document.querySelectorAll("nav a")) a.hash === "#" + id ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  screens[id] ??= starters[id]();
  screens[id]?.shown?.();
  document.title = document.querySelector(`#${id} [data-title]`)?.dataset.title ?? title;
  scrollTo(0, 0);
}
addEventListener("hashchange", () => { show(); document.querySelector("[data-view]:not([hidden]) h1").focus({ preventScroll: true }); });
show();

// A live count, so visitors can see that nothing leaves. The browser's network panel shows the same.
ready.then(() => {
  const since = performance.now(), line = document.getElementById("requests");
  const mine = () => performance.getEntriesByType("resource").filter(e => e.startTime > since).length;
  setInterval(async () => {
    const n = mine() + await ask("requests");
    line.textContent = n ? `${n} ${n === 1 ? "file" : "files"} fetched from this site since our AI loaded. Nothing you typed was sent.` : "Nothing has left your device: 0 network requests since our AI loaded.";
  }, 1500);
}).catch(() => {});
