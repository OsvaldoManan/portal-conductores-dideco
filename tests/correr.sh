#!/bin/sh
# Ejecuta las pruebas de la lógica pura con JavaScriptCore de macOS.
cd "$(dirname "$0")/.." || exit 1
tmp="${TMPDIR:-/tmp}/portal-dideco-pruebas.js"
cat apps-script/Logica.gs tests/logica.test.js > "$tmp"
resultado=$(osascript -l JavaScript "$tmp" 2>&1)
echo "$resultado"
echo "$resultado" | tail -1 | grep -q '^OK$'
