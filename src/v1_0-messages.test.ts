/**
 * P1b: A2UI 1.0 message emission. One engine builds the instances; the requested protocol version decides how
 * they are written (targets/a2ui/dialect.ts). Every requirement is checked against the pinned specification: the
 * emitted messages are validated against the official agent_to_renderer.json (fixtures/a2ui/PIN.md) with the 1.0
 * catalog generated in the same run, and against this package's own gate A3.
 *
 * 0.9.1 is the default and is byte-identical: its per-example digests are pinned in byte-neutral.test.ts, and here
 * the default and an explicit "0.9.1" are shown to be the same output.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { createHash } from "node:crypto";
import { emitSurface, EmitSurfaceError } from "./targets/a2ui/surface.js";
import { a2uiDialect, a2uiVersionOfEnvelope, A2UI_MESSAGE_VERSIONS } from "./targets/a2ui/dialect.js";
import { transformFromJson } from "./transform/index.js";
import { emitCatalogV1_0 } from "./transform/emit-v1_0.js";
import { validateCatalog } from "./validate/ajv.js";
import { shadcnProfile } from "./transform/profiles.js";
import { loadProfile } from "./transform/profile-load.js";
import { scaffoldProfile } from "./transform/scaffold.js";
import type { A2uiCatalog, DspackDoc, DspackSurface, Json } from "./types.js";
import { profileDoc as functionsProfileDoc } from "./test-fixtures/functions-profile.js";

const read = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
const shadcnDoc = read("../input/shadcn-ui.dspack.json") as DspackDoc;
const astryxDoc = read("../input/astryx.dspack.json") as DspackDoc;
const deleteAccount = read("../surface/delete-account.dsurface.json") as DspackSurface;
const deleteProject = read("../surface/delete-project.dsurface.json") as DspackSurface;
const examples = (shadcnDoc as unknown as { examples: Array<{ id: string; surface: DspackSurface }> }).examples;
const commonTypes = read("../fixtures/a2ui/common_types.v1_0.json") as Json;
const agentToRenderer = read("../fixtures/a2ui/agent_to_renderer.v1_0.json") as Json;
const digest = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);

/** The official 1.0 message validator, with a 1.0 catalog standing where the schema's catalog.json reference points. */
function officialValidator(catalog: A2uiCatalog) {
  const ajv = new (Ajv2020 as unknown as new (o: object) => { addSchema(s: Json): void; compile(s: Json): ((x: unknown) => boolean) & { errors?: unknown[] } })({ strict: false, allErrors: true });
  (addFormats as unknown as (a: unknown) => void)(ajv);
  ajv.addSchema(commonTypes);
  ajv.addSchema({ ...(catalog as unknown as Json), $id: "https://a2ui.org/specification/v1_0/catalog.json" });
  return ajv.compile(agentToRenderer);
}

const shadcn1_0 = transformFromJson(shadcnDoc, { a2uiVersion: "1.0" }).catalog;
const official = officialValidator(shadcn1_0);
const surfaces: Array<[string, DspackSurface]> = [...examples.map((e) => [e.id, e.surface] as [string, DspackSurface]), ["delete-account", deleteAccount]];

describe("emitSurface: the protocol version", () => {
  it("defaults to 0.9.1, and an explicit 0.9.1 is the same output", () => {
    for (const [, s] of surfaces) expect(emitSurface(s, shadcnDoc, { a2uiVersion: "0.9.1" })).toEqual(emitSurface(s, shadcnDoc));
  });

  it("refuses an unsupported version, naming the supported ones", () => {
    for (const v of ["0.9", "v0.9", "1", "2.0", "", null]) {
      expect(() => emitSurface(deleteAccount, shadcnDoc, { a2uiVersion: v as never })).toThrow(EmitSurfaceError);
      expect(() => emitSurface(deleteAccount, shadcnDoc, { a2uiVersion: v as never })).toThrow(/unsupported A2UI message version .*supported: 0\.9\.1, 1\.0/);
    }
  });
});

describe("1.0 messages, against the pinned specification", () => {
  for (const [id, s] of surfaces) {
    describe(id, () => {
      const v1 = emitSurface(s, shadcnDoc, { a2uiVersion: "1.0" });
      const v09 = emitSurface(s, shadcnDoc);

      it("every message is valid under the official agent_to_renderer.json with the 1.0 catalog", () => {
        for (const m of v1.messages) expect(official(m), JSON.stringify(official.errors?.slice(0, 3))).toBe(true);
      });

      it("and under this package's gate A3 for 1.0", () => {
        const report = validateCatalog(shadcn1_0, "1.0", { messages: v1.messages });
        expect(report.gates.find((g) => g.name === "instance")!.pass).toBe(true);
      });

      it("envelope 1.0, the 1.0 catalog, no theme; the agent's name in surface metadata", () => {
        expect(v1.messages.map((m) => m.version)).toEqual(["1.0", "1.0"]);
        const create = v1.messages[0]!.createSurface as Json;
        expect(create.catalogId).toBe(`${shadcnProfile.catalogIdBase}/v1_0/catalog.json`);
        expect(create.theme).toBeUndefined();
        expect(create.metadata).toEqual({ extensions: { dspack_surface: { agentDisplayName: (v09.messages[0]!.createSurface as Json).theme.agentDisplayName } } });
      });

      it("the same instances as 0.9.1, written for 1.0 (no surface content decided by the version)", () => {
        expect((v1.messages[1]!.updateComponents as Json).components).toEqual((v09.messages[1]!.updateComponents as Json).components);
        expect(v1.warnings).toEqual(v09.warnings);
      });

      it("the 0.9.1 messages are refused by the 1.0 schema (control)", () => {
        expect(v09.messages.every((m) => official(m))).toBe(false);
      });
    });
  }

  it("1.0 goldens: per-surface digests (separate from the 0.9.1 pins, which do not move)", () => {
    const pins = Object.fromEntries(surfaces.map(([id, s]) => {
      const r = emitSurface(s, shadcnDoc, { a2uiVersion: "1.0" });
      return [id, { messages: digest(r.messages), warnings: digest(r.warnings), fidelity: digest(r.fidelity) }];
    }));
    expect(pins).toMatchSnapshot();
  });

  it("1.0 golden: delete-account, readable (surface/delete-account.v1_0.surface.json)", () => {
    expect({ messages: emitSurface(deleteAccount, shadcnDoc, { a2uiVersion: "1.0" }).messages }).toEqual(read("../surface/delete-account.v1_0.surface.json"));
  });

  it("the scaffolded Astryx profile: every worked example is valid 1.0 under the official schema", () => {
    const profile = loadProfile(scaffoldProfile(astryxDoc, { catalogIdBase: "https://example.test/catalogs/astryx-scaffold" }).profile);
    const catalog = transformFromJson(astryxDoc, { a2uiVersion: "1.0", profile }).catalog;
    const validate = officialValidator(catalog);
    let n = 0;
    for (const e of [...((astryxDoc as unknown as { examples?: Array<{ surface: DspackSurface }> }).examples ?? []), { surface: deleteProject }]) {
      let r;
      try {
        r = emitSurface(e.surface, astryxDoc, { profile, a2uiVersion: "1.0" });
      } catch {
        continue; // a refusal is the same in both versions (the instances are version-independent)
      }
      for (const m of r.messages) expect(validate(m), JSON.stringify(validate.errors?.slice(0, 2))).toBe(true);
      n++;
    }
    expect(n).toBeGreaterThan(0);
  });
});

describe("1.0 negative controls: the official schema and gate A3 refuse", () => {
  const ok = emitSurface(deleteAccount, shadcnDoc, { a2uiVersion: "1.0" }).messages;
  const mutate = (f: (m: Json[]) => void) => { const m = structuredClone(ok); f(m); return m; };
  const comps = (m: Json[]) => (m[1]!.updateComponents as Json).components as Json[];
  const cases: Array<[string, Json[], "createSurface" | "updateComponents"]> = [
    ["a 0.9 version field", mutate((m) => { m[0]!.version = "v0.9"; }), "createSurface"],
    ["a theme on createSurface", mutate((m) => { (m[0]!.createSurface as Json).theme = { primaryColor: "#000000" }; }), "createSurface"],
    ["a 0.9 {path} binding", mutate((m) => { const c = comps(m).find((x) => typeof x.text === "string" || typeof x.title === "string")!; c[typeof c.text === "string" ? "text" : "title"] = { path: "/account/name" }; }), "updateComponents"],
    ["a property the catalog does not declare", mutate((m) => { comps(m)[0]!.onClick = "alert(1)"; }), "updateComponents"],
    ["an ARIA property left on the instance", mutate((m) => { comps(m)[0]!["aria-label"] = "Account"; }), "updateComponents"],
    ["an unknown @accessibility attribute", mutate((m) => { comps(m)[0]!["@accessibility"] = { role: "button" }; }), "updateComponents"],
  ];
  for (const [label, messages, which] of cases) {
    it(label, () => {
      const index = which === "createSurface" ? 0 : 1;
      expect(official(messages[index])).toBe(false);
      if (which === "updateComponents") expect(validateCatalog(shadcn1_0, "1.0", { messages }).gates.find((g) => g.name === "instance")!.pass).toBe(false);
    });
  }

  it("and accept a 1.0 binding where a dynamic string is declared (positive control)", () => {
    const messages = mutate((m) => { const c = comps(m).find((x) => typeof x.text === "string" || typeof x.title === "string")!; c[typeof c.text === "string" ? "text" : "title"] = { "@path": "/account/name" }; });
    expect(official(messages[1])).toBe(true);
    expect(validateCatalog(shadcn1_0, "1.0", { messages }).gates.find((g) => g.name === "instance")!.pass).toBe(true);
  });
});

describe("ARIA properties move onto @accessibility; no accessible name is added", () => {
  // dspack-emit's own shadcn/ui input declares no ARIA-named property; the real case is shadcn/ui v3's Spinner and
  // Skeleton (checked against Composer's real contract by the consumer suites and the conformance harness). Here,
  // an instance that carries them goes through the same 1.0 writer.
  const mapping = structuredClone(transformFromJson(shadcnDoc, { a2uiVersion: "0.9.1" }).mapping);
  mapping.components.Spinner = {
    type: "object",
    allOf: [{ $ref: "#/$defs/ComponentCommon" }, { type: "object", properties: { component: { const: "Spinner" }, "aria-label": { type: "string" }, "aria-hidden": { type: "boolean" }, label: { type: "string" } }, required: ["component"] }],
    unevaluatedProperties: false,
  };
  mapping.componentOrder = [...mapping.componentOrder, "Spinner"];
  const catalog = emitCatalogV1_0(mapping, shadcnProfile, "https://example.test/v1_0/catalog.json");

  it("the dialect maps exactly the four ARIA properties the catalog maps, and only in 1.0", () => {
    const d10 = a2uiDialect("1.0"), d09 = a2uiDialect("0.9.1");
    expect(["aria-label", "aria-description", "aria-live", "aria-hidden", "aria-busy", "role", "label"].map((p) => d10.accessibilityAttribute(p))).toEqual(["label", "description", "live", "hidden", undefined, undefined, undefined]);
    expect(d09.accessibilityAttribute("aria-label")).toBeUndefined();
  });

  it("a mapped instance validates as 1.0; the unmapped form is refused", () => {
    const instance = (props: Json) => ({ messages: [{ version: "1.0", updateComponents: { surfaceId: "s", components: [{ id: "spin", component: "Spinner", ...props }] } }] });
    const gate = (props: Json) => validateCatalog(catalog, "1.0", instance(props)).gates.find((g) => g.name === "instance")!.pass;
    expect(gate({ "@accessibility": { label: "Loading orders", hidden: false } })).toBe(true);
    expect(gate({ "aria-label": "Loading orders" })).toBe(false);
  });
});

describe("the dialect", () => {
  it("writes each form the pinned specification names", () => {
    const d09 = a2uiDialect("0.9.1"), d10 = a2uiDialect("1.0");
    expect([d09.envelope, d10.envelope]).toEqual(["v0.9", "1.0"]);
    expect([d09.binding("/a"), d10.binding("/a")]).toEqual([{ path: "/a" }, { "@path": "/a" }]);
    expect([d09.call("email", { value: d09.binding("/e") }), d10.call("email", { value: d10.binding("/e") })]).toEqual([
      { call: "email", args: { value: { path: "/e" } } },
      { "@call": "email", args: { value: { "@path": "/e" } } },
    ]);
    expect([d09.checksKey, d10.checksKey]).toEqual(["checks", "@checks"]);
    expect(d10.check(d10.call("required", { value: d10.binding("/e") }))).toEqual({ condition: { "@call": "required", args: { value: { "@path": "/e" } } } });
    expect(() => d09.check(d09.binding("/ok"))).toThrow(/requires a message/);
    expect(d09.check(d09.binding("/ok"), "Required")).toEqual({ condition: { path: "/ok" }, message: "Required" });
  });

  it("reads a binding only in its own version's form", () => {
    const d09 = a2uiDialect("0.9.1"), d10 = a2uiDialect("1.0");
    expect([d09.bindingPath({ path: "/a" }), d09.bindingPath({ "@path": "/a" }), d10.bindingPath({ "@path": "/a" }), d10.bindingPath({ path: "/a" })]).toEqual(["/a", undefined, "/a", undefined]);
    expect(d10.bindingPath({ "@path": "/a", extra: 1 })).toBeUndefined();
  });

  it("names each envelope's catalog version, and refuses others", () => {
    expect(A2UI_MESSAGE_VERSIONS.map((v) => a2uiVersionOfEnvelope(a2uiDialect(v).envelope))).toEqual(["0.9.1", "1.0"]);
    expect(a2uiVersionOfEnvelope("v0.8")).toBeUndefined();
    expect(() => a2uiDialect("0.8")).toThrow(/unsupported A2UI message version/);
  });

  it("a 1.0 check and call validate against the official common types (Checkable, FunctionCall envelope)", () => {
    // Composer and dspack-gen attach checks with the dialect; this is the shape the specification gives them.
    const d10 = a2uiDialect("1.0");
    const ajv = new (Ajv2020 as unknown as new (o: object) => { addSchema(s: Json): void; compile(s: Json): (x: unknown) => boolean })({ strict: false });
    ajv.addSchema(commonTypes);
    ajv.addSchema({ ...(shadcn1_0 as unknown as Json), $id: "https://a2ui.org/specification/v1_0/catalog.json" });
    const checkable = ajv.compile({ $ref: "https://a2ui.org/specification/v1_0/common_types.json#/$defs/Checkable" });
    expect(checkable({ [d10.checksKey]: [d10.check(d10.binding("/form/valid"), "Fill in every field")] })).toBe(true);
    expect(checkable({ [d10.checksKey]: [{ condition: { path: "/form/valid" } }] })).toBe(false);
    // A call to a function this catalog does not declare is refused by the envelope (anyFunction is {"not": {}}).
    expect(checkable({ [d10.checksKey]: [d10.check(d10.call("required", { value: d10.binding("/e") }))] })).toBe(false);
  });
});

describe("functions and checks: authored rules are written in each version's form", () => {
  const profile = loadProfile(functionsProfileDoc());
  const catalog = transformFromJson(shadcnDoc, { a2uiVersion: "1.0", profile }).catalog;
  const validate = officialValidator(catalog);
  const field = (checks: unknown[]): DspackSurface => ({
    dspackSurface: "0.1",
    system: shadcnDoc.name,
    intent: "data-collection",
    root: { component: "input", text: "Email", props: { checks } },
  } as unknown as DspackSurface);
  // Authored in the dspack surface's own (0.9.1) spelling.
  const rules = [
    { condition: { call: "checkRequired" }, message: "Required." },
    { condition: { call: "matchesRegexp", args: { pattern: "^.+@.+$" }, returnType: "boolean" }, message: "Enter an email address." },
    { condition: { path: "/form/emailOk" }, message: "Check the address." },
  ];

  it("the 1.0 catalog carries the profile's checks as the trait's @checks, recorded in metadata", () => {
    const tf = (catalog.components as Record<string, Json>).TextField;
    const body = (tf.allOf as Json[]).find((p) => !("$ref" in p))!;
    expect(Object.keys(body.properties as Json)).not.toContain("checks");
    expect((tf.metadata as Json).extensions.dspack_envelope.properties.checks.carriedBy).toBe("@checks");
  });

  it("0.9.1 keeps the authored rules as they are", () => {
    const r = emitSurface(field(rules), shadcnDoc, { profile });
    const c = (r.messages[1]!.updateComponents as Json).components[0];
    expect(c.checks).toEqual(rules);
    expect(validateCatalog(transformFromJson(shadcnDoc, { a2uiVersion: "0.9.1", profile }).catalog, "0.9.1", { messages: r.messages }).pass).toBe(true);
  });

  it("1.0 writes @checks with @call and @path, drops returnType from the call, and is valid under the official schema", () => {
    const r = emitSurface(field(rules), shadcnDoc, { profile, a2uiVersion: "1.0" });
    const c = (r.messages[1]!.updateComponents as Json).components[0];
    expect(c.checks).toBeUndefined();
    expect(c["@checks"]).toEqual([
      { condition: { "@call": "checkRequired" }, message: "Required." },
      { condition: { "@call": "matchesRegexp", args: { pattern: "^.+@.+$" } }, message: "Enter an email address." },
      { condition: { "@path": "/form/emailOk" }, message: "Check the address." },
    ]);
    for (const m of r.messages) expect(validate(m), JSON.stringify(validate.errors?.slice(0, 3))).toBe(true);
    expect(validateCatalog(catalog, "1.0", { messages: r.messages }).pass).toBe(true);
    expect(r.fidelity.some((f) => f.destination === "@checks" && f.kind === "moved")).toBe(true);
  });

  it("an undeclared function, a declared one without its required args, or args a function does not take, is refused at 1.0 (official schema and gate A3)", () => {
    for (const bad of [
      [{ condition: { call: "checkVibes" }, message: "x" }],
      [{ condition: { call: "matchesRegexp" }, message: "x" }],
      [{ condition: { call: "checkRequired", args: { value: { path: "/form/email" } } }, message: "x" }],
    ]) {
      const r = emitSurface(field(bad), shadcnDoc, { profile, a2uiVersion: "1.0" });
      expect(validate(r.messages[1])).toBe(false);
      expect(validateCatalog(catalog, "1.0", { messages: r.messages }).pass).toBe(false);
    }
  });

  it("a check list on a component without the Checkable trait is refused by the 1.0 catalog, with the reason", () => {
    const doc = functionsProfileDoc() as Json;
    const comp = (doc.components as Json[])[0]!;
    comp.commons = ["ComponentCommon"];
    expect(() => transformFromJson(shadcnDoc, { a2uiVersion: "1.0", profile: loadProfile(doc) })).toThrow(/checks: a check list without the Checkable trait has no A2UI 1.0 counterpart/);
    // 0.9.1 is unchanged by this rule.
    expect(() => transformFromJson(shadcnDoc, { a2uiVersion: "0.9.1", profile: loadProfile(doc) })).not.toThrow();
  });
});
