// The 1.0 messages the production emitter writes (emit-composer.mjs, "surfaces_1.0"), against two independent
// JavaScript processors, each with its own controls:
//   - the specification's message schema (agent_to_renderer.json, ajv, as upstream's spec runner uses it), with each
//     reference's own 1.0 catalog standing at the schema's catalog.json;
//   - @a2ui/web_core's MessageProcessor under STRICT_VALIDATION, protocol 1.0.
//   node messages-v1_0.mjs WORK [CASES_V1_0]   -> prints a summary, writes WORK/result-messages-v1_0.json
// CASES_V1_0 (optional): a consumer's governed instances in 1.0 ({cases:[{id, messages}]}, e.g. dspack-studio's
// docs/repositioning/protocol-check/p0/cases/instances.v1_0.json), checked against the Astryx 1.0 catalog.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const [W, CASES] = process.argv.slice(2);
const require = createRequire(`${W}/npm/package.json`);
const Ajv2020 = require("ajv/dist/2020").default;
const addFormats = require("ajv-formats");
const wc = require("@a2ui/web_core");
const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const spec = `${W}/a2ui/specification/v1_0/json`;
const out = { controls: [], results: [] };
const control = (name, expected, ok) => out.controls.push({ name, expected: expected ? "valid" : "invalid", trustworthy: ok === expected });
const add = (subject, validator, ok, detail = "") => out.results.push({ subject, validator, outcome: ok ? "pass" : "fail", detail: String(detail).slice(0, 300) });

function schemaValidator(catalog) {
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats(ajv);
  ajv.addSchema(read(`${spec}/common_types.json`));
  ajv.addSchema({ ...catalog, $id: "https://a2ui.org/specification/v1_0/catalog.json" });
  return ajv.compile(read(`${spec}/agent_to_renderer.json`));
}
function webcore(catalog, messages) {
  const cat = wc.Catalog.fromJson(catalog, "1.0");
  const mp = new wc.MessageProcessor([cat], () => {}, { validationConfig: wc.STRICT_VALIDATION, version: "1.0" });
  try { return mp.processMessagesWithErrors(structuredClone(messages)) ?? []; } catch (e) { return [{ thrown: String(e.message ?? e) }]; }
}
const both = (catalog, messages) => { const v = schemaValidator(catalog); return { schema: messages.every((m) => v(m)), webcore: webcore(catalog, messages).length === 0 }; };

// Controls on upstream's own basic v1 catalog.
const basic = read(`${W}/a2ui/catalogs/basic/v1/catalog.json`);
const good = [{ version: "1.0", createSurface: { surfaceId: "c", catalogId: basic.catalogId } }, { version: "1.0", updateComponents: { surfaceId: "c", components: [{ id: "root", component: "Text", text: { "@path": "/name" } }] } }];
const variants = {
  "a 0.9 binding": (m) => { m[1].updateComponents.components[0].text = { path: "/name" }; },
  "an unknown property": (m) => { m[1].updateComponents.components[0].notAProperty = 1; },
  "a 0.9 envelope": (m) => { m[0].version = m[1].version = "v0.9"; },
  "a theme on createSurface": (m) => { m[0].createSurface.theme = {}; },
};
let r = both(basic, good);
control("upstream basic v1, minimal 1.0 surface: schema", true, r.schema);
control("upstream basic v1, minimal 1.0 surface: web_core", true, r.webcore);
// web_core 0.16.1 accepts a 0.9 `{path}` binding in a 1.0 message on purpose ("Either '@path' or 'path' must be
// provided"): a backward-compatibility leniency. It is recorded as a limitation, not a control: the binding form is
// enforced by the specification's schema, never by web_core's pass.
const WEBCORE_LENIENT = new Set(["a 0.9 binding", "a theme on createSurface"]);
for (const [label, f] of Object.entries(variants)) {
  const m = structuredClone(good); f(m); r = both(basic, m);
  control(`basic v1 with ${label}: schema`, false, r.schema);
  if (!WEBCORE_LENIENT.has(label)) control(`basic v1 with ${label}: web_core`, false, r.webcore);
  else if (label === "a 0.9 binding") out.limitations = { "web_core accepts a 0.9 {path} binding in 1.0": r.webcore };
}

for (const ref of ["astryx", "shadcn-v3"]) {
  const e = read(`${W}/emitted-${ref}.json`);
  const catalog = e.catalogs["1.0"];
  const validate = schemaValidator(catalog);
  for (const s of e["surfaces_1.0"] ?? []) {
    if (s.refused) { out.results.push({ subject: `${ref} ${s.id}`, validator: "emitter", outcome: "refused", detail: s.refused }); continue; }
    const bad = s.messages.filter((m) => !validate(m));
    add(`${ref} ${s.id}`, "agent_to_renderer.json (ajv)", bad.length === 0, bad.length ? JSON.stringify(validate.errors?.slice(0, 2)) : "");
    const errs = webcore(catalog, s.messages);
    add(`${ref} ${s.id}`, "web_core strict 1.0", errs.length === 0, errs.map((x) => x.thrown ?? x.error?.message).join(" | "));
  }
  // Negative controls on this reference's own emitted messages.
  const first = (e["surfaces_1.0"] ?? []).find((s) => s.messages);
  if (first) {
    for (const [label, f] of Object.entries(variants)) {
      if (label === "a theme on createSurface") continue;
      const m = structuredClone(first.messages);
      const comps = m.find((x) => x.updateComponents).updateComponents.components;
      if (label === "a 0.9 binding") { const c = comps.find((x) => Object.values(x).some((v) => typeof v === "string") && x.component !== undefined); const k = Object.keys(c).find((k) => !["id", "component"].includes(k) && typeof c[k] === "string"); c[k] = { path: "/x" }; }
      else if (label === "an unknown property") comps[0].notAProperty = 1;
      else f(m);
      control(`${ref} emitted messages with ${label}: schema`, false, m.every((x) => validate(x)));
      if (!WEBCORE_LENIENT.has(label)) control(`${ref} emitted messages with ${label}: web_core`, false, webcore(catalog, m).length === 0);
    }
  }
}
if (CASES) {
  const catalog = read(`${W}/emitted-astryx.json`).catalogs["1.0"];
  const validate = schemaValidator(catalog);
  for (const c of read(CASES).cases) {
    const bad = c.messages.filter((m) => !validate(m));
    add(`case ${c.id}`, "agent_to_renderer.json (ajv)", bad.length === 0, bad.length ? JSON.stringify(validate.errors?.slice(0, 2)) : "");
    const errs = webcore(catalog, c.messages);
    add(`case ${c.id}`, "web_core strict 1.0", errs.length === 0, errs.map((x) => x.thrown ?? x.error?.message).join(" | "));
  }
}
writeFileSync(`${W}/result-messages-v1_0.json`, JSON.stringify(out, null, 1));
const tally = (v) => { const rows = out.results.filter((x) => x.validator === v); return `${rows.filter((x) => x.outcome === "pass").length}/${rows.length}`; };
console.log(`messages-v1_0: controls ${out.controls.every((c) => c.trustworthy) ? "ok" : "NOT TRUSTWORTHY"} (${out.controls.length}); agent_to_renderer ${tally("agent_to_renderer.json (ajv)")}; web_core ${tally("web_core strict 1.0")}; refused by the emitter ${out.results.filter((x) => x.outcome === "refused").length}`);
for (const c of out.controls.filter((c) => !c.trustworthy)) console.log("  UNTRUSTWORTHY CONTROL", c.name);
console.log("  limitation:", JSON.stringify(out.limitations));
for (const x of out.results.filter((x) => x.outcome === "fail")) console.log("  FAIL", x.subject, x.validator, x.detail.slice(0, 200));
