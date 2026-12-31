import { ARTIFACT_DEFINITIONS, type ArtifactDefinition } from "./artifact-definitions.js";
import { resolveArtifactDirectoryPath, resolveProjectRelativePath } from "./config.js";

/** The `artifacts.directories` key that configures each artifact type's folder. */
export const ARTIFACT_DIRECTORY_KEYS: Readonly<Record<string, string>> = {
  CR: "change_requests",
  AB: "agent_backlog",
  CDR: "change_decisions",
  SPEC: "specifications",
  PLAN: "plans",
  TASK: "tasks",
  "TEST-PLAN": "test_plans",
  REVIEW: "reviews",
  APPROVAL: "approvals",
  REPORT: "reports"
};

export interface ArtifactLocation {
  definition: ArtifactDefinition;
  /** Absolute path of the folder holding this artifact type. */
  directory: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Resolve the folder for one artifact type from the project configuration.
 * Precedence: `artifacts.decisions.project.root` for PDRs (project-relative),
 * `artifacts.decisions.change.root` for CDRs, then `artifacts.directories.<key>`
 * (relative to `artifacts.root`), then the type's default folder. Paths that
 * leave the project, including through symlinks, are rejected.
 */
export function resolveArtifactDirectory(projectDirectory: string, projectConfig: unknown, prefix: string): string {
  const definition = ARTIFACT_DEFINITIONS.find((item) => item.prefix === prefix);
  if (!definition) throw new Error(`Unknown artifact type ${prefix}.`);
  const artifacts = isRecord(projectConfig) && isRecord(projectConfig.artifacts) ? projectConfig.artifacts : {};
  const directories = isRecord(artifacts.directories) ? artifacts.directories : {};
  const decisions = isRecord(artifacts.decisions) ? artifacts.decisions : {};
  const artifactRoot = artifacts.root ?? "sdlc";

  if (prefix === "PDR") {
    const location = isRecord(decisions.project) ? decisions.project : undefined;
    return resolveProjectRelativePath(projectDirectory, location?.root ?? definition.directory);
  }
  if (prefix === "CDR" && isRecord(decisions.change) && decisions.change.root !== undefined) {
    return resolveArtifactDirectoryPath(projectDirectory, artifactRoot, decisions.change.root);
  }
  const configured = directories[ARTIFACT_DIRECTORY_KEYS[prefix]];
  return configured !== undefined
    ? resolveArtifactDirectoryPath(projectDirectory, artifactRoot, configured)
    : resolveProjectRelativePath(projectDirectory, definition.directory);
}

/**
 * Resolve the folder of every artifact type. With `fallbackToDefaults`, a
 * configured path that cannot be resolved falls back to the type's default
 * folder instead of throwing; validation uses this so that one bad path does
 * not hide every other problem (configuration validation reports the path).
 */
export function resolveArtifactLocations(
  projectDirectory: string,
  projectConfig: unknown,
  options: { fallbackToDefaults?: boolean } = {}
): ArtifactLocation[] {
  return ARTIFACT_DEFINITIONS.map((definition) => {
    try {
      return { definition, directory: resolveArtifactDirectory(projectDirectory, projectConfig, definition.prefix) };
    } catch (error) {
      if (!options.fallbackToDefaults) throw error;
      return { definition, directory: resolveProjectRelativePath(projectDirectory, definition.directory) };
    }
  });
}
