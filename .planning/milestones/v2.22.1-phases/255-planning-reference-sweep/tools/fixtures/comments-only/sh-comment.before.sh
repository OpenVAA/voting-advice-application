#!/usr/bin/env bash
# Wrapper, see phase 12 (D-08).
set -euo pipefail
if [ $# -ge 3 ]; then
  # spike 4 measured this
  echo "three"
fi
