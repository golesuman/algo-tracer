#!/usr/bin/env bash
# Serve Algo Tracer locally (no build step, no dependencies).
#   ./serve.sh          -> http://127.0.0.1:8080/
#   ./serve.sh 9000     -> http://127.0.0.1:9000/
set -euo pipefail

PORT="${1:-8080}"
cd "$(dirname "$0")"

echo "Algo Tracer is available at http://127.0.0.1:${PORT}/  (Ctrl+C to stop)"
exec python3 -m http.server "${PORT}" --bind 127.0.0.1
