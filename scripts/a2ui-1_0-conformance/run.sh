#!/usr/bin/env bash
# The independent A2UI 1.0 catalog checks, run against THIS checkout's build with dspack-studio's P0 harness.
#
#   bash scripts/a2ui-1_0-conformance/run.sh STUDIO WORK
#
# STUDIO is a dspack-studio checkout (read only: its P0 checks and Composer's two references are used as they are).
# WORK is a P0 work directory prepared by STUDIO/docs/repositioning/protocol-check/p0/setup.sh (pinned upstream,
# validators, venv). The run writes emitted-*.json and result-*.json into WORK; nothing in STUDIO is changed.
set -euo pipefail
STUDIO="$(cd "${1:?usage: run.sh STUDIO WORK}" && pwd)"
W="$(cd "${2:?usage: run.sh STUDIO WORK}" && pwd)"
HERE="$(cd "$(dirname "$0")" && pwd)"
P0="$STUDIO/docs/repositioning/protocol-check/p0"
PY="$W/venv/bin/python"
(cd "$HERE/../.." && npm run -s build)
node "$HERE/emit-composer.mjs" "$STUDIO" "$W"
# Conformance: P0's checks, unchanged. The official catalog schema runs with the `regex` engine (catalog_schema_unicode.py).
(cd "$STUDIO" && "$PY" -I "$HERE/catalog_schema_unicode.py" "$P0/checks/catalog_schema.py" "$W")
for c in spec_runner core_strict dart_lint mcp_transport; do (cd "$STUDIO" && "$PY" -I "$P0/checks/$c.py" "$W"); done
(cd "$STUDIO" && node "$P0/checks/webcore.mjs" "$W")
python3 "$P0/summarize.py" "$W" "$P0/baseline.json" || true
# Diagnostics, never conformance: 1.0-form messages (a stand-in for P1b) with the 1.0 catalogs.
(cd "$HERE/../.." && node "$HERE/forward-messages.mjs" "$W/a2ui" "$W")
"$PY" -I "$HERE/core_forward.py" "$W"
