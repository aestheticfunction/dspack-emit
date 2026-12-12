/**
 * F2: carrying button emphasis (dspack-studio's F2 design, as revised by the owner's decision F2-L = L1).
 *
 * The shadcn/ui contract already states every Button's emphasis, and states a trigger's emphasis on the Button inside
 * the trigger. A profile could not read either: its selectors read a sub-component's text, label and children, never a
 * property, and a self.props read passed its value through unmapped and unchecked. The confirm action's emphasis has no
 * Button to read at all: shadcn/ui styles AlertDialogAction with className={buttonVariants({ variant })}, and dspack-gen
 * gives a sub-component no properties (lint refuses one; the generation grammar has no branch for one). So under L1 the
 * designer states it on the alert-dialog compound, as actionVariant, and the profile reads it there.
 *
 * These tests are the behaviours the release adds, written against the production shadcn/ui v3 pair: the eval
 * contract (byte-identical to dspack-studio's) and dspack-studio's production profile, which is the eval fixture with
 * its four unresolved families declared casualties (tooltip, accordion, breadcrumb, pagination; reasons verbatim). F2's
 * contract and profile edits are applied in memory:
 *
 *   L1  self.props.<prop> + valueMap/default/requires   the compound's own declared property, mapped, defaulted only
 *                                                       when 'requires' finds the named sub-component, closed (E3, E4)
 *   E2  sub(<id>).label.props.<prop>  a property of the label-bearing component inside a sub, the one sub(<id>).label reads
 *   E3  route valueMap and default    the default applies only when the component exists and lacks the property
 *   E4  closed vocabulary             a routed value outside the destination's enum is refused, naming route and value
 *   E5  report honesty                a v2 route's read of a declared prop is mapped, not cannot-represent
 *   E6  profile version 2             unchanged; an older emitter refuses the new route fields at load
 *   E7  byte identity                 profiles using none of the above emit exactly what they did (locked below)
 *
 * E1 (sub(<id>).props.<prop>, a sub-component's own property) is withdrawn under L1. It never shipped: no contract
 * dspack-gen accepts can state the value it would read, so its spelling is refused at load like any unknown selector.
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

/** L1's representational note: DSPack states on the compound what shadcn/ui applies to the action through its class. */
const ACTION_VARIANT_DRIFT =
  "shadcn/ui 3.2.0's AlertDialog takes no such prop: AlertDialogAction is styled with className={buttonVariants({ variant })}. " +
  "DSPack declares that variant on the compound because a sub-component carries no properties.";

/** F2's contract edit (L1): alert-dialog declares actionVariant with Button's six variants; both deletes state theirs. */
function f2Contract(): Doc {
  const doc = structuredClone(baseContract) as Doc & { components: Record<string, any> };
  const ad = doc.components["alert-dialog"];
  ad.props = {
    ...ad.props,
    actionVariant: {
      ...structuredClone(doc.components.button.props.variant),
      description: "Emphasis of the confirm action (alert-dialog-action), stated by the designer. Use destructive for irreversible actions.",
      "x-drift": ACTION_VARIANT_DRIFT,
    },
  };
  for (const id of ["ex.delete-project-confirmation", "ex.delete-account-confirmation"]) {
    walk(doc.examples.find((e) => e.id === id)!.surface.root, (n) => {
      if (n.component === "alert-dialog") n.props = { ...(n.props ?? {}), actionVariant: "destructive" };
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
  ad.structural.confirmVariant = slot("Emphasis of the confirm action, from the compound's declared actionVariant.");
  ad.surface.routes.push(
    { from: ["sub(alert-dialog-trigger).label.props.variant"], to: "prop:triggerVariant", valueMap: VMAP, default: "primary" },
    { from: ["self.props.actionVariant"], to: "prop:confirmVariant", valueMap: VMAP, default: "primary", requires: "sub(alert-dialog-action)" },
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
const confirmRoute = (p: any) => plan(p, "alert-dialog").surface.routes.find((r: any) => r.to === "prop:confirmVariant");
const triggerRoute = (p: any) => plan(p, "alert-dialog").surface.routes.find((r: any) => r.to === "prop:triggerVariant");
function nodeOf(root: any, component: string): any {
  let hit: any;
  walk(root, (n) => {
    if (hit === undefined && n.component === component) hit = n;
  });
  return hit;
}
/** The delete-account example's root, with its alert-dialog (and the root) handed to `mutate`. */
function deleteAccount(doc: Doc, mutate?: (dialog: any, root: any) => void): any {
  const root = exampleRoot(doc, "ex.delete-account-confirmation");
  mutate?.(nodeOf(root, "alert-dialog"), root);
  return root;
}
/** Removes the confirm action from a dialog, keeping its cancel. */
function removeAction(dialog: any): void {
  walk(dialog, (n) => {
    if (n.children) n.children = n.children.filter((c: any) => c.component !== "alert-dialog-action");
  });
}
function setActionText(dialog: any, text: string): void {
  walk(dialog, (n) => {
    if (n.component === "alert-dialog-action") n.text = text;
  });
}
const refusal = (run: () => unknown): Error => {
  try {
    run();
  } catch (e) {
    return e as Error;
  }
  throw new Error("expected a refusal; the call succeeded");
};

describe("L1: the confirm's emphasis is the alert-dialog compound's own declared property", () => {
  it("the spelling loads: a self.props read with a value map, a default and requires (0.10.0's first candidate refused it)", () => {
    expect(() => loadProfile(f2ProfileJson())).not.toThrow();
  });

  for (const v of VERSIONS) {
    it(`A2UI ${v}: a declared destructive confirm is emitted destructive, and the confirmation is otherwise exactly today's`, () => {
      const doc = f2Contract();
      const example = (d: Doc) => d.examples.find((e) => e.id === "ex.delete-project-confirmation")!.surface;
      const { messages, warnings } = emitSurface(example(doc), doc, { profile: loadProfile(f2ProfileJson()), a2uiVersion: v });
      const ad = the(messages, "AlertDialog");
      expect(ad.confirmVariant).toBe("destructive");
      expect(ad.confirmLabel).toBe("Delete project and all data");
      // Carried, so not reported dropped.
      expect(warnings.filter((w) => w.message.includes("actionVariant"))).toEqual([]);
      // Words, action and every other property are what the production pair emits for the unedited example today.
      const today = the(
        emitSurface(example(baseContract), baseContract, { profile: loadProfile(structuredClone(baseProfile)), a2uiVersion: v }).messages,
        "AlertDialog",
      );
      const { confirmVariant: _c, triggerVariant: _t, ...rest } = ad;
      expect(rest).toEqual(today);
    });
  }

  it("an undeclared emphasis is primary, written explicitly", () => {
    const doc = f2Contract();
    const root = deleteAccount(doc, (d) => delete d.props.actionVariant);
    expect(the(emitRoot(doc, root).messages, "AlertDialog").confirmVariant).toBe("primary");
  });

  it("maps shadcn/ui's 'default' to 'primary'", () => {
    const doc = f2Contract();
    const root = deleteAccount(doc, (d) => (d.props.actionVariant = "default"));
    expect(the(emitRoot(doc, root).messages, "AlertDialog").confirmVariant).toBe("primary");
  });

  it("is the designer's declaration, never inferred from the words", () => {
    const doc = f2Contract();
    const kept = deleteAccount(doc, (d) => setActionText(d, "Keep my account"));
    expect(the(emitRoot(doc, kept).messages, "AlertDialog").confirmVariant).toBe("destructive");
    const worded = deleteAccount(doc, (d) => {
      delete d.props.actionVariant;
      setActionText(d, "Delete everything permanently");
    });
    expect(the(emitRoot(doc, worded).messages, "AlertDialog").confirmVariant).toBe("primary");
  });

  for (const v of VERSIONS) {
    it(`A2UI ${v}: a value outside the vocabulary is refused at emission, naming the route, the selector and the value`, () => {
      const doc = f2Contract();
      const root = deleteAccount(doc, (d) => (d.props.actionVariant = "fancy"));
      const error = refusal(() => emitRoot(doc, root, f2ProfileJson(), v));
      expect(error).toBeInstanceOf(EmitSurfaceError);
      expect(error.message).toContain("self.props.actionVariant");
      expect(error.message).toContain("confirmVariant");
      expect(error.message).toContain('"fancy"');
      expect(error.message).toMatch(/v2:routes\/\d+/);
    });
  }

  it("a binding is refused: the emphasis is the design's structural choice, not data an agent supplies", () => {
    const doc = f2Contract();
    const root = deleteAccount(doc, (d) => (d.props.actionVariant = { path: "/emphasis" }));
    expect(refusal(() => emitRoot(doc, root))).toBeInstanceOf(EmitSurfaceError);
    for (const v of VERSIONS) {
      const out = transform(f2Contract(), v, { messages: [] }, loadProfile(f2ProfileJson()));
      // A2UI 0.9.1 wraps a component's own properties in allOf beside ComponentCommon; 1.0 states them directly.
      const entry = out.catalog.components.AlertDialog as any;
      const slotSchema = (entry.allOf ? entry.allOf.at(-1) : entry).properties.confirmVariant;
      expect(slotSchema).toMatchObject({ type: "string", enum: SIX });
      expect(JSON.stringify(slotSchema)).not.toMatch(/Dynamic|path/);
    }
  });

  for (const v of VERSIONS) {
    it(`A2UI ${v}: with no confirm action the stated emphasis writes nothing, and nothing is synthesized for it`, () => {
      const doc = f2Contract();
      const stated = emitRoot(doc, deleteAccount(doc, removeAction), f2ProfileJson(), v);
      const unstated = emitRoot(
        doc,
        deleteAccount(doc, (d) => {
          removeAction(d);
          delete d.props.actionVariant;
        }),
        f2ProfileJson(),
        v,
      );
      // Exactly the messages of the same dialog without the property: no confirmVariant, no confirmLabel, the same action.
      expect(stated.messages).toEqual(unstated.messages);
      const ad = the(stated.messages, "AlertDialog");
      expect("confirmVariant" in ad).toBe(false);
      expect("confirmLabel" in ad).toBe(false);
      // Said, not silent: the stated property did not land, and why.
      const said = stated.warnings.filter((w) => w.code === "surface-prop-dropped" && w.message.includes("actionVariant"));
      expect(said).toHaveLength(1);
      expect(said[0].message).toContain("alert-dialog-action");
      expect(stated.fidelity.some((f) => f.kind === "dropped" && f.source.includes("actionVariant"))).toBe(true);
    });
  }

  it("an invalid value is refused even where it would not land: no confirm action does not excuse it", () => {
    const doc = f2Contract();
    const root = deleteAccount(doc, (d) => {
      removeAction(d);
      d.props.actionVariant = "fancy";
    });
    const error = refusal(() => emitRoot(doc, root));
    expect(error).toBeInstanceOf(EmitSurfaceError);
    expect(error.message).toContain('"fancy"');
  });

  it("each dialog carries its own emphasis", () => {
    const doc = f2Contract();
    const root = exampleRoot(doc, "ex.delete-account-confirmation");
    const dialog = nodeOf(root, "alert-dialog");
    const second = structuredClone(dialog);
    delete second.props.actionVariant;
    setActionText(second, "Second confirm");
    const third = structuredClone(dialog);
    third.props.actionVariant = "outline";
    setActionText(third, "Third confirm");
    root.children.push(second, third);
    const byLabel = Object.fromEntries(
      instances(emitRoot(doc, root).messages)
        .filter((c) => c.component === "AlertDialog")
        .map((c) => [c.confirmLabel, c.confirmVariant]),
    );
    expect(byLabel).toEqual({ "Delete account": "destructive", "Second confirm": "primary", "Third confirm": "outline" });
  });

  it("a nested alert-dialog never lends its emphasis to the one around it", () => {
    const doc = f2Contract();
    const nest = (outer: string | undefined, inner: string) =>
      deleteAccount(doc, (d) => {
        const nested = structuredClone(d);
        nested.props = { actionVariant: inner };
        setActionText(nested, "Nested confirm");
        if (outer === undefined) delete d.props.actionVariant;
        else d.props.actionVariant = outer;
        nodeOf(d, "alert-dialog-content").children.push(nested);
      });
    const emitted = (root: any) => instances(emitRoot(doc, root).messages).filter((c) => c.component === "AlertDialog");
    // Today the profile flattens a nested compound into the outer one (surface-composition-flattened): one instance.
    expect(emitted(nest(undefined, "destructive"))).toHaveLength(1);
    expect(emitted(nest(undefined, "destructive"))[0].confirmVariant).toBe("primary");
    expect(emitted(nest("secondary", "destructive"))[0].confirmVariant).toBe("secondary");
  });

  it("reading the compound's property consumes nothing, and requires claims nothing", () => {
    const model = parseSurfaceV2(
      {
        routes: [
          { from: ["self.props.actionVariant"], to: "prop:confirmVariant", valueMap: { default: "primary" }, default: "primary", requires: "sub(alert-dialog-action)" },
        ],
      } as any,
      { a2ui: "AlertDialog", dspackId: "alert-dialog", commons: [], structural: { confirmVariant: slot("") }, required: [] } as any,
      "/components/0/surface",
    );
    expect(model.consumesSubtree).toBe(false);
    expect(referencedSubs(model).has("alert-dialog-action")).toBe(false);
  });

  it("requires naming a sub-component the compound does not declare is refused against the contract", () => {
    const json = f2ProfileJson((p) => (confirmRoute(p).requires = "sub(dialog-close)"));
    const error = refusal(() => transform(f2Contract(), "0.9.1", { messages: [] }, loadProfile(json)));
    expect(error).toBeInstanceOf(ProfileContractError);
    expect(error.message).toContain("dialog-close");
  });

  it("a property the compound does not declare is refused against the contract", () => {
    const json = f2ProfileJson((p) => (confirmRoute(p).from = ["self.props.emphasis"]));
    const error = refusal(() => transform(f2Contract(), "0.9.1", { messages: [] }, loadProfile(json)));
    expect(error).toBeInstanceOf(ProfileContractError);
    expect(error.message).toContain("self.props.emphasis");
    expect(error.message).toContain("'alert-dialog' does not declare");
  });

  it("every value the contract allows must land inside the vocabulary: a map missing one is refused against the contract", () => {
    const json = f2ProfileJson((p) => {
      const { default: _d, ...rest } = VMAP;
      confirmRoute(p).valueMap = rest;
    });
    const error = refusal(() => transform(f2Contract(), "0.9.1", { messages: [] }, loadProfile(json)));
    expect(error).toBeInstanceOf(ProfileContractError);
    expect(error.message).toMatch(/actionVariant.*'default'.*confirmVariant/);
  });

  it("requires belongs to a self.props read alone: refused on any other route at load", () => {
    for (const mutate of [
      (p: any) => (plan(p, "alert-dialog").surface.routes.find((r: any) => r.to === "prop:title").requires = "sub(alert-dialog-action)"),
      (p: any) => (triggerRoute(p).requires = "sub(alert-dialog-trigger)"),
    ]) {
      expect(() => loadProfile(f2ProfileJson(mutate))).toThrow(/requires applies only to a self\.props read/);
    }
  });

  it("requires must name sub-components", () => {
    const json = f2ProfileJson((p) => (confirmRoute(p).requires = "alert-dialog-action"));
    expect(() => loadProfile(json)).toThrow(ProfileLoadError);
  });

  it("a self.props read with a value map takes exactly one selector", () => {
    const json = f2ProfileJson((p) => (confirmRoute(p).from = ["self.props.actionVariant", "self.props.open"]));
    expect(() => loadProfile(json)).toThrow(/exactly one selector/);
  });

  it("a self.props read with a value map needs a destination with a closed vocabulary", () => {
    const json = f2ProfileJson((p) => (plan(p, "alert-dialog").structural.confirmVariant.schema = { type: "string" }));
    expect(() => loadProfile(json)).toThrow(/closed vocabulary/);
  });

  it("the withdrawn E1 spelling, a sub-component's own property, is refused at load", () => {
    const json = f2ProfileJson((p) => {
      const route = confirmRoute(p);
      route.from = ["sub(alert-dialog-action).props.variant"];
      delete route.requires;
    });
    expect(() => loadProfile(json)).toThrow(ProfileLoadError);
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
  it("maps the source vocabulary onto the destination's: a trigger Button stating 'default' is 'primary'", () => {
    const doc = f2Contract();
    const root = deleteAccount(doc, (d) => (nodeOf(d, "button").props = { variant: "default" }));
    expect(the(emitRoot(doc, root).messages, "AlertDialog").triggerVariant).toBe("primary");
  });

  it("the default applies when the component exists and lacks the property", () => {
    const doc = f2Contract();
    const root = deleteAccount(doc, (d) => delete nodeOf(d, "button").props);
    expect(the(emitRoot(doc, root).messages, "AlertDialog").triggerVariant).toBe("primary");
  });

  it("with no such component the destination stays absent: a dialog without a trigger has no triggerVariant", () => {
    const doc = f2Contract();
    const root = exampleRoot(doc, "ex.invite-teammates-dialog");
    root.children = root.children.filter((c: any) => c.component !== "dialog-trigger");
    const dlg = the(emitRoot(doc, root).messages, "Dialog");
    expect(dlg).toBeDefined();
    expect("triggerVariant" in dlg).toBe(false);
  });

  it("a value map or default on a route that reads no property is refused at load", () => {
    const json = f2ProfileJson((p) => {
      plan(p, "alert-dialog").surface.routes.find((r: any) => r.to === "prop:title").valueMap = { a: "b" };
    });
    expect(() => loadProfile(json)).toThrow(/apply only to a property read/);
  });

  it("a value map or default outside the destination's enum is refused at load", () => {
    const badMap = f2ProfileJson((p) => (confirmRoute(p).valueMap = { ...VMAP, link: "underline" }));
    expect(() => loadProfile(badMap)).toThrow(/'underline'.*confirmVariant/);
    const badDefault = f2ProfileJson((p) => (confirmRoute(p).default = "default"));
    expect(() => loadProfile(badDefault)).toThrow(/'default'.*confirmVariant/);
  });
});

describe("E4: the vocabulary is closed at emission", () => {
  for (const v of VERSIONS) {
    it(`A2UI ${v}: a value a label-bearer states outside the destination's enum is refused, naming the route and the value`, () => {
      const doc = f2Contract();
      const root = deleteAccount(doc, (d) => (nodeOf(d, "button").props = { variant: "fancy" }));
      const error = refusal(() => emitRoot(doc, root, f2ProfileJson(), v));
      expect(error).toBeInstanceOf(EmitSurfaceError);
      expect(error.message).toContain("sub(alert-dialog-trigger).label.props.variant");
      expect(error.message).toContain("triggerVariant");
      expect(error.message).toContain('"fancy"');
      expect(error.message).toMatch(/v2:routes\/\d+/);
    });
  }

  it("never passes an off-vocabulary value through unmapped: without a map entry it is refused, not defaulted", () => {
    const doc = f2Contract();
    const root = deleteAccount(doc, (d) => (nodeOf(d, "button").props = { variant: "link" }));
    // Drop 'link' from the trigger route's map and from triggerVariant's enum: the value reaches neither.
    const json = f2ProfileJson((p) => {
      triggerRoute(p).valueMap = Object.fromEntries(Object.entries(VMAP).filter(([k]) => k !== "link"));
      plan(p, "alert-dialog").structural.triggerVariant.schema.enum = SIX.filter((x) => x !== "link");
    });
    expect(() => emitRoot(doc, root, json)).toThrow(/"link"/);
  });
});

describe("E5: the report counts a v2 route's read of a declared property as mapped", () => {
  // The probe's case (dspack-studio F2 evidence, item 1): Switch.checked carried by a structural slot declared
  // DynamicBoolean, routed from self.props.checked. 0.9.0's report called it cannot-represent and warned
  // dropped-prop:switch.checked, which is false: the value is carried.
  // Independent of L1 and E2 to E4: the production profile with only this change.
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
      // C5c's case is a verbatim read: it stays exactly that, whatever L1 adds for mapped reads.
      expect(entry.class).toBe("maps-cleanly");
      expect(entry.note).toMatch(/verbatim/);
    });

    it(`A2UI ${v}: L1's mapped read is carried with its value map and default named, not reported dropped`, () => {
      const out = transform(f2Contract(), v, { messages: [] }, loadProfile(f2ProfileJson()));
      const entry = out.mapping.fidelity.find((e) => e.source === "components.alert-dialog.props.actionVariant")!;
      expect(entry.class).toBe("synthesis-defaults");
      expect(entry.target).toBe("components.AlertDialog.properties.confirmVariant");
      expect(entry.note).toMatch(/value map/);
      expect(entry.note).toContain("default 'primary'");
      expect(entry.note).toContain("alert-dialog-action");
      expect(out.mapping.warnings.map((w) => w.code)).not.toContain("dropped-prop:alert-dialog.actionVariant");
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
      confirmRoute(p).from = ["self.prop.actionVariant"];
    });
    expect(() => loadProfile(json)).toThrow(ProfileLoadError);
  });
});

/**
 * E7: a lock taken at 0.9.0 (86b55d5) on the production shadcn/ui v3 pair above, which uses none of L1 and E2 to E5. Catalogs, reports (less their timestamp) and every example's messages and
 * warnings, at both versions. Other packaged pairs are pinned by byte-neutral.test.ts, which this release leaves
 * untouched.
 */
describe("E7: profiles that use none of L1 and E2 to E5 emit what 0.9.0 emitted", () => {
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
