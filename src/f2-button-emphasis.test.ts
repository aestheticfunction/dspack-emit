/**
 * F2: carrying button emphasis (dspack-studio's F2 design, E1 to E7).
 *
 * The shadcn/ui contract already states every Button's emphasis, and states a trigger's emphasis on the Button inside
 * the trigger. A profile could not read either: its selectors read a sub-component's text, label and children, never a
 * property. These tests are the behaviours the release adds, written against the production shadcn/ui v3 pair: the eval
 * contract (byte-identical to dspack-studio's) and dspack-studio's production profile, which is the eval fixture with
 * its four unresolved families declared casualties (tooltip, accordion, breadcrumb, pagination; reasons verbatim). F2's
 * contract and profile edits are applied in memory:
 *
 *   E1  sub(<id>).props.<prop>        a sub-component's own declared property
 *   E2  sub(<id>).label.props.<prop>  a property of the label-bearing component inside a sub, the one sub(<id>).label reads
 *   E3  route valueMap and default    the default applies only when the component exists and lacks the property
 *   E4  closed vocabulary             a routed value outside the destination's enum is refused, naming route and value
 *   E5  report honesty                a v2 route's read of a declared prop is mapped, not cannot-represent
 *   E6  profile version 2             unchanged; an older emitter refuses the new selectors at load
 *   E7  byte identity                 profiles using none of the above emit exactly what they did (locked below)
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { transform } from "./transform/index.js";
import { emitSurface, EmitSurfaceError } from "./targets/a2ui/surface.js";
import { loadProfile, ProfileLoadError } from "./transform/profile-load.js";
import { ProfileContractError } from "./transform/validate-v2.js";
import { parseSurfaceV2 } from "./transform/parse-v2.js";
import { referencedSubs } from "./transform/model.js";
import type { DspackDoc, DspackSurface } from "./types.js";

const repo = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const read = (p: string) => JSON.parse(readFileSync(repo(p), "utf8"));
type Doc = DspackDoc & { examples: Array<{ id: string; surface: DspackSurface }> };
type Plan = Record<string, any> & { dspackId?: string };

const baseContract = read("eval/shadcn-v3.dspack.json") as Doc;
/** dspack-studio's production shadcn-v3 profile: the eval fixture with its four open families declared casualties. */
const CASUALTIES = [
  { dspackId: "tooltip", attempted: "Tooltip", class: "cannot-represent", reason: "Hover/focus-revealed label; A2UI names no hover or visibility event in client_to_server, so two renderers could not agree which event reveals it (blocked upstream on A2UI)." },
  { dspackId: "accordion", attempted: "Accordion", class: "cannot-represent", reason: "Repeated item with nested named parts (trigger+content inside each accordion-item), no cross-sibling key — a per-item part-extraction shape the shipped Identity/Routing/Repetition vocabulary does not yet express (dspack-emit#34). Declared a casualty until that shape is a measured blocker." },
  { dspackId: "breadcrumb", attempted: "Breadcrumb", class: "cannot-represent", reason: "A trail of anchor links with aria-current; A2UI has openUrl but no anchor/href/nav-landmark vocabulary, so the link semantics cannot be represented (blocked upstream on A2UI)." },
  { dspackId: "pagination", attempted: "Pagination", class: "cannot-represent", reason: "Page-by-page navigation built from anchor links; same missing anchor vocabulary as breadcrumb (blocked upstream on A2UI)." },
];
const baseProfile = (() => {
  const p = read("eval/shadcn-v3.eval.profile.json");
  const open = new Set(CASUALTIES.map((c) => c.dspackId));
  p.components = p.components.filter((c: Plan) => !open.has(c.dspackId!));
  p.casualtyComponents = CASUALTIES;
  delete p["x-scaffold"];
  delete p["x-eval"];
  return p;
})();

const SIX = ["primary", "secondary", "outline", "destructive", "ghost", "link"];
const VMAP = { default: "primary", secondary: "secondary", outline: "outline", destructive: "destructive", ghost: "ghost", link: "link" };
const slot = (description: string) => ({ schema: { type: "string", enum: SIX }, description, synthNote: "F2: the design's emphasis, not data" });
const plan = (p: { components: Plan[] }, id: string) => p.components.find((c) => c.dspackId === id)!;

/** F2's contract edit: alert-dialog-action declares Button's six variants; the two delete confirmations state theirs. */
function f2Contract(): Doc {
  const doc = structuredClone(baseContract) as Doc & { components: Record<string, any> };
  const action = doc.components["alert-dialog"].composition.subComponents.find((s: { id: string }) => s.id === "alert-dialog-action");
  action.props = { variant: structuredClone(doc.components.button.props.variant) };
  for (const id of ["ex.delete-project-confirmation", "ex.delete-account-confirmation"]) {
    walk(doc.examples.find((e) => e.id === id)!.surface.root, (n) => {
      if (n.component === "alert-dialog-action") n.props = { ...(n.props ?? {}), variant: "destructive" };
    });
  }
  return doc;
}

/** F2's profile edits: six one-to-one Button values; triggerVariant on both dialogs; confirmVariant on AlertDialog. */
function f2ProfileJson(mutate?: (p: any) => void): any {
  const p = structuredClone(baseProfile);
  Object.assign(plan(p, "button").propMap.variant, { targetEnum: SIX, valueMap: VMAP, default: "primary" });
  const ad = plan(p, "alert-dialog");
  ad.structural.triggerVariant = slot("Emphasis of the trigger, from the Button inside alert-dialog-trigger.");
  ad.structural.confirmVariant = slot("Emphasis of the confirm action, from alert-dialog-action's declared variant.");
  ad.surface.routes.push(
    { from: ["sub(alert-dialog-trigger).label.props.variant"], to: "prop:triggerVariant", valueMap: VMAP, default: "primary" },
    { from: ["sub(alert-dialog-action).props.variant"], to: "prop:confirmVariant", valueMap: VMAP, default: "primary" },
  );
  const dlg = plan(p, "dialog");
  dlg.structural.triggerVariant = slot("Emphasis of the trigger, from the Button inside dialog-trigger.");
  dlg.surface.routes.push({ from: ["sub(dialog-trigger).label.props.variant"], to: "prop:triggerVariant", valueMap: VMAP, default: "primary" });
  mutate?.(p);
  return p;
}

function walk(n: any, visit: (n: any) => void): void {
  visit(n);
  for (const c of n.children ?? []) walk(c, visit);
}

const VERSIONS = ["0.9.1", "1.0"] as const;
const instances = (messages: unknown[]) =>
  (messages as Array<Record<string, any>>).flatMap((m) => m.updateComponents?.components ?? []) as Array<Record<string, any>>;
const exampleRoot = (doc: Doc, id: string) => structuredClone(doc.examples.find((e) => e.id === id)!.surface.root) as any;
const surfaceOf = (doc: Doc, root: unknown, intent = "overlay-task"): DspackSurface =>
  ({ dspackSurface: "0.1", system: doc.name as string, intent, root }) as DspackSurface;
const emitRoot = (doc: Doc, root: unknown, profileJson = f2ProfileJson(), a2uiVersion: "0.9.1" | "1.0" = "0.9.1") =>
  emitSurface(surfaceOf(doc, root), doc, { profile: loadProfile(profileJson), a2uiVersion });
const the = (messages: unknown[], component: string) => instances(messages).find((c) => c.component === component)!;

describe("E1: a sub-component's own declared property", () => {
  it("the spelling loads (0.9.0 refused it: the selector grammar read no property)", () => {
    expect(() => loadProfile(f2ProfileJson())).not.toThrow();
  });

  for (const v of VERSIONS) {
    it(`A2UI ${v}: a declared destructive confirm is emitted destructive; its words still land in confirmLabel`, () => {
      const doc = f2Contract();
      const { messages } = emitSurface(doc.examples.find((e) => e.id === "ex.delete-project-confirmation")!.surface, doc, {
        profile: loadProfile(f2ProfileJson()),
        a2uiVersion: v,
      });
      const ad = the(messages, "AlertDialog");
      expect(ad.confirmVariant).toBe("destructive");
      expect(ad.confirmLabel).toBe("Delete project and all data");
    });
  }

  it("reading a property consumes nothing: a plan whose only route reads a sub's property keeps emitting its children", () => {
    const model = parseSurfaceV2(
      { routes: [{ from: ["sub(card-header).props.variant"], to: "prop:tone" }] } as any,
      { a2ui: "Card", dspackId: "card", commons: [], structural: { tone: { schema: { type: "string" }, description: "", synthNote: "" } }, required: [] } as any,
      "/components/0/surface",
    );
    expect(model.consumesSubtree).toBe(false);
    expect(referencedSubs(model).has("card-header")).toBe(false);
  });

  it("a property the sub-component does not declare is refused against the contract", () => {
    const json = f2ProfileJson((p) => {
      plan(p, "alert-dialog").surface.routes.find((r: any) => r.to === "prop:confirmVariant").from = ["sub(alert-dialog-action).props.size"];
    });
    expect(() => transform(f2Contract(), "0.9.1", { messages: [] }, loadProfile(json))).toThrow(ProfileContractError);
    expect(() => transform(f2Contract(), "0.9.1", { messages: [] }, loadProfile(json))).toThrow(/alert-dialog-action.*size/);
  });

  it("a sub-component the compound does not declare is refused against the contract", () => {
    const json = f2ProfileJson((p) => {
      plan(p, "alert-dialog").surface.routes.find((r: any) => r.to === "prop:confirmVariant").from = ["sub(dialog-close).props.variant"];
    });
    expect(() => transform(f2Contract(), "0.9.1", { messages: [] }, loadProfile(json))).toThrow(/dialog-close/);
  });

  it("takes exactly one selector: a property read has no fallback chain", () => {
    const json = f2ProfileJson((p) => {
      plan(p, "alert-dialog").surface.routes.find((r: any) => r.to === "prop:confirmVariant").from = [
        "sub(alert-dialog-action).props.variant",
        "sub(alert-dialog-cancel).props.variant",
      ];
    });
    expect(() => loadProfile(json)).toThrow(/exactly one selector/);
  });
});

describe("E2: a property of the label-bearing component inside a sub-component", () => {
  for (const v of VERSIONS) {
    it(`A2UI ${v}: each trigger carries its own Button's emphasis`, () => {
      const doc = f2Contract();
      const profile = loadProfile(f2ProfileJson());
      const emitted = (id: string, component: string) =>
        the(emitSurface(doc.examples.find((e) => e.id === id)!.surface, doc, { profile, a2uiVersion: v }).messages, component);
      expect(emitted("ex.delete-project-confirmation", "AlertDialog").triggerVariant).toBe("destructive");
      expect(emitted("ex.delete-account-confirmation", "AlertDialog").triggerVariant).toBe("destructive");
      // Invite people's Button states no variant: shadcn/ui's default, written explicitly.
      expect(emitted("ex.invite-teammates-dialog", "Dialog").triggerVariant).toBe("primary");
    });
  }

  it("reads the component sub(<id>).label reads, never an incidental descendant that happens to carry the property", () => {
    const doc = f2Contract();
    const root = exampleRoot(doc, "ex.delete-account-confirmation");
    walk(root, (n) => {
      if (n.component === "alert-dialog-trigger") {
        // A badge carrying a variant before the Button: not label-bearing, so not the trigger's emphasis.
        n.children = [{ component: "badge", props: { variant: "secondary" }, text: "New" }, ...n.children];
      }
    });
    const ad = the(emitRoot(doc, root).messages, "AlertDialog");
    expect(ad.triggerLabel).toBe("Delete account");
    expect(ad.triggerVariant).toBe("destructive");
  });
});

describe("E3: a route's value map and default", () => {
  it("maps the source vocabulary onto the destination's: shadcn/ui's 'default' becomes 'primary'", () => {
    const doc = f2Contract();
    const root = exampleRoot(doc, "ex.delete-account-confirmation");
    walk(root, (n) => {
      if (n.component === "alert-dialog-action") n.props = { variant: "default" };
    });
    expect(the(emitRoot(doc, root).messages, "AlertDialog").confirmVariant).toBe("primary");
  });

  it("the default applies when the component exists and lacks the property", () => {
    const doc = f2Contract();
    const root = exampleRoot(doc, "ex.delete-account-confirmation");
    walk(root, (n) => {
      if (n.component === "alert-dialog-action") delete n.props;
    });
    expect(the(emitRoot(doc, root).messages, "AlertDialog").confirmVariant).toBe("primary");
  });

  it("with no such component the destination stays absent: a dialog without a trigger has no triggerVariant", () => {
    const doc = f2Contract();
    const root = exampleRoot(doc, "ex.invite-teammates-dialog");
    root.children = root.children.filter((c: any) => c.component !== "dialog-trigger");
    const dlg = the(emitRoot(doc, root).messages, "Dialog");
    expect(dlg).toBeDefined();
    expect("triggerVariant" in dlg).toBe(false);
  });

  it("a value map or default on a route that reads no sub-component property is refused at load", () => {
    const json = f2ProfileJson((p) => {
      plan(p, "alert-dialog").surface.routes.find((r: any) => r.to === "prop:title").valueMap = { a: "b" };
    });
    expect(() => loadProfile(json)).toThrow(/valueMap and default apply only/);
  });

  it("a value map or default outside the destination's enum is refused at load", () => {
    const badMap = f2ProfileJson((p) => {
      plan(p, "alert-dialog").surface.routes.find((r: any) => r.to === "prop:confirmVariant").valueMap = { ...VMAP, link: "underline" };
    });
    expect(() => loadProfile(badMap)).toThrow(/'underline'.*confirmVariant/);
    const badDefault = f2ProfileJson((p) => {
      plan(p, "alert-dialog").surface.routes.find((r: any) => r.to === "prop:confirmVariant").default = "default";
    });
    expect(() => loadProfile(badDefault)).toThrow(/'default'.*confirmVariant/);
  });
});

describe("E4: the vocabulary is closed at emission", () => {
  for (const v of VERSIONS) {
    it(`A2UI ${v}: a routed value outside the destination's enum is refused, naming the route and the value`, () => {
      const doc = f2Contract();
      const root = exampleRoot(doc, "ex.delete-account-confirmation");
      walk(root, (n) => {
        if (n.component === "alert-dialog-action") n.props = { variant: "fancy" };
      });
      let error: unknown;
      try {
        emitRoot(doc, root, f2ProfileJson(), v);
      } catch (e) {
        error = e;
      }
      expect(error).toBeInstanceOf(EmitSurfaceError);
      const message = String((error as Error).message);
      expect(message).toContain("sub(alert-dialog-action).props.variant");
      expect(message).toContain("confirmVariant");
      expect(message).toContain('"fancy"');
      expect(message).toMatch(/v2:routes\/\d+/);
    });
  }

  it("never passes an off-vocabulary value through unmapped: without a map entry it is refused, not defaulted", () => {
    const doc = f2Contract();
    const root = exampleRoot(doc, "ex.delete-account-confirmation");
    walk(root, (n) => {
      if (n.component === "alert-dialog-action") n.props = { variant: "link" };
    });
    // Drop 'link' from the map and the enum: the value reaches neither, so the emission must refuse.
    const json = f2ProfileJson((p) => {
      const ad = plan(p, "alert-dialog");
      const route = ad.surface.routes.find((r: any) => r.to === "prop:confirmVariant");
      route.valueMap = Object.fromEntries(Object.entries(VMAP).filter(([k]) => k !== "link"));
      ad.structural.confirmVariant.schema.enum = SIX.filter((x) => x !== "link");
    });
    expect(() => emitRoot(doc, root, json)).toThrow(/"link"/);
  });
});

describe("E5: the report counts a v2 route's read of a declared property as mapped", () => {
  // The probe's case (dspack-studio F2 evidence, item 1): Switch.checked carried by a structural slot declared
  // DynamicBoolean, routed from self.props.checked. 0.9.0's report called it cannot-represent and warned
  // dropped-prop:switch.checked, which is false: the value is carried.
  // Independent of E1 to E4: the production profile with only this change.
  const dynamicSwitch = () => {
    const p = structuredClone(baseProfile);
    const sw = plan(p, "switch");
    delete sw.propMap.checked;
    sw.structural.checked = { schema: { $ref: "#/$defs/DynamicBoolean" }, description: "On/off state; bindable.", synthNote: "C5c" };
    sw.surface = { routes: [{ from: ["self.props.checked"], to: "prop:checked" }] };
    return p;
  };

  for (const v of VERSIONS) {
    it(`A2UI ${v}: mapped, with a class other than cannot-represent, and no dropped-prop warning`, () => {
      const out = transform(baseContract, v, { messages: [] }, loadProfile(dynamicSwitch()));
      const entry = out.mapping.fidelity.find((e) => e.source === "components.switch.props.checked")!;
      expect(entry.class).not.toBe("cannot-represent");
      expect(entry.target).toBe("components.Switch.properties.checked");
      expect(entry.note).toMatch(/route/);
      expect(out.mapping.warnings.map((w) => w.code)).not.toContain("dropped-prop:switch.checked");
    });
  }
});

describe("E6: the profile version stays 2", () => {
  it("F2's profile is a version 2 profile", () => {
    expect(f2ProfileJson().profileVersion).toBe("2");
    expect(loadProfile(f2ProfileJson()).language).toBe("v2");
  });

  it("a misspelled property selector is still refused at load, never reinterpreted", () => {
    const json = f2ProfileJson((p) => {
      plan(p, "alert-dialog").surface.routes.find((r: any) => r.to === "prop:confirmVariant").from = ["sub(alert-dialog-action).prop.variant"];
    });
    expect(() => loadProfile(json)).toThrow(ProfileLoadError);
  });
});

/**
 * E7: a lock taken at 0.9.0 (86b55d5) on the production shadcn/ui v3 pair above, which uses none of E1 to E5. Catalogs, reports (less their timestamp) and every example's messages and
 * warnings, at both versions. Other packaged pairs are pinned by byte-neutral.test.ts, which this release leaves
 * untouched.
 */
describe("E7: profiles that use none of E1 to E5 emit what 0.9.0 emitted", () => {
  const digest = (value: unknown) => createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex").slice(0, 16);
  const LOCK: Record<string, string> = {
    "catalog/0.9.1": "36f88c36c8e0c290",
    "report.json/0.9.1": "732c4582dddd5bfa",
    "report.md/0.9.1": "6a6f9253dc7de43e",
    "examples/0.9.1": "a44ff04881e4be85",
    "catalog/1.0": "2c0afa1dd4384c94",
    "report.json/1.0": "4f120da6225db8a6",
    "report.md/1.0": "b4b4f2ebf14203c1",
    "examples/1.0": "1ac3be57ac556af2",
  };
  for (const v of VERSIONS) {
    it(`A2UI ${v}`, () => {
      const profile = loadProfile(structuredClone(baseProfile));
      const out = transform(baseContract, v, { messages: [] }, profile);
      const { generatedAt: _t, ...reportJson } = out.report.json as Record<string, unknown>;
      const examples = baseContract.examples.map((e) => {
        try {
          const r = emitSurface(e.surface, baseContract, { profile, a2uiVersion: v });
          return { id: e.id, messages: r.messages, warnings: r.warnings, fidelity: r.fidelity };
        } catch (err) {
          return { id: e.id, refused: String((err as Error).message) };
        }
      });
      const got = {
        [`catalog/${v}`]: digest(out.catalog),
        [`report.json/${v}`]: digest(reportJson),
        [`report.md/${v}`]: digest(out.report.md),
        [`examples/${v}`]: digest(examples),
      };
      for (const [k, d] of Object.entries(got)) expect(d, k).toBe(LOCK[k]);
    });
  }
});
