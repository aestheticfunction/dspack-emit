/**
 * The A2UI 1.0 catalog, discrepancy by discrepancy (dspack-studio docs/repositioning/protocol-check/p0/README.md,
 * "1.0 discrepancies to close"), against the pinned upstream specification (fixtures/a2ui/PIN.md). The 0.9.1 catalog
 * is pinned byte-for-byte in byte-neutral.test.ts; nothing here may move it.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { transformFromJson } from "./transform/index.js";
import { emitCatalogV1_0, fidelityV1_0, COMMON_TYPES_V1_0, ARIA_TO_ACCESSIBILITY } from "./transform/emit-v1_0.js";
import { scaffoldProfile } from "./transform/scaffold.js";
import { loadProfile } from "./transform/profile-load.js";
import { validateCatalog, catalogCompanionSchemas } from "./validate/ajv.js";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { catalogDefinitionV1_0, commonTypesV1_0 } from "./validate/meta/a2ui-v1_0.js";
import type { A2uiCatalog, DspackDoc, Json } from "./types.js";
import type { MappingResult } from "./transform/mapping.js";
import { shadcnProfile } from "./transform/profiles.js";

const read = (rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));
const shadcnDoc = read("../input/shadcn-ui.dspack.json") as DspackDoc;
const astryxDoc = read("../input/astryx.dspack.json") as DspackDoc;
const IDENTIFIER = /^[\p{XID_Start}_][\p{XID_Continue}]*$/u;
const ALLOWED_TOP_LEVEL = ["$schema", "$id", "protocolVersion", "title", "description", "catalogId", "instructions", "metadata", "components", "functions", "$defs"];

const catalogs: Record<string, () => A2uiCatalog> = {
  "shadcn/ui": () => transformFromJson(shadcnDoc, { a2uiVersion: "1.0" }).catalog,
  "Astryx (scaffolded)": () =>
    transformFromJson(astryxDoc, {
      a2uiVersion: "1.0",
      profile: loadProfile(scaffoldProfile(astryxDoc, { catalogIdBase: "https://example.test/catalogs/astryx-scaffold" }).profile),
    }).catalog,
};

function refs(node: unknown, acc: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((n) => refs(n, acc));
  else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      if (k === "$ref" && typeof v === "string") acc.push(v);
      else refs(v, acc);
    }
  }
  return acc;
}

function propertyNames(component: Json): string[] {
  const own = (component.properties ?? {}) as Record<string, unknown>;
  const nested = ((component.allOf ?? []) as Json[]).flatMap((p) => Object.keys((p.properties ?? {}) as object));
  return [...Object.keys(own), ...nested];
}

for (const [name, build] of Object.entries(catalogs)) {
  describe(`A2UI 1.0 catalog: ${name}`, () => {
    const catalog = build();

    it("declares protocolVersion 1.0, and uses only the root keys the specification allows", () => {
      expect(catalog.protocolVersion).toBe("1.0");
      for (const key of Object.keys(catalog)) expect(ALLOWED_TOP_LEVEL).toContain(key);
    });

    it("$defs holds anyComponent and anyFunction only; with no functions, anyFunction admits no call", () => {
      expect(Object.keys(catalog.$defs).sort()).toEqual(["anyComponent", "anyFunction"]);
      expect(catalog.functions).toBeUndefined();
      expect(catalog.$defs.anyFunction).toEqual({ not: {} });
      expect(catalog.$defs.surfaceProperties).toBeUndefined();
      expect(catalog.$defs.theme).toBeUndefined();
    });

    it("references standard types in common_types.json only, and only the listed ones", () => {
      for (const ref of refs(catalog.components)) {
        if (ref.startsWith("#/")) continue;
        const m = /^common_types\.json#\/\$defs\/(.+)$/.exec(ref);
        expect(m, ref).not.toBeNull();
        expect(COMMON_TYPES_V1_0 as readonly string[]).toContain(m![1]);
      }
      expect(refs(catalog).some((r) => r.includes("ComponentCommon"))).toBe(false);
    });

    it("components are flat, closed by the envelope rather than by themselves", () => {
      for (const [cname, c] of Object.entries(catalog.components)) {
        expect(IDENTIFIER.test(cname), cname).toBe(true);
        expect(c.unevaluatedProperties, cname).toBeUndefined();
        for (const part of (c.allOf ?? []) as Json[]) if ("$ref" in part) expect(String(part.$ref), cname).toMatch(/common_types\.json#\/\$defs\/Checkable$/);
        const discriminator = ((c.properties ?? ((c.allOf as Json[]).find((p) => !("$ref" in p)) as Json).properties) as Record<string, Json>).component;
        expect(discriminator, cname).toEqual({ const: cname });
      }
    });

    it("every property name is a UAX #31 identifier", () => {
      for (const [cname, c] of Object.entries(catalog.components)) {
        for (const prop of propertyNames(c)) expect(IDENTIFIER.test(prop), `${cname}.${prop}`).toBe(true);
      }
    });

    it("design tokens are catalog metadata, under a product-prefixed extension", () => {
      const ext = (catalog.metadata as { extensions: Record<string, Json> }).extensions;
      expect(Object.keys(ext)).toEqual(["dspack_tokens"]);
      expect(ext.dspack_tokens.palette).toBeTypeOf("object");
    });

    it("passes gates A1 and A2, the second being the official catalog definition", () => {
      const report = validateCatalog(catalog, "1.0");
      for (const g of report.gates) expect(g.pass, `${g.name}: ${JSON.stringify(g.errors)}`).toBe(true);
    });
  });
}

describe("ARIA properties map onto the envelope's @accessibility", () => {
  // dspack-emit's own shadcn/ui input declares no ARIA-named property; Composer's shadcn/ui v3 contract does (Spinner,
  // Skeleton), and the conformance run over Composer's catalogs covers that real case. Here, a probe with the same
  // shape goes through the same emitter and report.
  const mapping = structuredClone(transformFromJson(shadcnDoc, { a2uiVersion: "0.9.1" }).mapping);
  mapping.components.Spinner = {
    type: "object",
    allOf: [
      { $ref: "#/$defs/ComponentCommon" },
      {
        type: "object",
        properties: {
          component: { const: "Spinner" },
          className: { type: "string" },
          "aria-label": { type: "string", default: "Loading" },
          "aria-hidden": { type: "boolean" },
        },
        required: ["component"],
      },
    ],
    unevaluatedProperties: false,
  };
  mapping.componentOrder = [...mapping.componentOrder, "Spinner"];
  mapping.fidelity = [
    ...mapping.fidelity,
    { source: "components.spinner.props.aria-label", target: "components.Spinner.properties.aria-label", class: "maps-cleanly", note: "Property mapped onto the A2UI property." },
  ];
  const catalog = emitCatalogV1_0(mapping, shadcnProfile, "https://example.test/v1_0/catalog.json");
  const spinner = (catalog.components as Record<string, Json>).Spinner;

  it("the component no longer declares aria-* properties; the mapping is recorded on the component", () => {
    expect(Object.keys(spinner.properties as object).sort()).toEqual(["className", "component"]);
    expect(spinner.metadata).toEqual({
      extensions: {
        dspack_accessibility: {
          properties: {
            "aria-label": { carriedBy: "@accessibility.label", schema: { type: "string", default: "Loading" } },
            "aria-hidden": { carriedBy: "@accessibility.hidden", schema: { type: "boolean" } },
          },
        },
      },
    });
    expect(validateCatalog(catalog, "1.0").gates.every((g) => g.pass)).toBe(true);
  });

  it("an instance carries the accessible name in @accessibility, and the old property name is refused", () => {
    const instance = (props: Record<string, unknown>) => ({ messages: [{ updateComponents: { components: [{ id: "spin", component: "Spinner", ...props }] } }] });
    const gate = (props: Record<string, unknown>) => validateCatalog(catalog, "1.0", instance(props)).gates.find((g) => g.name === "instance")!.pass;
    expect(gate({ "@accessibility": { label: "Loading results", hidden: false } })).toBe(true);
    expect(gate({ "aria-label": "Loading results" })).toBe(false);
  });

  it("the mapping covers exactly the four AccessibilityAttributes of common_types.json", () => {
    const attributes = Object.keys(((commonTypesV1_0.$defs as Record<string, Json>).AccessibilityAttributes.properties ?? {}) as object).sort();
    expect([...new Set(Object.values(ARIA_TO_ACCESSIBILITY))].sort()).toEqual(attributes);
  });

  it("the 1.0 report says where each ARIA property goes, and nothing points at surfaceProperties", () => {
    const entries = fidelityV1_0(mapping);
    expect(entries.find((e) => e.source === "components.spinner.props.aria-label")?.target).toBe("components.Spinner instance @accessibility.label");
    expect(entries.some((e) => /surfaceProperties|theme\./.test(e.target))).toBe(false);
  });
});

describe("the 1.0 emitter refuses what 1.0 cannot represent", () => {
  const base = () => transformFromJson(shadcnDoc, { a2uiVersion: "0.9.1" }).mapping;
  const withComponent = (schema: Json): MappingResult => {
    const m = structuredClone(base());
    m.components.Probe = schema;
    m.componentOrder = [...m.componentOrder, "Probe"];
    return m;
  };
  const emit = (m: MappingResult) => () => emitCatalogV1_0(m, shadcnProfile, "https://example.test/v1_0/catalog.json");

  it("a property name that is not an identifier and has no mapping", () => {
    expect(emit(withComponent({ type: "object", allOf: [{ $ref: "#/$defs/ComponentCommon" }, { type: "object", properties: { component: { const: "Probe" }, "data-x": { type: "string" } } }] })))
      .toThrow(/Probe\.data-x: not a UAX #31 identifier/);
  });

  it("a required ARIA property, which the optional @accessibility cannot carry", () => {
    expect(emit(withComponent({ type: "object", allOf: [{ type: "object", properties: { component: { const: "Probe" }, "aria-label": { type: "string" } }, required: ["component", "aria-label"] }] })))
      .toThrow(/required ARIA property/);
  });

  it("a reference to a definition common_types.json does not offer", () => {
    expect(emit(withComponent({ type: "object", allOf: [{ type: "object", properties: { component: { const: "Probe" }, x: { $ref: "#/$defs/Theme" } } }] })))
      .toThrow(/#\/\$defs\/Theme' has no A2UI 1.0 counterpart/);
  });

  it("the reserved component name Surface", () => {
    const m = structuredClone(base());
    m.components.Surface = m.components[m.componentOrder[0]!]!;
    m.componentOrder = [...m.componentOrder, "Surface"];
    expect(emit(m)).toThrow(/reserved/);
  });
});

describe("gate A2 for 1.0 is the official catalog definition: controls", () => {
  const good = () => structuredClone(catalogs["shadcn/ui"]!()) as Json;
  const shape = (c: Json) => validateCatalog(c as unknown as A2uiCatalog, "1.0").gates.find((g) => g.name === "catalog-shape")!;

  it("positive control: upstream's own pinned 1.0 basic catalog passes", () => {
    const basic = read("../fixtures/a2ui/basic-catalog.v1_0.json") as Json;
    // dspack's invariants require a description; upstream's basic catalog has one.
    expect(shape(basic).pass, JSON.stringify(shape(basic).errors)).toBe(true);
  });

  const negatives: Record<string, (c: Json) => void> = {
    "anyFunction missing": (c) => delete (c.$defs as Json).anyFunction,
    "surfaceProperties present": (c) => ((c.$defs as Json).surfaceProperties = { type: "object" }),
    "a component wrapped in ComponentCommon": (c) => {
      const comps = c.components as Record<string, Json>;
      comps.Badge = { type: "object", allOf: [{ $ref: "common_types.json#/$defs/ComponentCommon" }, comps.Badge] };
    },
    "protocolVersion missing": (c) => delete c.protocolVersion,
    "a function in the 0.9 shape": (c) => {
      c.functions = { f: { description: "x", returnType: "boolean" } };
    },
    "an unknown root key": (c) => (c.theme = {}),
  };
  for (const [label, mutate] of Object.entries(negatives)) {
    it(`negative control: ${label} fails`, () => {
      const c = good();
      mutate(c);
      expect(shape(c).pass).toBe(false);
    });
  }
});

describe("vendored 1.0 schema mirrors", () => {
  it("the catalog definition mirror equals fixtures/a2ui/catalog_definition.v1_0.json", () => {
    expect(catalogDefinitionV1_0).toStrictEqual(read("../fixtures/a2ui/catalog_definition.v1_0.json"));
  });
  it("the common_types mirror equals fixtures/a2ui/common_types.v1_0.json", () => {
    expect(commonTypesV1_0).toStrictEqual(read("../fixtures/a2ui/common_types.v1_0.json"));
  });
});

describe("catalogCompanionSchemas: what a consumer registers beside a catalog it compiles itself", () => {
  const compile = (catalog: A2uiCatalog, companions: Json[]) => {
    const ajv = new (Ajv2020 as unknown as new (o: object) => { addSchema(s: Json): void; compile(s: Json): unknown })({ strict: false });
    (addFormats as unknown as (a: unknown) => void)(ajv);
    for (const c of companions) ajv.addSchema(c);
    ajv.addSchema(catalog as unknown as Json);
    // As a consumer does: compile what instances are checked against (ajv resolves references lazily).
    return () => ajv.compile({ $ref: `${catalog.$id}#/$defs/anyComponent` } as Json);
  };

  it("a 0.9.1 catalog is self-contained: no companions", () => {
    expect(catalogCompanionSchemas(transformFromJson(shadcnDoc, { a2uiVersion: "0.9.1" }).catalog)).toEqual([]);
  });

  it("a 1.0 catalog needs the pinned common_types beside it, and compiles with it but not without it", () => {
    const catalog = catalogs["shadcn/ui"]!();
    const companions = catalogCompanionSchemas(catalog);
    expect(companions.map((c) => c.$id)).toEqual([new URL("common_types.json", catalog.$id).href]);
    expect(compile(catalog, [])).toThrow(/common_types\.json/);
    expect(compile(catalog, companions)).not.toThrow();
  });
});
