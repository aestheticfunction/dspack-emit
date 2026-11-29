/**
 * The A2UI 1.0 catalog, built from the same mapping result as 0.9.1. Only the differences the 1.0 specification
 * requires live here, each against the pinned upstream (fixtures/a2ui/PIN.md; specification/v1_0/docs/a2ui_protocol.md,
 * "Catalog Schema Rules and Conventions"):
 *
 *  - `protocolVersion: "1.0"` (required for catalogs targeting 1.0 and beyond).
 *  - Standard types are referenced as `common_types.json#/$defs/<Type>`, never copied into the catalog, and only the
 *    types the specification lists may be referenced (rule 3). The 0.9.1 catalog inlines its own copies; 1.0 must not.
 *  - Components are flat. `ComponentCommon` is composed by the envelope (agent_to_renderer.json `Component`), so it is
 *    not wrapped in per component, and the envelope, not the component, is where `unevaluatedProperties: false` holds
 *    (rule 5). A trait such as `Checkable` stays, as in upstream's basic catalog.
 *  - `$defs` holds `anyComponent`, `anyFunction` and leaf definitions only (rules 1 and 2). With no functions declared,
 *    `anyFunction` is `{"not": {}}`, which matches no call: the form upstream's own function-less 1.0 catalog uses
 *    (catalogs/vegachart/v1/catalog.json).
 *  - Functions are call-validation schemas: `properties["@call"].const`, optional `args`, `returnType` (rule 6). As with
 *    components, the envelope (`FunctionCall`, composing `FunctionCommon`) closes the object, not the function schema.
 *  - There is no `surfaceProperties`. Design tokens are catalog-level metadata, `metadata.extensions.dspack_tokens`
 *    (rule 7; extension names are UAX #31 identifiers with a product prefix).
 *  - Every component, function and property name is a UAX #31 identifier. A design-system property whose name is an
 *    ARIA attribute maps onto the envelope's `@accessibility` instead of being renamed, so the catalog never declares a
 *    second channel for the same accessible name ("Catalog-Agnostic Accessibility Requirements").
 *
 * Anything this module cannot represent faithfully is refused with a stated reason rather than emitted approximately.
 */
import type { A2uiCatalog, FidelityEntry, Json } from "../types.js";
import type { MappingResult } from "./mapping.js";
import type { Profile } from "./profiles.js";

/** The standard types a 1.0 catalog may reference in common_types.json (rule 3), in the specification's order. */
export const COMMON_TYPES_V1_0 = [
  "ComponentId",
  "Child",
  "ChildList",
  "DynamicString",
  "DynamicNumber",
  "DynamicBoolean",
  "DynamicStringList",
  "DynamicValue",
  "AccessibilityAttributes",
  "CheckRule",
  "Checkable",
  "Action",
  "DataBinding",
  "FunctionCall",
] as const;
const COMMON = new Set<string>(COMMON_TYPES_V1_0);

/**
 * Design-system properties named after an ARIA attribute, and the `@accessibility` attribute that carries the same
 * meaning on a 1.0 component instance (common_types.json AccessibilityAttributes: label, description, live, hidden).
 */
export const ARIA_TO_ACCESSIBILITY: Readonly<Record<string, "label" | "description" | "live" | "hidden">> = {
  "aria-label": "label",
  "aria-description": "description",
  "aria-live": "live",
  "aria-hidden": "hidden",
};

/**
 * The component-level extension that records a profile property the 1.0 envelope carries under another name:
 * `{ properties: { checks: { carriedBy: "@checks", schema: <the property's own schema> } } }`. In 0.9.1 the Checkable
 * trait's property and a profile's structural `checks` coincide; in 1.0 the trait's property is `@checks`, so a
 * structural `checks` on a Checkable component is that list, not a second one.
 */
export const ENVELOPE_EXTENSION = "dspack_envelope";

/** The catalog-level extension that carries the design tokens (a product-prefixed UAX #31 name). */
export const TOKEN_EXTENSION = "dspack_tokens";
/**
 * The component-level extension that records which design-system properties the envelope now carries:
 * `{ properties: { "<aria-name>": { carriedBy: "@accessibility.<attribute>", schema: <the property's own schema> } } }`.
 */
export const ACCESSIBILITY_EXTENSION = "dspack_accessibility";

/** UAX #31 (`^[\p{XID_Start}_][\p{XID_Continue}]*$`), the rule for every catalog entity name in 1.0. */
const IDENTIFIER = /^[\p{XID_Start}_][\p{XID_Continue}]*$/u;

class V1Refusal extends Error {}

/** Re-target a schema's standard-type references at common_types.json; refuse any other #/$defs reference. */
function retarget(node: Json, at: string): Json {
  if (Array.isArray(node)) return node.map((n, i) => retarget(n as Json, `${at}/${i}`)) as unknown as Json;
  if (!node || typeof node !== "object") return node;
  const out: Json = {};
  for (const [k, v] of Object.entries(node)) {
    if (k === "$ref" && typeof v === "string" && v.startsWith("#/$defs/")) {
      const type = v.slice("#/$defs/".length);
      if (!COMMON.has(type)) {
        throw new V1Refusal(`${at}: '${v}' has no A2UI 1.0 counterpart in common_types.json (allowed: ${COMMON_TYPES_V1_0.join(", ")})`);
      }
      out[k] = `common_types.json#/$defs/${type}`;
    } else {
      out[k] = retarget(v as Json, `${at}/${k}`);
    }
  }
  return out;
}

function component(name: string, emitted: Json): Json {
  const parts = (emitted.allOf ?? []) as Json[];
  const own = parts.find((p) => !("$ref" in p));
  if (!own) throw new V1Refusal(`components.${name}: no component schema to emit`);
  const traits = parts
    .filter((p) => "$ref" in p)
    .map((p) => String(p.$ref).slice("#/$defs/".length))
    .filter((t) => t !== "ComponentCommon"); // composed by the envelope (rule 5)

  const schema = retarget(own, `components.${name}`);
  const properties = (schema.properties ?? {}) as Record<string, Json>;
  const required = ((schema.required ?? []) as string[]).slice();
  const carried: Record<string, Json> = {};
  const envelope: Record<string, Json> = {};
  if (properties.checks !== undefined) {
    if (!traits.includes("Checkable")) {
      throw new V1Refusal(`components.${name}.checks: a check list without the Checkable trait has no A2UI 1.0 counterpart (1.0 carries checks as the trait's @checks)`);
    }
    if (required.includes("checks")) {
      throw new V1Refusal(`components.${name}.checks: a required check list cannot move to the trait's optional @checks`);
    }
    envelope.checks = { carriedBy: "@checks", schema: properties.checks };
    delete properties.checks;
  }
  for (const prop of Object.keys(properties)) {
    const attribute = ARIA_TO_ACCESSIBILITY[prop];
    if (attribute) {
      if (required.includes(prop)) {
        throw new V1Refusal(`components.${name}.${prop}: a required ARIA property cannot move to the optional @accessibility.${attribute}`);
      }
      // The design system's own guidance for the property (its description, a default such as "Loading", its source)
      // stays in the catalog beside the mapping, so an agent reading the 1.0 catalog still learns when and how to set it.
      carried[prop] = { carriedBy: `@accessibility.${attribute}`, schema: properties[prop]! };
      delete properties[prop];
    } else if (!IDENTIFIER.test(prop)) {
      throw new V1Refusal(`components.${name}.${prop}: not a UAX #31 identifier, and no 1.0 mapping is defined for it`);
    }
  }
  const flat: Json = { ...schema, properties };
  const extensions: Json = {};
  if (Object.keys(carried).length > 0) extensions[ACCESSIBILITY_EXTENSION] = { properties: carried };
  if (Object.keys(envelope).length > 0) extensions[ENVELOPE_EXTENSION] = { properties: envelope };
  if (Object.keys(extensions).length > 0) flat.metadata = { extensions };
  if (traits.length === 0) return flat;
  // A trait keeps upstream's basic-catalog form: { type, allOf: [trait, component] }.
  const { metadata, ...body } = flat;
  return {
    type: "object",
    allOf: [...traits.map((t) => ({ $ref: retarget({ $ref: `#/$defs/${t}` } as Json, `components.${name}`).$ref })), body],
    ...(metadata ? { metadata } : {}),
  } as Json;
}

function functions(profile: Profile): { section?: Record<string, Json>; anyFunction: Json } {
  const declared = profile.functions;
  const names = declared ? Object.keys(declared).sort() : [];
  if (names.length === 0) return { anyFunction: { not: {} } };
  const section: Record<string, Json> = {};
  for (const name of names) {
    if (!IDENTIFIER.test(name)) throw new V1Refusal(`functions.${name}: not a UAX #31 identifier`);
    const fn = declared![name];
    const args = fn.args ? retarget(fn.args as Json, `functions.${name}.args`) : undefined;
    const requiresArgs = Array.isArray((fn.args as { required?: unknown } | undefined)?.required) && ((fn.args as { required: unknown[] }).required.length > 0);
    section[name] = {
      type: "object",
      description: fn.description,
      returnType: fn.returns,
      properties: { "@call": { const: name }, ...(args ? { args } : {}) },
      required: requiresArgs ? ["@call", "args"] : ["@call"],
      // No unevaluatedProperties here: the FunctionCall envelope (common_types.json) composes FunctionCommon with this
      // schema and closes the object itself, as upstream's basic catalog relies on.
    } as Json;
  }
  return { section, anyFunction: { oneOf: names.map((n) => ({ $ref: `#/functions/${n}` })) } as Json };
}

/** The 1.0 catalog. Throws, with the reason, when the mapping holds something 1.0 cannot represent. */
export function emitCatalogV1_0(result: MappingResult, profile: Profile, id: string): A2uiCatalog {
  try {
    const components: Record<string, Json> = {};
    for (const name of result.componentOrder) {
      if (!IDENTIFIER.test(name)) throw new V1Refusal(`components.${name}: not a UAX #31 identifier`);
      if (name === "Surface") throw new V1Refusal("components.Surface: the name is reserved by the protocol");
      components[name] = component(name, result.components[name] as Json);
    }
    const fns = functions(profile);
    const tokens: Json = {
      ...(result.primaryColorHex ? { primaryColor: { value: result.primaryColorHex, source: result.primaryColorSource } } : {}),
      palette: (result.tokenExtension as Json)["x-dspack-tokens"] ?? {},
    };
    return {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      $id: id,
      protocolVersion: "1.0",
      title: profile.catalogTitle,
      description: profile.catalogDescription,
      catalogId: id,
      ...(profile.instructions !== undefined ? { instructions: profile.instructions } : {}),
      metadata: { extensions: { [TOKEN_EXTENSION]: tokens } },
      components,
      ...(fns.section ? { functions: fns.section } : {}),
      $defs: {
        anyComponent: {
          oneOf: result.componentOrder.map((n) => ({ $ref: `#/components/${n}` })),
          discriminator: { propertyName: "component" },
        },
        anyFunction: fns.anyFunction,
      },
    } as unknown as A2uiCatalog;
  } catch (e) {
    if (e instanceof V1Refusal) throw new Error(`A2UI 1.0 catalog refused: ${e.message}`);
    throw e;
  }
}

/** The mapping's fidelity entries as they read for the 1.0 catalog: where tokens and ARIA properties actually go. */
export function fidelityV1_0(result: MappingResult): FidelityEntry[] {
  const out: FidelityEntry[] = [];
  for (const f of result.fidelity) {
    if (/theme|surfaceProperties/.test(f.target)) {
      out.push({ ...f, target: `metadata.extensions.${TOKEN_EXTENSION}`, note: f.note.replace(/theme\.primaryColor's #rrggbb pattern/, "the token extension's primaryColor").replace("(additionalProperties allows it)", "(a catalog-level metadata extension)") });
      continue;
    }
    const aria = /^components\.([^.]+)\.properties\.(.+)$/.exec(f.target);
    if (aria && aria[2] === "checks") {
      out.push({ ...f, target: `components.${aria[1]} instance @checks`, note: `${f.note} In A2UI 1.0 the Checkable trait's @checks carries it (metadata.extensions.${ENVELOPE_EXTENSION}).` });
      continue;
    }
    if (aria && ARIA_TO_ACCESSIBILITY[aria[2]!]) {
      out.push({
        ...f,
        target: `components.${aria[1]} instance @accessibility.${ARIA_TO_ACCESSIBILITY[aria[2]!]}`,
        class: "synthesis-defaults",
        note: `In A2UI 1.0 the envelope's @accessibility.${ARIA_TO_ACCESSIBILITY[aria[2]!]} carries '${aria[2]}' (an ARIA attribute name is not a UAX #31 identifier). The catalog keeps the mapping and the property's own guidance in metadata.extensions.${ACCESSIBILITY_EXTENSION}.`,
      });
      continue;
    }
    out.push(f);
  }
  return out;
}
