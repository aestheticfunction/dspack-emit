"""Run P0's catalog_schema.py unchanged, with one substitution: jsonschema evaluates `pattern`/`patternProperties`
with the `regex` module instead of `re`, because the 1.0 specification's Extensions key pattern uses \\p{XID_Start},
which Python's `re` cannot parse. Then extra controls for that pattern. Usage: python -I this.py CHECK WORK"""
import copy, json, os, runpy, sys
import regex, jsonschema._keywords as kw, jsonschema._utils as ut
kw.re = ut.re = regex
check, work = sys.argv[1], sys.argv[2]
sys.argv = [check, work]
g = runpy.run_path(check, run_name="__main__")
# Extension-key controls on our own emitted catalog, so the substituted engine is shown to enforce UAX #31.
cat = json.load(open(os.path.join(work, "emitted-shadcn-v3.json")))["catalogs"]["1.0"]
v = g["validator"]
ok = not list(v.iter_errors(cat))
bad = copy.deepcopy(cat); bad["metadata"]["extensions"]["dspack-tokens"] = bad["metadata"]["extensions"].pop("dspack_tokens")
uni = copy.deepcopy(cat); uni["metadata"]["extensions"]["dspack_tökens"] = {}
print(json.dumps({"emitted shadcn-v3 1.0 valid": ok, "extension key 'dspack-tokens' refused": bool(list(v.iter_errors(bad))), "extension key 'dspack_tökens' (UAX31) accepted": not list(v.iter_errors(uni))}))
