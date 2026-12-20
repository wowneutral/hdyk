#!/bin/bash
# Double click to run the explorable on your own computer.
cd "$(dirname "$0")"
if ! command -v npm >/dev/null 2>&1; then
  echo "This needs Node.js. Get it from https://nodejs.org, then double click this file again."
  read -n 1 -s -r -p "Press any key to close."
  exit 1
fi
[ -d node_modules ] || npm install
npm run dev -- --open
