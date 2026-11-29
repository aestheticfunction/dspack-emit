"""Diagnostic only, never conformance (P1b preview): a2ui-core (STRICT) processes the 1.0-form Composer messages
forward-messages.mjs wrote, with the P1a 1.0 catalogs. Usage: python -I core_forward.py WORK

Limitation recorded, not worked around: a2ui-core checks a 1.0 component against its own schema only, and 1.0
component schemas are open (the envelope closes them), so an unknown property is not refused even with upstream's
basic v1 catalog. The negative controls here are a type mismatch and an unknown component instead."""
import copy, json, os, sys
from a2ui.core.catalog import Catalog
from a2ui.core.processing import MessageProcessor, MessageProcessorOptions
from a2ui.core.validation import STRICT_VALIDATION
work = sys.argv[1]
def run(cat, msgs):
    try:
        MessageProcessor([cat], options=MessageProcessorOptions(validation_config=STRICT_VALIDATION)).process_messages(copy.deepcopy(msgs)); return True, ""
    except Exception as e: return False, f"{type(e).__name__}: {' '.join(str(e).split())[:300]}"
basic = json.load(open(os.path.join(work, "a2ui", "catalogs", "basic", "v1", "catalog.json")))
bc = Catalog.from_json(basic, protocol_version="1.0")
good = [{"version": "1.0", "createSurface": {"surfaceId": "c", "catalogId": basic["catalogId"]}}, {"version": "1.0", "updateComponents": {"surfaceId": "c", "components": [{"id": "root", "component": "Text", "text": "Hi"}]}}]
bad = copy.deepcopy(good); bad[1]["updateComponents"]["components"][0]["notAProperty"] = 1
wrong = copy.deepcopy(good); wrong[1]["updateComponents"]["components"][0]["text"] = 5
print("control basic v1 valid:", run(bc, good)[0], "| type-mismatch refused:", not run(bc, wrong)[0], "| (limitation) unknown property refused:", not run(bc, bad)[0])
fwd = json.load(open(os.path.join(work, "forward-1_0-messages.json")))
for ref in ("astryx", "shadcn-v3"):
    doc = json.load(open(os.path.join(work, f"emitted-{ref}.json")))["catalogs"]["1.0"]
    cat = Catalog.from_json(doc, protocol_version="1.0")
    ok = 0; keys = [k for k in fwd if k.startswith(ref + " ")]
    for k in keys:
        p, d = run(cat, fwd[k]); ok += p
        if not p: print(" ", k, d)
    neg = copy.deepcopy(fwd[keys[0]]); [c.__setitem__("component", "NotInCatalog") for m in neg if "updateComponents" in m for c in m["updateComponents"]["components"][:1]]
    print(f"{ref}: {ok}/{len(keys)} surfaces processed strictly; unknown-component control refused: {not run(cat, neg)[0]}")
