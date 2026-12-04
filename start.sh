#!/usr/bin/env sh
# Forge Gym indítása Linuxon / macOS-en
cd "$(dirname "$0")" || exit 1

# Hordozható Node a ./node mappában (ha van)
if [ -x "./node/bin/node" ]; then
  PATH="$(pwd)/node/bin:$PATH"; export PATH
fi

if ! command -v node >/dev/null 2>&1; then
  echo "HIBA: Nem található Node.js. Telepítsd: https://nodejs.org"
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "Függőségek telepítése (csak az első indításkor)..."
  npm install --omit=dev || exit 1
fi

node server.js
