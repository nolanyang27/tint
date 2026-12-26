#!/bin/sh
# Copy the reader from the core build: code into src/, weights and tables into site/.
set -e
SRC="${1:?usage: tools/sync-core.sh <folder with reader.js>}"
cd "$(dirname "$0")/.."
cp "$SRC/core.js" "$SRC/reader.js" src/core/
for f in reader.onnx formats.json calibration.json; do [ -f "$SRC/$f" ] && cp "$SRC/$f" site/core/ || true; done
