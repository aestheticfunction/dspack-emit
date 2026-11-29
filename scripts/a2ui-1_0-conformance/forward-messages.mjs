// DIAGNOSTIC ONLY, never conformance (P1b preview). Composer's emitted 0.9.1 messages are rewritten to 1.0 form by the
// message-level differences dspack-studio's P0 lists, plus the ARIA mapping the P1a catalog records, then validated
// against upstream agent_to_renderer.json with the P1a 1.0 catalog. The rewrite stands in for P1b; it is not P1b.
//   node forward-messages.mjs A2UI_CHECKOUT WORK      (writes WORK/forward-1_0-messages.json)
import { readFileSync, writeFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
const [U, W] = process.argv.slice(2);
const j = (p) => JSON.parse(readFileSync(p, "utf8"));
const base = "https://a2ui.org/specification/v1_0/";
const ARIA = [["aria-label", "label"], ["aria-description", "description"], ["aria-live", "live"], ["aria-hidden", "hidden"]];
// {path} -> {"@path"} (a 1.0 binding; a plain {path} is a literal), call -> @call, checks -> @checks.
const to10 = (n) => Array.isArray(n) ? n.map(to10) : n && typeof n === "object"
  ? Object.fromEntries(Object.entries(n).map(([k, v]) => [k === "path" && typeof v === "string" && Object.keys(n).length === 1 ? "@path" : k === "call" ? "@call" : k === "checks" ? "@checks" : k, to10(v)]))
  : n;
const dump = {};
for (const ref of ["astryx", "shadcn-v3"]) {
  const e = j(`${W}/emitted-${ref}.json`);
  const ajv = new Ajv2020.default({ strict: false, allErrors: true });
  addFormats.default(ajv);
  ajv.addSchema(j(`${U}/specification/v1_0/json/common_types.json`));
  ajv.addSchema({ ...e.catalogs["1.0"], $id: `${base}catalog.json` });
  const v = ajv.compile(j(`${U}/specification/v1_0/json/agent_to_renderer.json`));
  let ok = 0, n = 0, unrewrittenRefused = 0;
  for (const s of e.surfaces.filter((s) => s.messages)) {
    for (const m0 of s.messages) {
      const m = to10({ ...m0, version: "1.0" });
      if (m.createSurface) {
        delete m.createSurface.theme; // removed in 1.0 (createSurface is closed)
        m.createSurface.catalogId = e.catalogs["1.0"].catalogId;
      }
      for (const c of m.updateComponents?.components ?? []) {
        for (const [k, a] of ARIA) if (k in c) { c["@accessibility"] = { ...c["@accessibility"], [a]: c[k] }; delete c[k]; }
      }
      (dump[`${ref} ${s.id}`] ??= []).push(m);
      n++;
      if (v(m)) ok++;
      else console.log(ref, s.id, JSON.stringify(v.errors.slice(0, 2)).slice(0, 300));
      if (!v(m0)) unrewrittenRefused++;
    }
  }
  // Negative control: an unknown property on one component is refused (the envelope closes the component).
  const s = e.surfaces.find((s) => s.messages?.some((m) => m.updateComponents));
  const bad = to10({ ...s.messages.find((m) => m.updateComponents), version: "1.0" });
  bad.updateComponents.components[0].notInCatalog = 1;
  console.log(`${ref}: ${ok}/${n} rewritten messages valid; unrewritten refused ${unrewrittenRefused}/${n}; unknown-property control refused: ${!v(bad)}`);
}
writeFileSync(`${W}/forward-1_0-messages.json`, JSON.stringify(dump));
