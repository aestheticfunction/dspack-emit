// Emit Composer's two packaged references (Astryx, shadcn/ui v3) at both A2UI versions with THIS checkout's build,
// in the shape dspack-studio's P0 checks read (WORK/emitted-<ref>.json). A copy of dspack-studio's
// docs/repositioning/protocol-check/emit-all.mjs with one change: the library is ../../dist, not Composer's pinned copy.
//   node emit-composer.mjs STUDIO WORK
import { readFileSync, writeFileSync } from "node:fs";
const [repo, out] = process.argv.slice(2);
const emit = await import(new URL("../../dist/index.js", import.meta.url).href);
const refs = {
  astryx: ["apps/composer/astryx-project/astryx.dspack.json", "apps/composer/astryx-project/astryx.profile.json"],
  "shadcn-v3": ["apps/composer/shadcn-v3-project/shadcn-ui.dspack.json", "apps/composer/shadcn-v3-project/shadcn-v3.profile.json"],
};
for (const [name, [c, p]] of Object.entries(refs)) {
  const doc = JSON.parse(readFileSync(`${repo}/${c}`, "utf8"));
  const profile = emit.loadProfile(JSON.parse(readFileSync(`${repo}/${p}`, "utf8")));
  const result = { name, catalogs: {}, surfaces: [] };
  for (const v of ["0.9.1", "1.0"]) {
    const t = emit.transformFromJson(doc, { a2uiVersion: v, profile });
    result.catalogs[v] = t.catalog;
    result["gates_" + v] = t.validation ? Object.fromEntries(Object.entries(t.validation).map(([k, g]) => [k, g?.pass ?? g?.ok ?? g])) : null;
  }
  // Each worked example in the default protocol (0.9.1), and, where the build supports it, in 1.0 from the same
  // emitter (P1b: emitSurface({ a2uiVersion })).
  const v1 = typeof emit.a2uiDialect === "function";
  if (v1) result["surfaces_1.0"] = [];
  for (const ex of doc.examples ?? []) {
    const surfaceId = ex.id.replace(/[^a-z0-9]+/g, "_");
    try {
      const r = emit.emitSurface(ex.surface, doc, { profile, surfaceId });
      result.surfaces.push({ id: ex.id, messages: r.messages, warnings: r.warnings.length });
    } catch (e) {
      result.surfaces.push({ id: ex.id, refused: String(e.message ?? e).slice(0, 200) });
    }
    if (v1) {
      try {
        const r = emit.emitSurface(ex.surface, doc, { profile, surfaceId, a2uiVersion: "1.0" });
        result["surfaces_1.0"].push({ id: ex.id, messages: r.messages, warnings: r.warnings.map((w) => w.code) });
      } catch (e) {
        result["surfaces_1.0"].push({ id: ex.id, refused: String(e.message ?? e).slice(0, 200) });
      }
    }
  }
  // The real shadcn/ui v3 ARIA cases, beside its worked examples: a Skeleton hidden from assistive technology.
  if (v1 && name === "shadcn-v3") {
    const probe = { dspackSurface: "0.1", system: doc.name, intent: "loading-placeholder", root: { component: "skeleton", props: { className: "h-4 w-[250px]", "aria-hidden": true } } };
    try {
      const r = emit.emitSurface(probe, doc, { profile, surfaceId: "probe_skeleton", a2uiVersion: "1.0" });
      result["surfaces_1.0"].push({ id: "probe.skeleton-hidden", messages: r.messages, warnings: r.warnings.map((w) => w.code) });
    } catch (e) {
      result["surfaces_1.0"].push({ id: "probe.skeleton-hidden", refused: String(e.message ?? e).slice(0, 200) });
    }
  }
  writeFileSync(`${out}/emitted-${name}.json`, JSON.stringify(result, null, 1));
  console.log(name, "surfaces", result.surfaces.length, "refused", result.surfaces.filter((s) => s.refused).length);
}
