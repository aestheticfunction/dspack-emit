/**
 * The A2UI message dialect of each supported protocol version: the one place that knows how a message envelope, a
 * data binding, a function call, a check list and an accessible name are written in each version. The surface emitter
 * uses it, and consumers that add bindings or checks to emitted instances (dspack-gen, composer-core) use it too, so
 * no caller spells a version-specific form itself.
 *
 * Each 1.0 form is the pinned specification's (fixtures/a2ui/PIN.md):
 *  - envelope `version: "1.0"` (agent_to_renderer.json, every message);
 *  - data binding `{"@path": …}` (common_types.json DataBinding). A plain `{ "path": … }` is an ordinary object in 1.0;
 *  - function call `{"@call": …, "args"?: …}` (FunctionCommon; returnType is catalog metadata, never on the wire);
 *  - checks under `@checks` (Checkable), each `{ condition, message? }` (CheckRule);
 *  - accessible attributes under `@accessibility` (ComponentCommon AccessibilityAttributes).
 * The 0.9.1 forms are exactly what the emitter has always written, so 0.9.1 output is byte-identical.
 */
import type { A2uiVersion, Json } from "../../types.js";
import { ARIA_TO_ACCESSIBILITY } from "../../transform/emit-v1_0.js";

/** The protocol versions messages can be emitted in. Anything else is refused, never guessed. */
export const A2UI_MESSAGE_VERSIONS: readonly A2uiVersion[] = ["0.9.1", "1.0"];

export interface A2uiDialect {
  /** The catalog version this dialect writes messages for. */
  readonly a2uiVersion: A2uiVersion;
  /** The value of every message's `version` field. */
  readonly envelope: "v0.9" | "1.0";
  /** The catalog id a surface names, from a profile's catalogIdBase. */
  catalogId(catalogIdBase: string): string;
  /** A binding to a JSON Pointer in the surface's data model. */
  binding(path: string): Json;
  /** The data-model path a value binds, or undefined when the value is not a binding in this version. */
  bindingPath(value: unknown): string | undefined;
  /** A function call, with its arguments when it has any. */
  call(name: string, args?: Json): Json;
  /** The property an instance's check list goes in. */
  readonly checksKey: "checks" | "@checks";
  /** One check rule: a condition (a binding or a call) and its message (required in 0.9.1, optional in 1.0). */
  check(condition: Json, message?: string): Json;
  /**
   * Where an instance carries a design-system ARIA property in this version: as itself (0.9.1), or as an
   * `@accessibility` attribute (1.0). Undefined when the property is not an ARIA property this mapping covers.
   */
  accessibilityAttribute(property: string): string | undefined;
}

const DIALECTS: Record<A2uiVersion, A2uiDialect> = {
  "0.9.1": {
    a2uiVersion: "0.9.1",
    envelope: "v0.9",
    catalogId: (base) => `${base}/v0_9_1/catalog.json`,
    binding: (path) => ({ path }),
    bindingPath: (v) => (isObject(v) && Object.keys(v).length === 1 && typeof v.path === "string" ? v.path : undefined),
    call: (name, args) => ({ call: name, ...(args !== undefined ? { args } : {}) }),
    checksKey: "checks",
    check: (condition, message) => {
      if (message === undefined) throw new Error("an A2UI 0.9.1 check rule requires a message (common_types.json CheckRule)");
      return { condition, message };
    },
    accessibilityAttribute: () => undefined,
  },
  "1.0": {
    a2uiVersion: "1.0",
    envelope: "1.0",
    catalogId: (base) => `${base}/v1_0/catalog.json`,
    binding: (path) => ({ "@path": path }),
    bindingPath: (v) => (isObject(v) && Object.keys(v).length === 1 && typeof v["@path"] === "string" ? (v["@path"] as string) : undefined),
    call: (name, args) => ({ "@call": name, ...(args !== undefined ? { args } : {}) }),
    checksKey: "@checks",
    check: (condition, message) => ({ condition, ...(message !== undefined ? { message } : {}) }),
    accessibilityAttribute: (property) => ARIA_TO_ACCESSIBILITY[property],
  },
};

/** The dialect of one protocol version. Throws, naming the supported versions, for any other. */
export function a2uiDialect(version: unknown): A2uiDialect {
  if (typeof version === "string" && Object.prototype.hasOwnProperty.call(DIALECTS, version)) return DIALECTS[version as A2uiVersion];
  throw new Error(`unsupported A2UI message version ${JSON.stringify(version)} (supported: ${A2UI_MESSAGE_VERSIONS.join(", ")})`);
}

/** The catalog version a message `version` field names, or undefined. */
export function a2uiVersionOfEnvelope(envelope: unknown): A2uiVersion | undefined {
  return A2UI_MESSAGE_VERSIONS.find((v) => DIALECTS[v].envelope === envelope);
}

function isObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
