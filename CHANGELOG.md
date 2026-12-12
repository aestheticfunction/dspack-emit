# Changelog

## 0.10.0 — unreleased (release candidate)

**Scope of this release: carrying button emphasis (dspack-studio F2).** A v2 profile can now read a property of the
label-bearing component inside a sub, and a compound's own declared property, through a value map and a closed
vocabulary. Profiles that use none of the new forms emit exactly what 0.9.0 emitted: catalogs, reports and messages,
at both A2UI versions. The packaged v1 profile and its outputs are unchanged.

- **E2 `sub(<id>).label.props.<prop>`** (routes only): a property of the component `sub(<id>).label` reads: same
  component, same predicate, never an incidental descendant.
- **`self.props.<prop>` property reads.** A `self.props` route that carries `valueMap`, `default` or `requires` reads the
  node's own declared property through E3 and E4 below. A `self.props` route with none of them is the verbatim read it
  always was.
- **`requires: "sub(<id>|…)"`** (`self.props` property reads only): the read writes nothing, neither the stated value nor
  the default, unless the node's subtree (the node itself excluded) holds one of those sub-components. A presence test,
  never a consumption: it synthesizes nothing, and a stated value that does not land is reported dropped with the
  reason. The contract must declare the named subs.
- A property read is a read, not a consumption: it resolves no sub's coverage, claims nothing from a slot region,
  takes exactly one selector, and writes after consumption.
- **E3 `valueMap` and `default`** on property reads only. An unmapped value passes through unchanged and is never
  defaulted. The default applies only when the component the read names exists and does not state the property (for a
  `self.props` read with `requires`, only when a required sub is present); with no component, the destination stays
  absent.
- **E4 closed vocabulary.** The destination's enum (structural `schema.enum` or propMap `targetEnum`) is enforced. Map
  values and defaults outside it refuse at load; a routed value outside it, or a binding, refuses at emission, naming
  the route, the selector, the destination and the value. A property read with `valueMap`, `default` or `requires`
  needs such an enum. For a `self.props` read, every value the contract allows for the property must land inside it,
  or the profile refuses against the contract.
- **E5 report honesty (v2 only).** A declared prop read verbatim by a v2 `self.props.<prop>` route is reported
  `maps-cleanly` into the route's destination, with no `dropped-prop` warning. A `self.props` property read is reported
  `synthesis-defaults`, naming its value map, default and `requires`. v1 reports are unchanged, including the same
  inaccuracy for v1 `structuralPassthrough` of a declared prop: a known v1 limitation, kept for byte compatibility.
- **E6** profile version stays `"2"`. The profile schema admits the new spelling and the new route field (`requires`)
  in routes alone, and 0.9.0's schema closes route objects, so 0.9.0 and earlier refuse a profile that uses any of them
  at load, rather than misreading it.
- **E7** a test locks 0.9.0's output for the production shadcn/ui v3 pair; `byte-neutral.test.ts` continues to pin the
  packaged pairs.
- **Withdrawn before release: E1 `sub(<id>).props.<prop>`**, a sub-component's own property, from this release's first
  candidate. dspack-gen gives a sub-component no properties (lint refuses one; the generation grammar has no branch for
  one), so no contract it accepts could state the value. F2 declares the confirm's emphasis on the compound instead.
  The spelling is refused at load.

## 0.9.0 — 2026-11-29

**Scope of this release: A2UI 1.0 catalogs and messages.** dspack-emit emits a conformant A2UI 1.0 catalog (0.8.0)
and now conformant 1.0 messages. It does not render A2UI, does not generate renderer action messages, and makes no
AG-UI interoperability claim; those belong to the consumers. 0.9.1 remains the default and is byte-identical.

### A2UI 1.0 message emission (P1b)

`emitSurface` takes `a2uiVersion: "0.9.1" | "1.0"`, defaulting to 0.9.1, which is **byte-identical** to before. With
0.8.0's catalog, dspack-emit now emits a complete A2UI 1.0 surface: catalog and messages, conformant at the pinned
upstream commit. Rendering 1.0 and renderer-generated 1.0 actions are not part of this package. Details and
independent results: [docs/A2UI-1.0-MESSAGES.md](docs/A2UI-1.0-MESSAGES.md).

- One engine. The version decides only how the instances are written. The new exported dialect (`a2uiDialect`,
  `a2uiVersionOfEnvelope`, `A2UI_MESSAGE_VERSIONS`) spells each version's envelope, binding (`{"@path"}`), call
  (`{"@call"}`), checks (`@checks`) and accessible attributes, for the emitter and for consumers alike.
- 1.0 messages:
  - envelope `"1.0"`;
  - the 1.0 catalog id;
  - no `createSurface.theme`. The tokens are the catalog's metadata, and the agent's display name is in
    `createSurface.metadata.extensions.dspack_surface`;
  - ARIA properties in `@accessibility`;
  - authored checks as `@checks`, with `@call` and `@path` conditions.
- Unsupported versions, `null` included, are refused, naming the supported ones.
- 1.0 catalog: a profile's structural `checks` on a Checkable component is carried as the trait's `@checks`
  (`metadata.extensions.dspack_envelope`). Without the trait, it is refused. The packaged profiles are unaffected.
- CLI: `--a2ui-version 1.0 --emit-surface` writes `<name>.v1_0.surface.json`, and CI emits it.
- New 1.0 goldens. Every 0.9.1 pin and golden is unchanged.

## 0.8.0 — 2026-11-29

**Scope of this release: A2UI 1.0 *catalog* conformance only.** It does not emit A2UI 1.0 messages:
`emitSurface` still produces 0.9.1 messages (`version: "v0.9"`). It does not render 1.0 either. This release is not
complete A2UI 1.0 support. 1.0 message emission is planned for 0.9.0; dual-version rendering belongs to the consumers.

### A2UI 1.0 catalog conformance (P1a)

The `"1.0"` catalog now conforms to the final A2UI 1.0 catalog rules at the pinned upstream commit
(`fixtures/a2ui/PIN.md`), and gate A2 validates it against the official `catalog_definition.json`. The **0.9.1 catalog
is byte-identical** (its byte-neutral pins are unchanged), and so is every emitted surface. Details, upstream references
and independent validator results: [docs/A2UI-1.0-CATALOG.md](docs/A2UI-1.0-CATALOG.md).

- `protocolVersion: "1.0"`; flat components (no `ComponentCommon` wrap); standard types referenced as
  `common_types.json#/$defs/<Type>`; `$defs.anyFunction` always present (`{"not": {}}` with no functions); 1.0
  function shape (`@call`, `returnType`); no `$defs.surfaceProperties` or `$defs.theme`, with design tokens in
  `metadata.extensions.dspack_tokens`.
- ARIA-named properties (`aria-label`, `aria-description`, `aria-live`, `aria-hidden`) are carried by the envelope's
  `@accessibility`; each component records the mapping and the property's own schema in
  `metadata.extensions.dspack_accessibility`. What 1.0 cannot represent is refused with the reason.
- Gate A3 for 1.0 validates instances as the envelope composes them, so 1.0 instances must be in 1.0 message form
  (`{"@path"}` bindings, `@accessibility`). The CLI's default sample for 1.0 is `surface/settings-card.v1_0.surface.json`.
- New export: `catalogCompanionSchemas(catalog)`, the schemas to register beside a catalog before compiling it with
  your own validator (none for 0.9.1; the pinned `common_types.json` for 1.0).
- Vendored 1.0 fixtures re-pinned (`common_types`, the basic v1 catalog) and `catalog_definition.json` added.

**Breaking for 1.0 consumers only.** The 1.0 catalog's shape changed, and it is no longer self-contained. Its byte-neutral
pins moved (shadcn/ui `4512c002e8e5d25b`, Astryx scaffold `0e38fc1fed8f31ed`). A consumer that validates 0.9-form
messages against the 1.0 catalog must stop doing so until 1.0 message emission (P1b).

## 0.7.0 — 2026-08-10

Two ratified behavior changes. The emitted catalog artifact is untouched
(`$defs.anyComponent` and every component schema stay byte-identical — the
19 byte-neutrality pins and the v2 keystone byte-identity gate prove it);
what changes is how invalid *instances* are reported and when they are
refused.

### Gate A3 errors are branch-scoped, with structured `errorDetails`

Gate 3 used to validate every instance against `#/$defs/anyComponent` — a
flat `oneOf` over ALL catalog components — with `allErrors`, so one missing
prop produced an error per *other* branch (their
`const`/`required`/`unevaluatedProperties` failures), all prefixed with the
instance's own `component#id`. A single invalid TextField reported ~50
errors naming other components' props.

Now each instance is validated against its own `#/components/<name>` branch
(manual discrimination — semantically equivalent, since every branch pins
`component: {const: <name>}`), `allErrors` *within* the branch:

- an unknown component name yields exactly one error:
  `` `<comp>#<id>: component '<comp>' is not in this catalog (N components admitted)` ``;
- error strings are enriched from ajv params: enum violations append
  `(allowed: …)`, const violations `(expected: …)`, and
  unevaluated/additional-property violations name the offending property;
- `GateResult` gains an optional `errorDetails` field — per-instance
  structured evidence (`instance`, `component`, `id`, and each ajv error's
  `instancePath`/`schemaPath`/`keyword`/`params`/`message`) for downstream
  UIs. The strings in `errors` remain the primary user-facing form.

Gate name (`"instance"`), pass/fail semantics, and rigor are unchanged.

### `emitSurface` refuses catalog-invalid instances

The emitter could produce instances that cannot validate against the very
catalog they name: an authored prop with no propMap dropped silently at
projection, leaving a *required* catalog prop unset (e.g. `props.title` on
`alert`, whose `title` comes from the `alert-title` sub-component), and —
when a propMap declares a `targetEnum` but no `valueMap` — an
off-vocabulary value passed through verbatim. Both only failed downstream
at gate A3.

`emitSurface` now runs a final guard over every emitted instance against
its ComponentPlan (required-prop presence + targetEnum membership) and, on
any violation, throws `EmitSurfaceError` with one aggregated message
listing each violation and its cause, e.g.:

```
Alert#root: required prop 'title' has no value after emission — authored
'props.title' on 'alert' has no A2UI projection (title comes from the
'alert-title' sub-component)
```

Full-schema rigor stays gate A3's job (defense in depth). Warnings and
fidelity recording are untouched: a surface that emits, emits
byte-identically to 0.6.0, and no shipped example changes behavior.

## 0.6.0 — the representation program

See [RELEASE-0.6.0.md](./RELEASE-0.6.0.md).
