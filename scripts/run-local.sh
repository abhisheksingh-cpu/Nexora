#!/usr/bin/env bash
# One server serves both the exported frontend and API. No Docker required.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
PYTHON="${PYTHON:-python3}"
if [ ! -x .venv/bin/python ]; then "$PYTHON" -m venv .venv; fi
.venv/bin/python -m pip install -r backend/requirements-week2.txt
.venv/bin/python -m playwright install chromium
(cd frontend && npm ci && NEXT_EXPORT=1 NEXT_PUBLIC_API_URL=same-origin npm run build)
export STATIC_DIR="$ROOT/frontend/out" DATA_DIR="${DATA_DIR:-$ROOT/.local-data}"
mkdir -p "$DATA_DIR"
export DATABASE_URL="${DATABASE_URL:-sqlite+aiosqlite:///$DATA_DIR/nexora.db}"
PORT="${PORT:-7860}"
MODE="${1:-demo}"
if [ "$MODE" = demo ]; then
  export DEMO_MODE=true LLM_CASSETTE_MODE=replay USE_VISION=false ALLOW_PRIVATE_URLS=true
  export DEMO_SITE_DIR="$ROOT/demo-site" DEMO_BASE_URL="http://127.0.0.1:$PORT/demo-shop/"
  export LLM_CASSETTE_PATH="$ROOT/deploy/cassette.json"
elif [ "$MODE" = live ]; then
  : "${GEMINI_API_KEY:?Export GEMINI_API_KEY for live mode}"
  : "${API_KEY:?Export a separate random API_KEY for local API authentication}"
  export DEMO_MODE=false LLM_PROVIDER=gemini LLM_CASSETTE_PATH="" ALLOW_PRIVATE_URLS=false
  export REQUIRE_APPROVAL=true
else
  echo "Usage: $0 [demo|live]" >&2; exit 2
fi
export MAX_CONCURRENT_RUNS="${MAX_CONCURRENT_RUNS:-1}" QUEUED_V1_DISPATCH_ENABLED=true
export RATE_LIMIT_PER_MINUTE="${RATE_LIMIT_PER_MINUTE:-10}"
cd backend
exec "$ROOT/.venv/bin/python" -m uvicorn app.main:create_app --factory --host "${HOST:-127.0.0.1}" --port "$PORT"
