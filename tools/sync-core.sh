#!/bin/sh
# Copy the reader and its weights from the core build into the site.
set -e
SRC="${1:?usage: tools/sync-core.sh <folder with reader.js>}"
cd "$(dirname "$0")/.."
for f in core.js reader.js reader.onnx formats.json calibration.json; do
  [ -f "$SRC/$f" ] && cp "$SRC/$f" site/core/ || true
done
