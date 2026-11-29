/**
 * Public library surface of dspack-emit (the multi-target dspack emitter).
 *
 * Consumers (dspack-gen) depend on exactly this module; everything not
 * re-exported here is internal. The CLI (src/cli.ts) is a thin wrapper over
 * the same functions.
 */
export { transform, transformFromJson, type TransformOutput } from "./transform/index.js";
export { shadcnProfile, type Profile, type ComponentPlan, type SurfacePlanDirectives } from "./transform/profiles.js";
export { loadProfile, profileSchema, profileSchemaV2, ProfileLoadError, type ProfileLoadIssue } from "./transform/profile-load.js";
export { ProfileContractError, type ProfileContractIssue } from "./transform/validate-v2.js";
export { ProfileParseError, type ParseIssue, type SurfaceV2 } from "./transform/parse-v2.js";
export type { SurfaceFidelityEntry } from "./types.js";
export { scaffoldProfile, type ScaffoldOptions, type ScaffoldResult, type ScaffoldNote } from "./transform/scaffold.js";
export { validateCatalog, extractInstances, catalogCompanionSchemas, type ValidationReport, type GateResult } from "./validate/ajv.js";
export { a2uiDialect, a2uiVersionOfEnvelope, A2UI_MESSAGE_VERSIONS, type A2uiDialect } from "./targets/a2ui/dialect.js";
export {
  emitSurface,
  slug,
  EmitSurfaceError,
  type EmitSurfaceResult,
  type EmitSurfaceOptions,
} from "./targets/a2ui/surface.js";
export {
  emitJsonRenderSpec,
  validateSpecAgainstModel,
  EmitJsonRenderError,
  type EmitJsonRenderResult,
  type EmitJsonRenderOptions,
  type JsonRenderSpec,
  type JsonRenderElement,
  type SpecFinding,
} from "./targets/json-render/emit.js";
export { generateJsonRenderModules, type JsonRenderModules } from "./targets/json-render/codegen.js";
export { buildCatalogModel, type CatalogModel, type CatalogComponent, type CatalogProp } from "./targets/json-render/model.js";
export { shadcnJsonRenderProfile, type JsonRenderProfile } from "./targets/json-render/profile.js";
export type {
  A2uiCatalog,
  A2uiVersion,
  DspackDoc,
  DspackSurface,
  SurfaceNode,
  Json,
  Warning,
} from "./types.js";
