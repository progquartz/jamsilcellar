#!/bin/bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${PATH:-}"
DIR="$(cd "$(dirname "$0")" && pwd)"

if ! command -v python3 >/dev/null 2>&1; then
  echo "[CellarNote] python3가 설치되어 있지 않습니다. Python 3.9 이상을 설치해 주세요." >&2
  exit 1
fi

python3 "$DIR/scripts/serve_local.py" --launch
