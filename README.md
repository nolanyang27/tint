# Blur Isn't Hiding: the site

    npm install
    npm start        builds src/ into site/ and serves it at http://localhost:8123
    npm test         end-to-end checks (start the site first)

- `site/config.json` holds the name, default secret and strength, slider range, tool marks, cover and results. Change numbers there, not in code.
- `src/core/`, `site/core/` come from the model build: `tools/sync-core.sh <folder>`.
- `site/thousand.json` is recorded by `node tools/thousand.mjs http://localhost:8123`. Record it again after new weights.

## Why there is no unblur tool here

The AI reads a secret back only when the visitor typed that secret into the page. For an uploaded picture it answers with a count and nothing else: the worker that runs the network never sends text to the page, and the built files export nothing to call. We left out a script, a command line and an API on purpose, because this project exists to get people to stop trusting blur, not to read other people's.

The network's weights are public, as they must be to run in your browser. Someone with the right skills could write their own decoder around them, just as they could train a network from published research. That is one more reason to use a solid cover.
