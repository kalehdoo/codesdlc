import { existsSync } from "node:fs";
import { buildArtifactCatalog, type ArtifactCatalogItem } from "./catalog.js";
import { findProjectConfigPath, readProjectConfig, resolveSelectedProjectPath } from "./config.js";
import { validateConfig } from "./validation/config.js";

export interface LoadProjectOptions {
  /**
   * Refuse a project without a configuration file. The value completes the
   * error message: "Initialize codesdlc before <requireConfig>."
   */
  requireConfig?: string;
  /** Validate the configuration against the schema and path rules, and refuse it if invalid. */
  validate?: boolean;
}

export interface LoadedProject {
  /** The project directory as given by the caller. */
  directory: string;
  /** Absolute path of the configuration file, whether or not it exists. */
  configPath: string;
  /** Parsed configuration, or undefined when the project has none. */
  config: unknown;
}

/** Locate, optionally validate, and read a project's codesdlc configuration. */
export function loadProject(projectDirectory: string, options: LoadProjectOptions = {}): LoadedProject {
  const configPath = findProjectConfigPath(projectDirectory);
  if (!existsSync(configPath)) {
    if (options.requireConfig) throw new Error(`Initialize codesdlc before ${options.requireConfig}.`);
    return { directory: projectDirectory, configPath, config: undefined };
  }
  resolveSelectedProjectPath(projectDirectory, configPath);
  if (options.validate) {
    const validation = validateConfig(configPath, projectDirectory);
    if (!validation.valid) {
      throw new Error(`Invalid config: ${validation.issues.map((issue) => `${issue.path}: ${issue.message}`).join("; ")}`);
    }
  }
  return { directory: projectDirectory, configPath, config: readProjectConfig(configPath) };
}

/** Load a project and build its artifact catalog. */
export function loadProjectCatalog(projectDirectory: string, options: LoadProjectOptions = {}): { project: LoadedProject; catalog: ArtifactCatalogItem[] } {
  const project = loadProject(projectDirectory, options);
  return { project, catalog: buildArtifactCatalog(projectDirectory, project.config) };
}
