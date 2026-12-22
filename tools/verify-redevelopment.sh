#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
test -s dist/index.html
for suite in tests/*/*.test.ts tools/art/smoke.ts tools/audio/check.ts src/systems/upgrades/check.ts; do
  echo "Running $suite"
  args=()
  if [[ "$suite" == tests/planetgen/planets.test.ts ]]; then args+=(--galaxy); fi
  node --import tsx "$suite" "${args[@]}"
done
