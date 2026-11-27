#!/usr/bin/env sh
# Williams Refrigeration landing pages - local preview server (macOS / Linux)
cd "$(dirname "$0")"
PORT=8765
echo "Open http://localhost:$PORT/  (Ctrl+C to stop)"
if command -v python3 >/dev/null 2>&1; then python3 -m http.server $PORT
elif command -v python >/dev/null 2>&1; then python -m http.server $PORT
else npx --yes http-server -p $PORT -c-1
fi
