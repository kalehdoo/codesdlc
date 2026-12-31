import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { resolveArtifactLocations } from "./artifact-locations.js";
import { buildArtifactCatalog, type ArtifactCatalogItem } from "./catalog.js";
import { findProjectConfigPath, readProjectConfig, resolveSelectedProjectPath } from "./config.js";
import { describeProjectFiles, type ProjectFileMapping } from "./project-files.js";
import { validateProject, type ProjectValidationResult } from "./validation/project.js";

export interface ProjectSnapshot {
  /** Increases each time the project's files are found to have changed. */
  revision: number;
  /** Configuration and artifact validation, exactly as `codesdlc validate` reports it. */
  validation: ProjectValidationResult;
  /** Readable artifacts. Files too malformed to catalogue appear only as validation issues. */
  catalog: ArtifactCatalogItem[];
  /** Project and documentation files, configured or detected. */
  projectFiles: ProjectFileMapping[];
}

function describeFile(path: string): string {
  const { ino, size, mtimeMs, ctimeMs } = statSync(path);
  return `${path}:${ino}:${size}:${mtimeMs}:${ctimeMs}`;
}

function describeDirectory(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return describeDirectory(path);
    return entry.isFile() && /\.(md|ya?ml)$/i.test(entry.name) ? [describeFile(path)] : [];
  });
}

/** Identifies the current state of the configuration, artifacts, registry indexes, and which project files exist. */
function projectFingerprint(projectDirectory: string): string {
  const configPath = findProjectConfigPath(projectDirectory);
  const lines = [configPath];
  let config: unknown;
  if (existsSync(configPath)) {
    lines.push(describeFile(configPath));
    try {
      config = readProjectConfig(resolveSelectedProjectPath(projectDirectory, configPath));
    } catch {
      // Validation reports an unreadable configuration and checks the default folders.
    }
  }
  lines.push(JSON.stringify(describeProjectFiles(projectDirectory, config)));
  // Validation uses the default folders when the configuration is invalid, so cover both.
  const directories = new Set([config, undefined].flatMap((candidate) =>
    resolveArtifactLocations(projectDirectory, candidate, { fallbackToDefaults: true }).map(({ directory }) => directory)
  ));
  for (const directory of directories) lines.push(...describeDirectory(directory));
  return lines.join("\n");
}

/**
 * An in-memory view of a project for long-running interfaces. Project files
 * stay authoritative: every `read` compares file details with the last scan
 * and rebuilds the view when anything changed.
 */
export class ProjectStore {
  private snapshot: ProjectSnapshot | undefined;
  private fingerprint: string | undefined;

  constructor(readonly directory: string) {}

  read(): ProjectSnapshot {
    // Taken before the scan, so an edit made during it triggers another scan next time.
    const fingerprint = projectFingerprint(this.directory);
    if (this.snapshot && fingerprint === this.fingerprint) return this.snapshot;

    const validation = validateProject(this.directory);
    const catalog = buildArtifactCatalog(this.directory, validation.config);
    this.snapshot = { revision: (this.snapshot?.revision ?? 0) + 1, validation, catalog, projectFiles: describeProjectFiles(this.directory, validation.config) };
    this.fingerprint = fingerprint;
    return this.snapshot;
  }
}
