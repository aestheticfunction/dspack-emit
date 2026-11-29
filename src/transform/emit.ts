/**
 * Versioned catalog emitter. This module writes the A2UI 0.9.1 catalog, whose
 * `$defs.theme` shape is copied from the checked-in fixture
 * (fixtures/a2ui/basic-catalog.v0_9_1.json); the resolved design tokens ride
 * along as a documented extension (`additionalProperties: true` permits it).
 * The A2UI 1.0 catalog follows different rules and is built from the same
 * mapping result by emit-v1_0.ts.
 */
import type { A2uiCatalog, A2uiVersion, Json } from "../types.js";
import { INLINED_DEFS } from "./inline-defs.js";
import type { MappingResult } from "./mapping.js";
import type { Profile } from "./profiles.js";
import { emitCatalogV1_0 } from "./emit-v1_0.js";

/**
 * The catalog's function surface, from the profile's declared FunctionPlans:
 * a documentation section, the name enum for FunctionCall.call, and the
 * per-function anyFunction branches that validate each call's args shape.
 * Definitions are declarative schemas — implementations live in renderers,
 * exactly as A2UI intends; nothing executable exists here.
 */
function buildFunctions(profile: Profile): {
  section: Record<string, Json>;
  names: string[];
  anyFunction: Json;
} | null {
  const declared = profile.functions;
  if (!declared || Object.keys(declared).length === 0) return null;
  const names = Object.keys(declared).sort();
  const section: Record<string, Json> = {};
  const branches: Json[] = [];
  for (const name of names) {
    const fn = declared[name];
    section[name] = {
      description: fn.description,
      returnType: fn.returns,
      ...(fn.args ? { args: fn.args as Json } : {}),
    } as Json;
    const requiredArgs =
      fn.args && Array.isArray((fn.args as { required?: unknown }).required) &&
      ((fn.args as { required: unknown[] }).required.length > 0);
    branches.push({
      type: "object",
      properties: {
        call: { const: name },
        ...(fn.args ? { args: fn.args as Json } : { args: { type: "object", maxProperties: 0 } }),
        returnType: { const: fn.returns },
      },
      // A function whose declared args carry required params cannot be called
      // without them — the args object itself becomes required.
      required: requiredArgs ? ["call", "args"] : ["call"],
    } as Json);
  }
  return { section, names, anyFunction: { oneOf: branches } as Json };
}

const VER_SEGMENT: Record<A2uiVersion, string> = {
  "0.9.1": "v0_9_1",
  "1.0": "v1_0",
};

export function emitCatalog(
  result: MappingResult,
  version: A2uiVersion,
  profile: Profile,
): A2uiCatalog {
  const seg = VER_SEGMENT[version];
  const id = `${profile.catalogIdBase}/${seg}/catalog.json`;
  // A2UI 1.0 has its own catalog rules (emit-v1_0.ts); everything below is the 0.9.1 catalog, unchanged.
  if (version === "1.0") return emitCatalogV1_0(result, profile, id);

  const anyComponent: Json = {
    oneOf: result.componentOrder.map((n) => ({ $ref: `#/components/${n}` })),
    discriminator: { propertyName: "component" },
  };

  const $defs: Record<string, Json> = {
    ...structuredClone(INLINED_DEFS),
    anyComponent,
  };

  // Declared functions: the profile's function vocabulary becomes the
  // catalog's `functions` section, and — the fail-closed half — FunctionCall
  // regains the upstream anyFunction constraint our inlined copy dropped
  // (inline-defs.ts) back when no catalog declared any functions to call.
  // With the constraint restored, an instance calling an UNDECLARED function
  // fails gate A3 instead of passing silently. Profiles that declare no
  // functions (every v1 profile) emit byte-identically to before.
  const functions = buildFunctions(profile);
  if (functions) {
    $defs.anyFunction = functions.anyFunction;
    const fc = $defs.FunctionCall as { properties: { call: Json }; oneOf?: Json[] };
    fc.properties.call = {
      type: "string",
      description: "The name of the function to call. Must be declared in this catalog's functions section.",
      enum: functions.names,
    } as Json;
    // The upstream shape our inline copy dropped: the whole call object must
    // match one declared function's branch (name AND args shape together).
    fc.oneOf = [{ $ref: "#/$defs/anyFunction" } as Json];
  }

  $defs.theme = themeDef(result);

  const catalog: A2uiCatalog = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: id,
    title: profile.catalogTitle,
    description: profile.catalogDescription,
    catalogId: id,
    components: result.components,
    ...(functions ? { functions: functions.section } : {}),
    $defs,
  };

  return catalog;
}

/** v0.9.1 — shape from fixtures/a2ui/basic-catalog.v0_9_1.json#/$defs/theme. */
function themeDef(result: MappingResult): Json {
  const primaryColor: Json = {
    type: "string",
    description:
      "The primary brand color used for highlights (e.g., primary buttons, active borders). " +
      "Format: Hexadecimal code (e.g., '#00BFFF').",
    pattern: "^#[0-9a-fA-F]{6}$",
  };
  if (result.primaryColorHex) {
    primaryColor.default = result.primaryColorHex;
    primaryColor["x-dspack-source"] = result.primaryColorSource;
  }
  return {
    type: "object",
    properties: {
      primaryColor,
      iconUrl: {
        type: "string",
        format: "uri",
        description: "A URL for an image that identifies the agent or tool associated with the surface.",
      },
      agentDisplayName: {
        type: "string",
        description: "Text displayed next to the surface to identify the agent or tool that created it.",
      },
    },
    additionalProperties: true,
    ...result.tokenExtension,
  };
}
