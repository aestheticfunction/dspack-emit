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
# Compare with the current baseline (dspack-studio's baseline.p1a.json), counting the rows changed since the historical
# P0 baseline, which is never rewritten; older studio checkouts have only baseline.json.
if [ -f "$P0/baseline.p1a.json" ]; then
  python3 "$P0/summarize.py" "$W" "$P0/baseline.p1a.json" --history "$P0/baseline.json" || true
else
  python3 "$P0/summarize.py" "$W" "$P0/baseline.json" || true
fi
# Message conformance (P1b): the 1.0 messages this build's emitter writes, against the specification's message schema,
# web_core and a2ui-core, each with controls.
CASES_V1_0="$STUDIO/docs/repositioning/protocol-check/p0/cases/instances.v1_0.json"
[ -f "$CASES_V1_0" ] || CASES_V1_0=""
node "$HERE/messages-v1_0.mjs" "$W" $CASES_V1_0
"$PY" -I "$HERE/messages_v1_0_core.py" "$W" $CASES_V1_0
# Historical P1a diagnostic, never conformance: 0.9.1 messages rewritten to 1.0 form (the stand-in P1b replaced).
(cd "$HERE/../.." && node "$HERE/forward-messages.mjs" "$W/a2ui" "$W")
"$PY" -I "$HERE/core_forward.py" "$W"
