# The A2UI 1.0 catalog (P1a)

**Status:** released in dspack-emit 0.8.0. P1a, catalog conformance only. The 1.0 catalog is emitted alongside 0.9.1 from the same mapping result. Message emission in 1.0 form is P1b; rendering both versions is P2b. Neither is done here, and nothing below claims either.

**Pinned upstream:** a2ui-project/a2ui at `36725eee042da90c526f469f94246f96e16fdc35`, the commit of dspack-studio's P0 baseline ([`fixtures/a2ui/PIN.md`](../fixtures/a2ui/PIN.md)). Upstream has no specification tags, so this is re-verified and re-vendored at release.

The rules come from `specification/v1_0/docs/a2ui_protocol.md`, "Catalog Schema Rules and Conventions" (numbered 1 to 7 below), checked against the schema `specification/v1_0/json/catalog_definition.json` and upstream's own catalogs: `catalogs/basic/v1` and, where it shows the function-less case, `catalogs/vegachart/v1`.

## Where it lives

- `src/transform/emit-v1_0.ts` builds the 1.0 catalog from the shared `MappingResult`. Profiles, ingestion, mapping, governance and the 0.9.1 emitter are unchanged, and there is no second generation path.
- `src/transform/emit.ts` delegates to it for `"1.0"`; everything else in that file is the 0.9.1 emitter, as it was.
- Anything 1.0 cannot represent faithfully is **refused** with the reason (`A2UI 1.0 catalog refused: …`), never emitted approximately. The cases:
  - a property name that is not a UAX #31 identifier and has no defined mapping;
  - a *required* ARIA property, which the optional `@accessibility` cannot carry;
  - a reference to a definition `common_types.json` does not offer;
  - a non-identifier component name, or the reserved name `Surface`.
- `catalogCompanionSchemas(catalog)` (new export) returns what a consumer must register beside a catalog before compiling it with its own validator: nothing for 0.9.1, the pinned `common_types.json` at the catalog's sibling URL for 1.0.

## The P0 discrepancies

| P0 discrepancy | Disposition | Upstream authority |
|---|---|---|
| No `protocolVersion` | Emitted as `"1.0"` | Rule 7: required for catalogs targeting 1.0 |
| No `$defs.anyFunction`; what an empty function set should be | Always emitted. With no functions declared it is `{"not": {}}` and `functions` is omitted: no call validates, so an undeclared call is refused (it passed silently in 0.9.1). With functions, a `oneOf` of `#/functions/<name>` | Rule 2; `catalogs/vegachart/v1` uses exactly `{"not": {}}` |
| Components wrapped in `allOf` with `ComponentCommon` | Components are flat. `ComponentCommon` and the closing `unevaluatedProperties: false` belong to the envelope (`agent_to_renderer.json` `Component`). A trait such as `Checkable` keeps the basic catalog's `{type, allOf: [trait, body]}` form | Rule 5; `catalogs/basic/v1` |
| `$defs.surfaceProperties` | Removed. Design tokens are catalog metadata: `metadata.extensions.dspack_tokens` (`primaryColor` with its source, and the resolved palette) | Rule 7 (root keys); `common_types.json` `Extensions` (UAX #31 keys, product prefix, `a2ui_` reserved) |
| 0.9 function shape | Each function is a call-validation schema: `properties["@call"].const`, optional `args`, `returnType`, `required`. `allowedCallers` is omitted, so it defaults to `rendererOnly`, as on every function of upstream's basic catalog | Rule 6; `catalog_definition.json` `FunctionDefinition` |
| `aria-*` property names (not identifiers) | Not renamed. They map onto the envelope's `@accessibility` (see Accessibility) | Rule 4 (UAX #31); "Catalog-Agnostic Accessibility Requirements" |
| Pre-final `common_types` | Re-vendored at the pin. Standard types are referenced as `common_types.json#/$defs/<Type>`, never copied, and only the fourteen listed types are allowed | Rule 3 |

## Accessibility and property mapping

**The mapping.** A design-system property named after an ARIA attribute is carried by the 1.0 envelope's `@accessibility` (`common_types.json` `AccessibilityAttributes`):

| Property | 1.0 instance |
|---|---|
| `aria-label` | `@accessibility.label` |
| `aria-description` | `@accessibility.description` |
| `aria-live` | `@accessibility.live` |
| `aria-hidden` | `@accessibility.hidden` |

The catalog removes the property from the component and records the mapping, together with the property's own schema (its description, its default and its source), in the component's `metadata.extensions.dspack_accessibility`:

```json
{ "properties": { "aria-label": { "carriedBy": "@accessibility.label", "schema": { "type": "string", "default": "Loading", "description": "…" } } } }
```

The guidance an agent needs (when to set the name, when to hide the element) therefore stays in the catalog. The validation report's fidelity entries say the same per property.

**Why mapped, not renamed.** A renamed property (`ariaLabel`, say) would be a second channel for the same accessible name beside the envelope's `@accessibility`, which every 1.0 component already accepts. Two channels risk two announcements, or a conflict between them. The canonical design-system names in the contract are unchanged; the mapping is version-specific and deterministic.

**Which components need it.** Across Composer's two references (inventory from the emitted 1.0 catalogs):

- **Mapped:** shadcn/ui v3 `Spinner` (`aria-label`, `aria-hidden`) and `Skeleton` (`aria-hidden`). Astryx declares no ARIA-named property.
- **Name themselves:** 7 of 12 Astryx components and 16 of 27 shadcn/ui v3 components through a visible property (`label`, `title`, `text`, `caption`).
- **Named by content, or containers:** the rest (Button by its child, Card, Column and so on).

  Neither of these groups should receive `@accessibility.label`. A label set on a component with a visible name replaces that name for assistive technology (WCAG 2.5.3, label in name). P1b should emit `@accessibility` only from the mapped properties above.

**For P2b (renderer adapters).** This is recorded here and not implemented: no renderer is changed in P1a.

- `@a2ui/react` 0.16 applies `@accessibility` through an `accessibilityRef` that a component points at one of its elements. Composer's `Spinner` adapter must point it at the element that carries `role="status"`, so a given label *replaces* the built-in "Loading" instead of adding a second name on a wrapper. With no label given, "Loading" must remain.
- The `Skeleton` and `Spinner` adapters must map `@accessibility.hidden` to `aria-hidden` on that same element.
- Verify the absence of duplicate announcements with axe and a screen-reader pass when the dual-version renderer lands.

## Verification

### In this repository

| Check | Result |
|---|---|
| `npm test` | 351 tests passed. `src/v1_0-catalog.test.ts` has 33: each discrepancy for shadcn/ui and a scaffolded Astryx profile; the ARIA mapping; every refusal; gate A2 controls; mirror identity; companions |
| Gate A2 for 1.0 | Validates against the **official** `catalog_definition.json`, plus dspack invariants. Positive control: upstream's basic v1 catalog passes. Negative controls: no `anyFunction`, `surfaceProperties`, a `ComponentCommon` wrap, no `protocolVersion`, a 0.9 function shape, an unknown root key |
| Gate A3 for 1.0 | Each instance is validated as the envelope composes it: `ComponentCommon` with the catalog component, closed. A 0.9-spelled binding and an unknown property are refused |
| 1.0 sample surface | `surface/settings-card.v1_0.surface.json`, in 1.0 message form, passes A3 and upstream `agent_to_renderer.json`. The 0.9.1 sample is refused there (control) |
| CI transforms, json-render gates, contract sync, pack test | Pass |

### Independent validators

Composer's Astryx and shadcn/ui v3 references, emitted with this build, checked with dspack-studio's P0 harness, unchanged (`scripts/a2ui-1_0-conformance/run.sh`):

| Validator | P0 baseline | P1a |
|---|---|---|
| Official catalog schema, both 1.0 catalogs | fail: `anyFunction` required | **pass**. Controls hold. Extra controls: `dspack-tokens` is refused as an extension key; a Unicode identifier is accepted |
| Dart lint with `protocolVersion: 1.0` | Astryx 12 warnings; shadcn/ui 27 warnings and 3 errors | **pass, no diagnostics**, both. The 1.0 catalogs now declare their version, so the plain run lints them as 1.0 too |
| web_core catalog loading | loads, as told | **loads**, by declared version |
| Python a2ui-core catalog loading | loads, as told | **loads**, by declared version |
| Spec runner, v1_0 messages and actions | 33 error: the schema cannot compile | 33 fail. The catalog now compiles; what fails is message form: `version`, `createSurface.theme` and `{path}` bindings (P1b), and actions (P2b) |
| Spec runner and a2ui-core, all 0.9.1 rows | pass | pass, unchanged |
| MCP transport (separate category) | 48 pass | 48 pass |

**Message conformance is not claimed.** As a diagnostic, Composer's own messages were rewritten to 1.0 form with the P0 message differences and the ARIA mapping above. The rewrite stands in for P1b; it is not P1b.

- **Spec-runner ajv:** 34/34 messages are valid against `agent_to_renderer.json` with these catalogs. All 34 unrewritten messages are refused, and so is an unknown-property control.
- **a2ui-core:** 17/17 surfaces process under `STRICT_VALIDATION`. The controls are a type mismatch and an unknown component.

Before the rewrite included the ARIA mapping, this diagnostic caught the one real case: the `Spinner` instance's `aria-label`.

**Two baseline rows move from pass to fail, correctly.** These are the diagnostic `updateComponents` rows of the two surfaces with bound inputs. P0's "1.0" catalog inlined 0.9 copies of `DynamicString`, so a 0.9 `{path}` binding was accepted. The P1a catalog uses the 1.0 `common_types`, where a binding is `{"@path"}`.

**Visual fidelity** is not affected: the 0.9.1 catalog and messages are unchanged. Nothing renders 1.0 yet.

### Backward compatibility

- **The 0.9.1 catalog is byte-identical.**
  - The byte-neutral pins for both 0.9.1 targets are unchanged (`7c1b72dfd83dde14`, `ffb8fd24891bedfc`).
  - `out/catalog.v0_9_1.json`, the emitted surface and the 0.9.1 report are byte-identical to the emission before this change. The JSON report differs only in `generatedAt`.
  - Composer's two references emit the same 0.9.1 catalogs and the same 20 surfaces' messages as dspack-emit 0.7.0.
- **Only the 1.0 pins move**, each marked as an intentional P1a move: shadcn/ui ts and json to `4512c002e8e5d25b`, the Astryx scaffold to `0e38fc1fed8f31ed`.
- **dspack-gen** passes its full suite against this build, as it does against 0.7.0 (176 tests, its digests included). Its tracked files and its installed 0.7.0 were left as they were.

**composer-core** (dspack-studio) is the one consumer that must change at re-pin. Measured in a throwaway worktree, nothing committed:
- **Against this build unchanged:** 64 of 622 tests fail. Composer compiles the 1.0 catalog itself, without `common_types.json`, and it gates its 0.9-form instances against the 1.0 catalog as well as 0.9.1.
- **With both re-pin changes:** 621 of 622 pass. The changes are:
  - register `catalogCompanionSchemas(catalog)` before compiling;
  - gate instances at 0.9.1 only, the version of the messages Composer emits, until P1b emits 1.0 instances.

  The remaining failure is a ratchet that counts comparisons (≥ 100), which halves to 53 when one version is gated instead of two. Every agreement assertion still holds.

Gating 0.9 messages against a 1.0 catalog only passed before because that catalog carried 0.9 types. Dropping it removes no real check; the 1.0 catalog itself stays gated (A1, A2).

## Limitations

- **Python validator engine.** Python's `re` cannot parse `\p{XID_Start}`, which `common_types.json` `Extensions` uses. As a result, P0's catalog-schema check crashes on any catalog with `metadata.extensions` until `jsonschema` evaluates patterns with the `regex` module.
  - P0 never reached this, because no P0 catalog had extensions.
  - `scripts/a2ui-1_0-conformance/catalog_schema_unicode.py` runs P0's check unchanged with only that engine substituted, and adds controls that the pattern is enforced.
  - The P0 harness should adopt the substitution when it next changes.
- **a2ui-core checks a 1.0 component against its own schema only.** Since 1.0 component schemas are open, and the envelope closes them, an unknown property is not refused, even with upstream's basic v1 catalog. ajv, both in the spec runner and in gate A3, enforces the envelope.
- **Not closed by a catalog:** `version`, `createSurface.theme`, `@path`/`@call`/`@checks` and `@accessibility` in messages (P1b); `version: "1.0"` on actions (P2b).
- **The committed `out/` 0.9.1 files predate the current code** (last regenerated at `9d29b08`). CI regenerates them and checks only that emission passes. This change leaves them as committed; the 1.0 files are regenerated.

## Implications for P1b

P1b is implemented: see [A2UI-1.0-MESSAGES.md](A2UI-1.0-MESSAGES.md). What follows is the P1a-time record it was built from.

- `emitSurface({ version: "1.0" })` should produce the following, with 0.9.1 output byte-identical:
  - `version: "1.0"`;
  - no `createSurface.theme`, and `catalogId` naming the 1.0 catalog;
  - `{"@path"}` bindings;
  - `@call` and `@checks`;
  - `@accessibility` from the mapped ARIA properties, using `metadata.extensions.dspack_accessibility` as the table.
- The rewrite in `scripts/a2ui-1_0-conformance/forward-messages.mjs` is a measured specification of that change: with it, every Composer message validates.
- dspack-gen's request and emission goldens are 0.9.1 and must stay byte-identical. 1.0 goldens are new.
