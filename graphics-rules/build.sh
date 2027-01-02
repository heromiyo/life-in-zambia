#!/bin/sh
# Tests the rules and builds the small program the game loads. Needs Blood 0.0.30 (see README, "Rules: test and build").
set -e
cd "$(dirname "$0")"
blood test
blood build --target wasm32-unknown-unknown --emit cdylib --release --opt z --lto full -o ../play/engine/graphics/graphics-rules.wasm
chmod 644 ../play/engine/graphics/graphics-rules.wasm
