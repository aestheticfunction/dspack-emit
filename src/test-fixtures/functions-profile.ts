/** Shared test fixture: a v2 profile with a Checkable field, a check list routed from the surface, and two declared functions. */
/** A v2 profile mapping `input`, with a checks slot and two declared functions. */
export const profileDoc = (): Record<string, unknown> => ({
  profileVersion: "2",
  catalogTitle: "functions-bearing catalog",
  catalogDescription: "d",
  catalogIdBase: "https://example.test/catalogs/fn",
  instructions: "",
  primaryColorToken: { category: "color", name: "primary" },
  surfaceSynthesis: { textComponent: "Text", textProp: "text", wrapComponent: "Column", wrapChildrenProp: "children" },
  functions: {
    checkRequired: {
      description: "True when the bound value is non-empty.",
      returns: "boolean",
    },
    matchesRegexp: {
      description: "True when the bound value matches the pattern.",
      returns: "boolean",
      args: {
        type: "object",
        properties: { pattern: { type: "string" } },
        required: ["pattern"],
        additionalProperties: false,
      },
    },
  },
  synthesized: [
    {
      a2ui: "Text",
      commons: ["ComponentCommon"],
      structural: { text: { schema: { type: "string" }, description: "d", synthNote: "s" } },
      required: ["text"],
    },
    {
      a2ui: "Column",
      commons: ["ComponentCommon"],
      structural: { children: { schema: { type: "array", items: { $ref: "#/$defs/ComponentId" } }, description: "d", synthNote: "s" } },
      required: ["children"],
    },
  ],
  casualtyComponents: [],
  components: [
    {
      a2ui: "TextField",
      dspackId: "input",
      commons: ["ComponentCommon", "Checkable"],
      structural: {
        label: { schema: { type: "string" }, description: "d", synthNote: "s" },
        checks: {
          schema: { type: "array", items: { $ref: "#/$defs/CheckRule" } },
          description: "Client-side validation rules for this field.",
          synthNote: "dspack has no check vocabulary; checks are authored on the surface node.",
        },
      },
      required: ["label"],
      surface: {
        routes: [
          { from: ["self.text"], to: "prop:label", overwrite: true },
          { from: ["self.props.checks"], to: "prop:checks" },
        ],
      },
    },
  ],
});
