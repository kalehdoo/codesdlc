import { existsSync } from "node:fs";
import { resolveProjectRelativePath } from "./config.js";
import { detectProject } from "./init/detect.js";

export interface ProjectFileMapping {
  /** Where the path belongs in the configuration, such as `project_files.readme`. */
  setting: string;
  path: string;
  /**
   * `found`: configured and present. `absent`: configured, but not there.
   * `unmapped`: present in the project, but the configuration does not mention it.
   */
  state: "found" | "absent" | "unmapped";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function configuredPaths(value: unknown, setting: string): { setting: string; path: string }[] {
  if (typeof value === "string") return [{ setting, path: value }];
  return isRecord(value) ? Object.entries(value).flatMap(([key, child]) => configuredPaths(child, `${setting}.${key}`)) : [];
}

function isPresent(projectDirectory: string, path: string): boolean {
  try {
    return existsSync(resolveProjectRelativePath(projectDirectory, path));
  } catch {
    return false; // Outside the project; configuration validation reports it.
  }
}

/**
 * The project and documentation files named in the configuration, and the ones
 * `init` would detect that it does not name.
 */
export function describeProjectFiles(projectDirectory: string, projectConfig: unknown): ProjectFileMapping[] {
  const config = isRecord(projectConfig) ? projectConfig : {};
  const configured = [
    ...configuredPaths(config.project_files, "project_files"),
    ...configuredPaths(config.documentation, "documentation")
  ];
  const known = new Set(configured.map(({ path }) => path.replace(/\/+$/, "")));
  const detection = detectProject(projectDirectory);
  const detected = [
    ...configuredPaths(detection.projectFiles, "project_files"),
    ...configuredPaths(detection.agentInstructions, "project_files.agent_instructions"),
    ...detection.documentationPaths.map((path) => ({
      setting: path === "docs" ? "documentation.root" : `documentation.directories.${path.slice("docs/".length)}`,
      path
    }))
  ].filter(({ path }) => !known.has(path) && isPresent(projectDirectory, path));

  return [
    ...configured.map((entry): ProjectFileMapping => ({ ...entry, state: isPresent(projectDirectory, entry.path) ? "found" : "absent" })),
    ...detected.map((entry): ProjectFileMapping => ({ ...entry, state: "unmapped" }))
  ];
}
