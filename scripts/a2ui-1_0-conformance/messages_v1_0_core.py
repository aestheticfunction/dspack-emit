"""The 1.0 messages the production emitter writes (emit-composer.mjs, "surfaces_1.0"), processed by Python a2ui-core
under STRICT_VALIDATION with each reference's own 1.0 catalog.

Limitation, recorded not worked around: a2ui-core checks a 1.0 component against its own (open) schema, so it does
not refuse an unknown property; its pass is never taken as envelope validation (messages-v1_0.mjs's schema and
web_core checks do that). Its controls are therefore a type mismatch and an unknown component.

    python -I messages_v1_0_core.py WORK [CASES_V1_0]
"""
import copy, json, os, sys
from a2ui.core.catalog import Catalog
from a2ui.core.processing import MessageProcessor, MessageProcessorOptions
from a2ui.core.validation import STRICT_VALIDATION

work = sys.argv[1]


def run(cat, msgs):
    try:
        MessageProcessor([cat], options=MessageProcessorOptions(validation_config=STRICT_VALIDATION)).process_messages(copy.deepcopy(msgs))
        return True, ""
    except Exception as e:
        return False, f"{type(e).__name__}: {' '.join(str(e).split())[:300]}"


controls, rows = [], []
basic = json.load(open(os.path.join(work, "a2ui", "catalogs", "basic", "v1", "catalog.json")))
bc = Catalog.from_json(basic, protocol_version="1.0")
good = [{"version": "1.0", "createSurface": {"surfaceId": "c", "catalogId": basic["catalogId"]}}, {"version": "1.0", "updateComponents": {"surfaceId": "c", "components": [{"id": "root", "component": "Text", "text": {"@path": "/name"}}]}}]
wrong = copy.deepcopy(good); wrong[1]["updateComponents"]["components"][0]["text"] = 5
unknown = copy.deepcopy(good); unknown[1]["updateComponents"]["components"][0]["component"] = "NotInCatalog"
controls += [("basic v1 minimal 1.0 surface", True, run(bc, good)[0]), ("basic v1 type mismatch", False, run(bc, wrong)[0]), ("basic v1 unknown component", False, run(bc, unknown)[0])]
extra = copy.deepcopy(good); extra[1]["updateComponents"]["components"][0]["notAProperty"] = 1
limitation = run(bc, extra)[0]

for ref in ("astryx", "shadcn-v3"):
    e = json.load(open(os.path.join(work, f"emitted-{ref}.json")))
    cat = Catalog.from_json(e["catalogs"]["1.0"], protocol_version="1.0")
    for s in e.get("surfaces_1.0", []):
        if "refused" in s:
            continue
        ok, detail = run(cat, s["messages"])
        rows.append((f"{ref} {s['id']}", ok, detail))
    first = next((s for s in e.get("surfaces_1.0", []) if "messages" in s), None)
    if first:
        neg = copy.deepcopy(first["messages"])
        for m in neg:
            if "updateComponents" in m:
                m["updateComponents"]["components"][0]["component"] = "NotInCatalog"
        controls.append((f"{ref} emitted messages with an unknown component", False, run(cat, neg)[0]))

if len(sys.argv) > 2:
    cat = Catalog.from_json(json.load(open(os.path.join(work, "emitted-astryx.json")))["catalogs"]["1.0"], protocol_version="1.0")
    for c in json.load(open(sys.argv[2]))["cases"]:
        ok, detail = run(cat, c["messages"])
        rows.append((f"case {c['id']}", ok, detail))

trust = all(ok == exp for _, exp, ok in controls)
json.dump({"controls": [{"name": n, "expected": "valid" if exp else "invalid", "trustworthy": ok == exp} for n, exp, ok in controls],
           "results": [{"subject": s, "outcome": "pass" if ok else "fail", "detail": d} for s, ok, d in rows],
           "limitation_unknown_property_accepted": limitation}, open(os.path.join(work, "result-messages-v1_0-core.json"), "w"), indent=1)
print(f"messages-v1_0-core: controls {'ok' if trust else 'NOT TRUSTWORTHY'} ({len(controls)}); a2ui-core strict {sum(ok for _, ok, _ in rows)}/{len(rows)}; limitation (unknown property accepted): {limitation}")
for s, ok, d in rows:
    if not ok:
        print("  FAIL", s, d[:200])
