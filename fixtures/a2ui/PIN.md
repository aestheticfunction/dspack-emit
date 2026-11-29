# Vendored A2UI 1.0 schemas

The `*.v1_0.json` files here are verbatim copies from the A2UI specification repository (a2ui-project/a2ui) at commit
`36725eee042da90c526f469f94246f96e16fdc35`, the commit dspack-studio's P0 conformance baseline pins (docs/repositioning/protocol-check/p0/pin.json).
Upstream has no specification tags, so a commit is the only stable reference; re-verify and re-vendor at release.

| File | Upstream path |
|---|---|
| `common_types.v1_0.json` | `specification/v1_0/json/common_types.json` |
| `catalog_definition.v1_0.json` | `specification/v1_0/json/catalog_definition.json` |
| `basic-catalog.v1_0.json` | `catalogs/basic/v1/catalog.json` |
| `agent_to_renderer.v1_0.json` | `specification/v1_0/json/agent_to_renderer.json` (test-only: the official 1.0 message schema emitted messages are checked against) |

The 0.9.1 files are unchanged. `src/validate/meta/a2ui-v1_0.ts` mirrors the first two for the browser bundle, and
`src/schema-mirrors.test.ts` keeps each mirror identical to its file here.
