/**
 * Orchestrates the transform: load -> map -> emit -> validate -> report.
 */
import type { A2uiCatalog, A2uiVersion, DspackDoc } from "../types.js";
import { shadcnProfile, type Profile } from "./profiles.js";
import { mapDspack, type MappingResult } from "./mapping.js";
import { validateProfileAgainstContract } from "./validate-v2.js";
import { emitCatalog } from "./emit.js";
import { fidelityV1_0 } from "./emit-v1_0.js";
import { buildReport, type ReportBundle } from "./report.js";
import { validateCatalog, type ValidationReport } from "../validate/ajv.js";

export interface TransformOutput {
  catalog: A2uiCatalog;
  mapping: MappingResult;
  validation: ValidationReport;
  report: ReportBundle;
}

export function transform(
  doc: DspackDoc,
  version: A2uiVersion,
  surface: unknown,
  profile: Profile = shadcnProfile,
): TransformOutput {
  // Conformance: reject unknown dspack MAJOR version (per dspack §2).
  const major = String(doc.dspack ?? "").split(".")[0];
  if (major !== "0") {
    throw new Error(`Unsupported dspack major version '${doc.dspack}'. This PoC targets dspack 0.x.`);
  }

  // v2 profiles fail closed against the contract before anything emits;
  // v1 behaviour is frozen (report + --strict-coverage instead).
  validateProfileAgainstContract(profile, doc);

  const mapping = mapDspack(doc, profile);
  const catalog = emitCatalog(mapping, version, profile);
  const validation = validateCatalog(catalog, version, surface);
  // The 1.0 report says where tokens and ARIA properties go in a 1.0 catalog; the 0.9.1 report is unchanged.
  const report = buildReport(version, version === "1.0" ? { ...mapping, fidelity: fidelityV1_0(mapping) } : mapping, validation);

  return { catalog, mapping, validation, report };
}

/**
 * Convenience wrapper for in-process callers (tests, the ingestion acceptance gate):
 * accepts a raw dspack object and options, defaults the surface, and returns the same
 * `TransformOutput`. This is the thin overload the Phase 2 plan's precondition asks for;
 * the underlying pipeline is unchanged.
 */
export function transformFromJson(
  dspackJson: DspackDoc,
  options: { a2uiVersion?: A2uiVersion; surface?: unknown; profile?: Profile } = {},
): TransformOutput {
  return transform(
    dspackJson,
    options.a2uiVersion ?? "0.9.1",
    options.surface ?? { messages: [] },
    options.profile ?? shadcnProfile,
  );
}
