# Writing an emit profile

You have a validated dspack contract (if not, start at the
[adoption guide](https://github.com/aestheticfunction/dspack/blob/main/ADOPTING.md))
and you want dspack-emit to project it — and the governed surfaces produced
under it — onto a rendering protocol. This guide covers what a profile is,
where yours should live, and which parts are mechanical versus judgment.

**A profile is pure data.** The transform engine is source-agnostic: it
reads only the profile plus the dspack document, never framework code.
Retargeting a different design system means writing a new profile, not
touching the engine.

## Where your profile lives

**In your own codebase, against the published package.** Two equivalent
forms; pick per project:

**As data (`*.profile.json`)** — the form authoring tools read and write. A
JSON profile is validated at load time against
[`profile.v1.schema.json`](../src/transform/profile.v1.schema.json) (a
one-to-one mirror of the `Profile` interface plus a `profileVersion: "1"`
envelope) and drives the engine byte-identically to the TypeScript form:

```ts
import { loadProfile, transform } from "@aestheticfunction/dspack-emit";

const profile = loadProfile(JSON.parse(readFileSync("acme.profile.json", "utf8")));
// throws ProfileLoadError with pathed issues if the document is malformed
```

From the CLI: `dspack-emit --in acme.dspack.json --profile acme.profile.json --a2ui-version 0.9.1 --out out`.
To start from zero, `scaffoldProfile(doc, { catalogIdBase })` derives a
mechanical **v2** draft (verbatim prop projections, no valueMaps, no
casualties) plus `notes` listing every judgment call left to you. It
deliberately does not guess sub-component treatment: auto-classifying subs
from declared `acceptsChildren` was measured wrong for repeated items such as
`radio-group-item`, so every sub is surfaced under `x-scaffold.unresolved` as
an explicit decision rather than an invented one.

The schema fails closed: unknown keys are refused everywhere, with one
deliberate, dspack-conventional exception — `x-*` keys are accepted (and
preserved by `loadProfile`) at the document, plan, and casualty levels, so
authoring tools can carry provenance without a schema change. The engine
never reads them.

**As TypeScript** — the original form, and exactly how dspack-studio maps
the Astryx contract:

```ts
import type { Profile } from "@aestheticfunction/dspack-emit";
import { transform, emitSurface, validateCatalog } from "@aestheticfunction/dspack-emit";

export const yourProfile: Profile = { /* ... */ };
```

Reference implementations, in reading order:

- [`dspack-studio/packages/contracts/src/astryx-profile.ts`](https://github.com/aestheticfunction/dspack-studio/blob/main/packages/contracts/src/astryx-profile.ts)
  — an external profile for a **props-based** contract (most props map
  verbatim; little flattening). Start here; yours will probably look like
  this.
- [`src/transform/profiles.ts`](../src/transform/profiles.ts)
  (`shadcnProfile`) — the canonical in-repo profile for a **compound,
  composition-based** contract, exercising every directive including the
  heavy flattening ones. The casualty rationale behind it is documented in
  [MAPPING.md](./MAPPING.md).

An **in-repo** profile (in `src/transform/profiles.ts`, with golden files
and the profile-parity suite) is only for contracts canonical to the
ecosystem — that is maintainer-coordinated; open a discussion first.

## Anatomy of a profile

| Field | What it is | Mode |
|---|---|---|
| `catalogTitle`, `catalogDescription`, `catalogIdBase`, `instructions` | Catalog identity; the versioned `$id` is built from `catalogIdBase` | mechanical |
| `primaryColorToken` | Which contract token (`category` + `name`) supplies `theme.primaryColor` | judgment (small) |
| `components: ComponentPlan[]` | One plan per mapped dspack component | mostly mechanical, see below |
| `synthesized: ComponentPlan[]` | Target primitives your contract does **not** contain (Text, Column, …). dspack describes a component library, not a layout system; renderable surfaces need structure, so you synthesize it — and it is recorded as a fidelity finding, never smuggled in | **judgment** |
| `casualtyComponents` | Contract components with no faithful target representation: `{dspackId, attempted, class, reason}` — documented and warned, not emitted | **judgment** |
| `intentionallyOmitted` | Ids deliberately not mapped (not casualties either). Must stay documented, never silent | **judgment** |
| `surfaceSynthesis` | Which synthesized primitives the surface emitter uses for text leaves (`textComponent`/`textProp`) and for wrapping multiple children in single-child slots (`wrapComponent`/`wrapChildrenProp`) | mechanical once `synthesized` is decided |

Inside each `ComponentPlan`:

- `a2ui` / `dspackId` — target name and source id (`dspackId` omitted for
  pure synthesized primitives). `commons` composes shared `$defs`;
  `required` lists required target properties; `structural` declares
  target-native slots (each with a `synthNote` owning up to the synthesis).
- `propMap` — per-prop projection: target name, `kind`, optional
  `targetEnum` and `valueMap`. **A many-to-one `valueMap` is lossy — that
  is a judgment call; make it consciously and let the warning stand.**
- `surfacePlan` (`SurfacePlanDirectives`) — how a governed surface node
  projects onto the emitted component: `textProp`/`textChildProp` for text,
  `childProp`/`childrenProp` for children, `actionProp` to synthesize a
  declarative Action, `subText`/`subButtonText` to flatten compound
  sub-content into props, `structuralPassthrough`, and the named strategies
  `subTable` (tabular subtree → caption/columns/rows; cells flatten to
  subtree text, a documented loss) and `subFlatten`
  (`transparent` groupings splice children; `asText` sub-components become
  text primitives). Compound composition the target cannot represent is
  flattened *here*, visibly — never silently.
- `subCoverage` — for compound components, **every** contract sub-component
  id must be classified: which prop consumes it, "transparent grouping", or
  `dropped: <why>`. A parent mapping never implies its subs are supported;
  for in-repo profiles the parity suite fails on unclassified subs, and the
  discipline is worth keeping externally too.

For the **json-render** target the profile is much thinner
(`JsonRenderProfile`): optional `nameOverrides` for PascalCase collisions
and `intentionallyOmitted` — same never-silent rule. Most of the mapping is
mechanical there because json-render catalogs are generated from the
contract model directly.

## The three judgment calls

Everything else is bookkeeping. These three decide the fidelity story, and
they are yours, not the tool's:

1. **What gets synthesized** — which target primitives you add that the
   contract doesn't have, so surfaces are renderable at all.
2. **What is a casualty** — which components you decline to fake, with a
   written reason (`attempted` records what you tried).
3. **How compounds flatten** — what survives when composition meets a
   props-based protocol, per sub-component, in `subCoverage` and the
   `surfacePlan` directives.

The design stance mirrors the contract side: losses are **declared**, in
data, with reasons — a profile that silently drops things is a bug even
when it renders.

## Validating your profile

```ts
import { transform, emitSurface } from "@aestheticfunction/dspack-emit";

const { catalog, validation } = transform(doc, "1.0", surfaceMessages, yourProfile);
// validation carries the gate results: schema-compile (A1),
// catalog-shape meta-schema (A2), instance validation (A3).

const { messages, warnings } = emitSurface(surface, doc, { profile: yourProfile });
// warnings are your declared losses showing up in practice — read them.
```

Emit your contract's own worked examples (`examples[]` from the contract)
through `emitSurface` and treat any error as a profile gap: the studio does
exactly this at build time, so every example in the contract is proven
emittable. Gate details and CLI equivalents are in the
[README](../README.md); the shadcn casualty rationale that motivates the
directive set is in [MAPPING.md](./MAPPING.md).

## Profile v2 — the primitive language

v1's ten surface-plan directives are **compatibility syntax**: they keep
loading and emitting byte-identically, indefinitely, and everything above this
section still describes them. New profiles should be authored in **v2**
(`"profileVersion": "2"`), which spells the transformation model directly —
three constructs instead of ten directives.

Every plan answers three questions:

- **Identity** — does a node become an instance, and as which component?
  (`a2ui`, plus per-sub dispositions under `surface.subs`)
- **Routing** — for each piece of its subtree, where does it land?
  (`surface.routes`)
- **Repetition** — when a sub-structure repeats, how does it become an array?
  (`surface.collects`)

```jsonc
{
  "a2ui": "AlertDialog",
  "dspackId": "alert-dialog",
  "commons": ["ComponentCommon"],
  "structural": { /* … declared A2UI-side slots, exactly as in v1 … */ },
  "required": ["triggerLabel", "title", "action"],
  "surface": {
    "routes": [
      { "from": ["sub(alert-dialog-title).text"], "to": "prop:title" },
      { "from": ["sub(alert-dialog-trigger).label",
                 "sub(alert-dialog-trigger).firstText"], "to": "prop:triggerLabel" },
      { "from": ["synthesized.action"], "to": "action:action" }
    ]
  }
}
```

**Selectors** (closed set — there is no expression language, no JSON paths,
no predicates): `self.text`, `self.props.<prop>`,
`sub(<id>|…).text` / `.label` / `.firstText` / `.subtreeText`,
`sub(<id>|…).label.props.<prop>` (routes only, 0.10.0),
`children`, `synthesized.action`.

**Property reads** (0.10.0). Two route forms read a property instead of
text:

- `sub(<id>).label.props.<prop>` reads a property of the component
  `sub(<id>).label` reads: the first label-bearing descendant inside the sub.
  Same component, same predicate, never an incidental descendant. Some
  label-bearing component of the contract must declare the property.
- `self.props.<prop>` with `valueMap`, `default` or `requires` reads the node's
  own declared property. The contract must declare it on the component. A
  `self.props` route with none of those fields is the verbatim read it always
  was, unchanged.

A property read is a read, not a consumption: it resolves no sub's coverage,
claims nothing from a slot region, and takes exactly one selector. It writes
after consumption, so it can never decide which sibling a consuming route
takes. Only property reads may carry:

- `valueMap`: source value to destination value. A value with no entry passes
  through unchanged; it is never silently defaulted.
- `default`: written only when the named component exists and does not state
  the property. With no such component the destination stays absent.
- `requires: "sub(<id>|…)"`, on a `self.props` read only: the read writes
  nothing, neither the stated value nor the default, unless the node's subtree
  (the node itself excluded) holds one of those sub-components. The scope is
  the one `sub(<id>).text` reads. It is a presence test, never a consumption,
  and it synthesizes nothing. A stated value that does not land is reported
  dropped, with the reason. The contract must declare the named subs.

The destination's enum (a structural slot's `schema.enum`, or the `targetEnum`
of the propMap entry writing that name) closes the vocabulary. Map values and
the default must lie inside it, or the profile refuses at load. A routed value
outside it, or a binding, refuses at emission, naming the route, the selector,
the destination and the value; a stated value is checked before anything else,
so it refuses even where it would not land. A property read with `valueMap`,
`default` or `requires` needs such an enum. For a `self.props` read, every value
the contract allows for the property must land inside the vocabulary, through
the map or unchanged, or the profile refuses against the contract.

```jsonc
"routes": [
  { "from": ["sub(alert-dialog-trigger).label.props.variant"], "to": "prop:triggerVariant",
    "valueMap": { "default": "primary", "secondary": "secondary", "outline": "outline",
                  "destructive": "destructive", "ghost": "ghost", "link": "link" },
    "default": "primary" },
  // The confirm action has no Button to read, and a sub-component carries no
  // properties, so the contract declares alert-dialog.props.actionVariant.
  { "from": ["self.props.actionVariant"], "to": "prop:confirmVariant",
    "valueMap": { "default": "primary", "secondary": "secondary", "outline": "outline",
                  "destructive": "destructive", "ghost": "ghost", "link": "link" },
    "default": "primary", "requires": "sub(alert-dialog-action)" }
]
```

There is no `sub(<id>).props.<prop>`: dspack-gen gives a sub-component no
properties, so no contract it accepts could state one. (0.10.0's first
candidate had it; it was withdrawn before release.)

**Report honesty for routed props** (0.10.0, v2 only). A declared contract prop
that a v2 `self.props.<prop>` route reads verbatim is reported `maps-cleanly`
into the route's declared destination, with no `dropped-prop` warning. One read
through a value map, default or `requires` is reported `synthesis-defaults`,
with the map, the default and the condition named. v1
reports are unchanged: a v1 `structuralPassthrough` of a declared prop is
still reported `cannot-represent`, a known v1 limitation kept for byte
compatibility.

**Destinations** (names are literal, never computed): `prop:<name>`,
`textChild:<name>`, `slot:<name>`, `slots:<name>`, `action:<name>`. Every
destination must be declared by the plan — a structural slot or a propMap
target — because gate A3 catches an *omitted* property but silently passes an
*invented* one; load-time checking is where invention dies.

A route's `from` is an **ordered fallback chain**: the first selector that
yields a value wins. All selectors in one route must resolve in the same
write phase, and two same-phase writers on one destination refuse; layered
writers in distinct phases are legal (a passthrough prop beats a harvested
one, deterministically).

**Repetition** collects repeated sub-structures into an array-valued prop.
T2's **item-mode** makes each matching descendant one record whose fields
resolve on the item's own node (`self.text`, `self.props.<prop>`, `self.id`)
— no joins, no sibling reads (a label paired by `htmlFor` is T3's declared
join):

```jsonc
"collects": [
  { "of": ["select-item"], "into": "prop:options", "item": { "label": "self.text" } }
]
```

T4's **slot route** — `sub(x).children` into `slot:name` — turns a named
region's ordered children into instances, the slot carrying the reference
(multi wraps in the profile's wrap component). One region, one slot: no
fallback chains (`sub(a|b).children` refuses), duplicate sources refuse at
load, several instances of the region refuse at emit, zero leave the
destination absent for gate A3. Subs claimed by sibling routes are skipped
inside the region at any dissolution depth, and a slot-routed compound
closes fail-closed — an unclaimed direct child refuses:

```jsonc
"routes": [
  { "from": ["sub(dialog-title).text"], "to": "prop:title" },
  { "from": ["sub(dialog-trigger).label", "sub(dialog-trigger).firstText"], "to": "prop:triggerLabel" },
  { "from": ["sub(dialog-content).children"], "to": "slot:child" },
  { "from": ["sub(dialog-footer).children"], "to": "slot:footer" }
],
"subs": { "dialog-header": "transparent" }
```

T3's **declared key join** pairs a repeated family with a sibling family —
the profile names the relation, the emitter never infers one (no positions,
no nearest-sibling, no similarity). Fields from the joined side may be
item-local selectors or the literal `"children"` (the slot-valued field: the
counterpart's children emit as instances and the record carries the
reference):

```jsonc
"collects": [
  { "of": ["radio-group-item"], "into": "prop:options",
    "item": { "value": "self.id" },
    "join": { "with": ["label"],
              "on": { "left": "self.id", "right": "self.props.htmlFor" },
              "fields": { "label": "self.text" } } },
  { "of": ["tabs-trigger"], "into": "prop:sections",
    "item": { "title": "self.text", "value": "self.id" },
    "join": { "with": ["tabs-content"], "on": { "left": "self.id", "right": "self.id" },
              "fields": { "child": "children" } } }
]
```

Every correctness edge refuses: missing keys, duplicate keys on either side,
zero counterparts (unless `optional: true` relaxes to 0..1 — the absence then
lands with gate A3), and dangling counterparts. Joined data ledgers as
`joined`/maps-cleanly with the key and both endpoints named.

Table-mode expresses the three-level text shape:

```jsonc
"collects": [
  { "of": ["table-header"], "into": "prop:columns", "shape": "flat",
    "row": ["table-row"], "cells": ["table-head", "table-cell"] },
  { "of": ["table-body"],   "into": "prop:rows",    "shape": "records",
    "field": "cells", "row": ["table-row"], "cells": ["table-cell", "table-head"] }
]
```

**Sub dispositions** name what happens to each sub-component the routes and
collects do not consume:

```jsonc
"subs": {
  "card-header":      "transparent",          // dissolves; children rise in place
  "card-title":       { "asText": "h3" },      // re-identifies as the text primitive
  "table-footer":     { "drop": "summary rows have no slot in this shape" }
}
```

**Every sub-component must be accounted for.** A v2 profile whose mapped
compound leaves a sub unresolved — no route consumes it, no collect gathers
it, no disposition dissolves or drops it — refuses to transform, per sub,
with a pathed finding naming the decision to make. (v1 profiles report the
same derivation under coverage instead, and `--strict-coverage` makes it
fatal there.)

**Functions** (v2 only): declare the catalog's check vocabulary as data, and
every `FunctionCall` an instance makes is validated against it — an
undeclared function fails gate A3. Definitions are declarative arg schemas;
implementations live in renderers.

```jsonc
"functions": {
  "matchesRegexp": { "description": "True when the value matches.",
                     "returns": "boolean",
                     "args": { "type": "object",
                               "properties": { "pattern": { "type": "string" } },
                               "required": ["pattern"] } }
}
```

**One language per document.** A v2 document must not carry `surfacePlan` or
`subCoverage`; a v1 document must not carry `surface` or `functions`. The
loader dispatches on `profileVersion` and validates against exactly one of
[profile.v1.schema.json](../src/transform/profile.v1.schema.json) /
[profile.v2.schema.json](../src/transform/profile.v2.schema.json); unknown
versions refuse naming the supported set.

`scaffoldProfile` emits v2: mechanical identities and prop projections,
children/text routes only where the contract's worked examples show them, and
every sub-component surfaced as an explicit unresolved decision that
transform refuses until you make it. The refusal is the point — it is your
work checklist, not an error to silence.

## T1 — transparent identity and control donation

Some components have no visual identity of their own: a `form` wrapper, a
`field` group. A plan may declare its component **transparent** — it emits no
instance, its children rise to the destination its parent would have used,
and it declares no catalog surface (`structural`, `propMap`, `required` stay
empty; routes and collects refuse; no catalog entry is emitted).

```jsonc
{ "a2ui": "Form", "dspackId": "form", "commons": ["ComponentCommon"],
  "structural": {}, "required": [],
  "surface": {
    "transparent": true,
    "subs": {
      "form-field":   "transparent",
      "form-control": "transparent",
      "form-item":    { "transparent": { "donate": [
                          { "from": "sub(form-label).text", "to": "prop:label" } ] } },
      "form-description": { "asText": "caption" },
      "form-message":     { "drop": "validation state is runtime data" }
    } } }
```

**Donation** (`donate`, the constrained `onto: "control"` mechanism) moves a
value harvested inside a dissolving boundary onto that boundary's **single
eligible control** — the unique spliced replacement whose plan declares every
donated destination. The boundary is the scope: attaching the donation to
`form-item` (not `form`) is what lets a three-field form donate three labels
to three inputs. Fail-closed on every edge:

- zero eligible controls refuse; several refuse — donation relocates onto
  one control, never broadcasts;
- eligibility is declared, never guessed;
- donations apply **after** the control's own writes, first-wins: its
  authored content beats inherited context, and the ledger records the true
  outcome either way (`donated`/maps-cleanly, or dropped/lossy);
- nothing to donate is not an error — the destination stays absent and gate
  A3 arbitrates. Relocation, never synthesis.

**Root transparency** is the same semantic statement at the root, resolved by
a general three-case rule (no component is special-cased by name): exactly one
surviving descendant **is** the root, preserving the root invariant
deterministically; several survivors wrap in the synthesized wrap component —
structural *transport*, not a replacement identity; nothing surviving
**refuses**, because fabricating content for an empty root would synthesize
meaning, not structure. All three outcomes are recorded in fidelity and
provenance.

## The transformation ledger and `--strict-surface`

Every emission returns `fidelity` alongside the byte-frozen `messages` and
`warnings`: one entry per transformation, carrying the source path and
selector, the destination (or `"(discarded)"`), the originating profile rule,
the kind (`projected / moved / lifted / flattened / synthesized / wrapped /
dropped / deduplicated`), and a class from the shared taxonomy
(`maps-cleanly / synthesis-defaults / lossy / cannot-represent`).

Four outcomes stay distinguishable, by construction:

| outcome | how it reads |
|---|---|
| emitted cleanly | messages present; no `lossy`/`cannot-represent` entries |
| emitted with loss | messages present; the losses are named in `fidelity` |
| refused | `EmitSurfaceError` / `ProfileContractError` — nothing emitted |
| strict-failed | `--strict-surface` exit 5; the emitted artifact is still written and is **byte-identical** to the non-strict run |

`--strict-surface` never alters emitted content — it only decides whether
configured fidelity classes are acceptable. Bare, it fails `lossy` and
`cannot-represent`; `--strict-surface=lossy,synthesis-defaults` tightens it;
an unknown class is a usage error. Without the flag the ledger still prints:
loss is never invisible, the flag only makes it fatal.

## Ordering doctrine

Route and diagnostic ordering are **explicit** because object-key order and
warning order are observable in deterministic artifacts. A route's write
phase is derived from what it reads (never authored, never declaration
position); diagnostics and fidelity sort by declared `(path, band, phase,
rule)` keys. Compatibility goldens must never be re-baselined merely because
an internal refactor changes incidental execution sequence — a moved digest
is either a regression to fix or an intentional change explained at the pin,
in the same commit.

## The consuming-traversal rule

Compound-consuming routes resolve in **document order as one traversal**:
sibling tree position, not route declaration order, determines which node
claims a destination. This is what consuming a compound *means* — an
alert-dialog writes `triggerLabel` before `title` because the trigger
precedes the content, and it would keep doing so if the routes were declared
in the opposite order. Declaration order among consuming routes affects only
the deterministic tie-break of diagnostics, never the values.

## `x-scaffold.unresolved`

Scaffolds may infer mechanical structure from evidence (worked examples,
declared sub-components) and must surface everything else as questions —
never inventing governance, casualties, joins, donation, or semantic intent.
A scaffolded v2 profile lists every undecided sub-component under
`x-scaffold.unresolved`; the same set is what makes `transform()` refuse,
per sub, until you decide. A scaffold that refuses with a precise unresolved
checklist is preferable to one that emits by guessing.
