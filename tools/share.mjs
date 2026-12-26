// Draws site/share-1.png, the picture that shows when someone shares the link. Start the site first.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)("playwright");
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce", bypassCSP: true });
await page.goto(process.argv[2] ?? "http://localhost:8123");
await page.waitForFunction(() => document.querySelector("#try-verdict").innerText.includes("exactly"));
await page.addStyleTag({ content: `
  .bar nav, footer, .controls, .stamp, .address p { display: none !important; }
  main { padding: 0 44px !important; } .envelope { padding: 40px 56px !important; min-height: 0 !important; }
  .bar { padding: 22px 48px !important; } .brand { font-size: 40px !important; }
  .address h1 { font-size: 66px !important; } .window { height: 190px !important; } .reading { height: 84px !important; }` });
await page.setViewportSize({ width: 1201, height: 630 }); await page.waitForTimeout(500);
await page.screenshot({ path: fileURLToPath(new URL("../site/share-1.png", import.meta.url)), clip: { x: 0, y: 0, width: 1200, height: 630 } });
await browser.close();
