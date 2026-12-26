// Bundles src/ into two files that export nothing, so the page offers no reader to call from outside.
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
const root = p => fileURLToPath(new URL("../" + p, import.meta.url));
await build({
  entryPoints: [root("src/js/app.js"), root("src/js/worker.js")], outdir: root("site/js"),
  bundle: true, format: "esm", target: "es2022", minify: true, legalComments: "none", external: ["../ort/ort.wasm.min.mjs"],
});
