# Blur Isn't Hiding: the site

Plain files, no build step.

    npm start        serves site/ at http://localhost:8123
    npm install      only needed for the checks
    npm test         eight end-to-end checks (start the site first)

- `site/config.json` holds the name, default secret and strength, slider range, tool marks, cover and results. Change numbers there, not in code.
- `site/core/` comes from the model build: `tools/sync-core.sh <folder>`.
- `site/thousand.json` is recorded by `node tools/thousand.mjs http://localhost:8123`. Record it again after new weights.
