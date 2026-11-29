# A2UI 1.0 messages (P1b)

**Status:** P1b, message emission. Proposed for dspack-emit 0.9.0; not yet released. Together with 0.8.0's conformant catalog ([A2UI-1.0-CATALOG.md](A2UI-1.0-CATALOG.md)), dspack-emit can emit an A2UI 1.0 surface: catalog and messages. Rendering 1.0, renderer-generated 1.0 action messages, and AG-UI belong to the consumers (P2b), and nothing here claims them.

**Pinned upstream:** the same commit as P1a, `36725eee042da90c526f469f94246f96e16fdc35` ([fixtures/a2ui/PIN.md](../fixtures/a2ui/PIN.md)). The official message schema is vendored as `fixtures/a2ui/agent_to_renderer.v1_0.json`, for tests.

## The option

```ts
emitSurface(surface, contract, { profile, surfaceId, a2uiVersion: "1.0" });
```

- `a2uiVersion` is `"0.9.1"` (the default) or `"1.0"`. Omitting it means 0.9.1. Any other value, `null` included, is refused, and the error names the supported versions.
- The 0.9.1 output is **byte-identical** to before, for every surface: the per-example digests in `byte-neutral.test.ts` are unchanged.
- The CLI's `--a2ui-version 1.0 --emit-surface` writes `<name>.v1_0.surface.json` beside the 0.9.1 file, never over it.

## One engine, one dialect

There is no second generation path. The engine builds the component instances once, version-independently.

The requested version decides only how they are written, through [`targets/a2ui/dialect.ts`](../src/targets/a2ui/dialect.ts). That one module knows each version's spelling. It is exported (`a2uiDialect`), so consumers that add bindings or checks to emitted instances (composer-core, dspack-gen) write them the same way instead of spelling a version themselves.

| | 0.9.1 | 1.0 | Pinned authority |
|---|---|---|---|
| Envelope | `version: "v0.9"` | `version: "1.0"` | `agent_to_renderer.json`, every message |
| Catalog named by `createSurface` | `…/v0_9_1/catalog.json` | `…/v1_0/catalog.json` | the 0.8.0 catalog |
| Surface theme | `createSurface.theme` | none. A 1.0 `createSurface` with `theme` is invalid (rule: "Decoupled Branding") | protocol §"Changes from previous versions"; `createSurface` is closed |
| Data binding | `{ "path": … }` | `{ "@path": … }`. A plain `{ "path" }` is an ordinary object in 1.0 | `common_types.json` `DataBinding` |
| Function call | `{ "call", "args"?, "returnType"? }` | `{ "@call", "args"? }`. `returnType` is catalog metadata, not part of a call | `FunctionCommon`, `FunctionCall` (closed) |
| Checks | `checks`, each `{ condition, message }` | `@checks`, each `{ condition, message? }` | `Checkable`, `CheckRule` |
| ARIA properties | as authored (`aria-label`, …) | `@accessibility.{label, description, live, hidden}` | `ComponentCommon` `AccessibilityAttributes` |

## Design-token metadata

1.0 defers styling to the renderer's own theme. The 0.9.1 surface theme's two contents are kept, each where 1.0 puts it:

- **Design tokens** (the primary colour with its source, and the resolved palette) are the 1.0 catalog's own `metadata.extensions.dspack_tokens` (0.8.0). This is the place upstream's annotated catalog template shows for a theme extension.
- **The agent's display name** is identity, not styling. It rides in `createSurface.metadata.extensions.dspack_surface.agentDisplayName`, the surface-level metadata 1.0 provides.

Both moves are recorded in the surface's fidelity ledger.

## Checks and functions

A check list a surface authors (a v2 profile's structural `checks` property, routed from `props.checks`) is written in the dspack surface's own spelling, which is the 0.9.1 one.

- **1.0 messages:** it is written as the `Checkable` trait's `@checks`. Each condition's bindings become `{"@path"}` and calls become `{"@call"}`, with arguments rewritten recursively; `returnType` is dropped from the call.
- **1.0 catalog:** in 0.9.1, the trait's property and a structural `checks` coincide. In 1.0 they do not, so the catalog carries the profile's `checks` as the trait's `@checks`, recorded in `metadata.extensions.dspack_envelope`.
  - A check list on a component without the `Checkable` trait, or a required one, is refused, because 1.0 cannot carry it.
  - The packaged profiles declare no structural `checks`, so their 0.8.0 catalogs and pins are unchanged.

Undeclared functions are refused at 1.0 by the official schema and by gate A3, and so are a declared function missing its required arguments and arguments a function does not take.

## Accessibility

The approved mapping is applied, and nothing is invented:

- Only an ARIA property the surface set moves, to the attribute the 1.0 catalog records for it (`metadata.extensions.dspack_accessibility`). The design system's property names, their meaning, their guidance and their defaults stay in the catalog.
- No accessible name is ever added. An instance with a visible name (`label`, `title`, `text`, `caption`) that also sets an accessible label gets a 1.0 warning (`surface-accessible-name-replaces-visible`), because `@accessibility.label` replaces the visible name for assistive technology.
- **Checked on the real shadcn/ui v3 contract:**
  - its `Spinner` (`ex.orders-table-loading`) emits `"@accessibility": { "label": "Loading orders" }`;
  - a `Skeleton` with `aria-hidden` emits `"@accessibility": { "hidden": true }`.

  Both are valid under all three independent processors.

**For P2b (renderer adapters, not done here):**
- **Spinner:** `@a2ui/react` 0.16 applies `@accessibility` through the `accessibilityRef` a component points at an element. Composer's Spinner adapter must point it at its `role="status"` element, so a given label replaces "Loading" and doesn't add a second name; with no label given, "Loading" remains.
- **Skeleton and Spinner:** map `hidden` to `aria-hidden` on that same element.
- **Before release:** verify with axe and a screen reader that nothing is announced twice.

## Verification

**This repository:**
- 390 tests. `src/v1_0-messages.test.ts` covers:
  - the default, and the refusal of unsupported versions;
  - every shadcn/ui example and sample surface, and every scaffolded-Astryx example, valid under the official `agent_to_renderer.json` and under gate A3;
  - the same instances as 0.9.1, with the 0.9.1 messages refused by the 1.0 schema as a control;
  - negative controls: a 0.9 envelope, `theme`, a `{path}` binding, an undeclared property, an ARIA property left on the instance, an unknown `@accessibility` attribute;
  - functions and checks in both versions;
  - the dialect against the official common types;
  - 1.0 goldens (per-surface digests, and the readable `surface/delete-account.v1_0.surface.json`).
- Typecheck, both CI transforms (CI now emits the 1.0 surface too), the json-render gates, `check:sync` and `test:pack` all pass.

**Independent** ([scripts/a2ui-1_0-conformance](../scripts/a2ui-1_0-conformance)), with dspack-studio's P0 harness and validators:

- **The 20-surface corpus:** Composer's Astryx and shadcn/ui v3 references, every worked example plus the Skeleton probe, emitted at 1.0 by this build's production emitter. That makes 18 surfaces; 3 are refused.
- **The seven P0 governed-instance cases**, emitted at 1.0 by composer-core's real pipeline on this build: inputs, private-input redaction, repeated items with per-item payloads, carried inputs, conditional state, and consequential confirmations. The governor is created with `messageVersion: "1.0"`; this is a consumer change prepared for the 0.9.0 adoption.

| Validator | Corpus + cases | Controls |
|---|---|---|
| `agent_to_renderer.json` (ajv, as upstream's spec runner) | 25/25 | basic v1 surface valid; a 0.9 binding, an unknown property, a 0.9 envelope and `theme` refused, also on each reference's own messages |
| `@a2ui/web_core` 0.16.1, strict, protocol 1.0 | 25/25 | basic v1 valid; an unknown property and a 0.9 envelope refused |
| Python a2ui-core, strict | 25/25 | basic v1 valid; a type mismatch and an unknown component refused |
| Emitter refusals | 3: the same declared casualties as at 0.9.1 | |
| Catalog schema and Dart lint (1.0 declared) | pass, unchanged from P1a | as recorded in P1a |

- With this build, the 0.9.1 and 1.0 catalogs of both references are byte-identical to the published 0.8.0's.
- dspack-studio's P0 checks report "baseline unchanged" against its P1a baseline.

**Limitations recorded, not worked around:**
- web_core accepts a 0.9 `{path}` binding in a 1.0 message on purpose ("Either '@path' or 'path' must be provided").
- a2ui-core accepts an unknown 1.0 component property.

Neither pass counts as envelope validation; the specification's schema does that.

**Separating the claims:** this is message conformance. It is not renderer behaviour (P2b), visual fidelity (P2b), or renderer-generated 1.0 action messages (P2b).

## Not changed

- **0.9.1:** catalog, messages, warnings, fidelity and goldens are byte-identical.
- **The 0.8.0 1.0 catalog:** unchanged for every packaged profile. A 1.0 catalog changes only for a profile that declares a structural `checks`, as described above.
- **Governance:** the profile model and contracts are unchanged. Surface identity and repeated-item identity are unchanged, because the instances are the same objects written in another form.
