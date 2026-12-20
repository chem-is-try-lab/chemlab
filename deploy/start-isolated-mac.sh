#!/usr/bin/env bash
set -euo pipefail

# Hardened production launcher for Luminous Chem Lab on Mac mini.
# Supports Podman / Docker (recommended read-only container isolation so macOS files cannot be touched).

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DATA_DIR="${CHEMLAB_DATA_DIR:-$HOME/ChemLabProdData}"
MCQ_DIR="${MCQ_BANK_DIR:-/Users/kw/KW_PROCOWORK/CHEM LAB/Chemistry MCQ Cropped}"
ENV_FILE="${CHEMLAB_ENV_FILE:-$DATA_DIR/chemlab.env}"

mkdir -p "$DATA_DIR"
chmod 700 "$DATA_DIR"

if [ ! -f "$DATA_DIR/questions.json" ]; then
  echo "ERROR: Place your production concept question bank at: $DATA_DIR/questions.json"
  exit 1
fi

if [ ! -f "$ENV_FILE" ]; then
  EDGE_SECRET="$(openssl rand -hex 32)"
  cat > "$ENV_FILE" <<EOF
EDGE_GATE_SECRET=$EDGE_SECRET
DEMO_FAST_FORWARD=0
EXAM_DATE=2027-04-20
EOF
  chmod 600 "$ENV_FILE"
  echo "Created $ENV_FILE with a fresh 256-bit EDGE_GATE_SECRET."
  echo "Copy EDGE_GATE_SECRET into your Cloudflare Worker secret named EDGE_SECRET."
fi

# Prefer Podman or Docker for strict read-only container isolation
RUNTIME=""
if command -v podman >/dev/null 2>&1; then
  RUNTIME="podman"
elif command -v docker >/dev/null 2>&1; then
  RUNTIME="docker"
fi

if [ -n "$RUNTIME" ]; then
  echo "Building isolated read-only container with $RUNTIME..."
  "$RUNTIME" build -t chemlab:prod -f "$PROJECT_DIR/deploy/Dockerfile" "$PROJECT_DIR"
  "$RUNTIME" rm -f chemlab-prod >/dev/null 2>&1 || true
  exec "$RUNTIME" run --name chemlab-prod \
    --restart unless-stopped \
    --read-only \
    --tmpfs /tmp:rw,noexec,nosuid,size=64m \
    --cap-drop=ALL \
    --security-opt=no-new-privileges:true \
    -p 127.0.0.1:3100:3100 \
    --env-file "$ENV_FILE" \
    -v "$DATA_DIR:/data:rw" \
    -v "$MCQ_DIR:/mcq:ro" \
    chemlab:prod
else
  echo "Container runtime (podman/docker) not found — running directly on 127.0.0.1:3100."
  echo "For strongest Mac file isolation, run this under a dedicated standard macOS user 'chemlab'."
  set -a
  source "$ENV_FILE"
  set +a
  export NODE_ENV=production
  export HOST=127.0.0.1
  export PORT=3100
  export DB_PATH="$DATA_DIR/class.sqlite"
  export QUESTION_DB_PATH="$DATA_DIR/questions.json"
  export MCQ_BANK_DIR="$MCQ_DIR"
  exec /Applications/Node24/bin/node "$PROJECT_DIR/server/main.js"
fi
