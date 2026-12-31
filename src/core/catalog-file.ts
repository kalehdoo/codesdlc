import { stringify } from "yaml";
import { buildArtifactCatalog } from "./catalog.js";
import { resolveProjectRelativePath } from "./config.js";
import { loadProject } from "./project.js";
import { writeRegistryTextFile } from "./registry.js";

export const DEFAULT_CATALOG_PATH = ".codesdlc/internal/artifact-catalog.yml";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Rebuild the generated YAML catalog (`catalog.path`, default
 * `.codesdlc/internal/artifact-catalog.yml`) from the project's artifact files.
 * The catalog is derived data: the artifact files stay authoritative.
 */
export function rebuildCatalogFile(projectDirectory: string, now = new Date()): { path: string; artifactCount: number } {
  const project = loadProject(projectDirectory, { requireConfig: "rebuilding the catalog", validate: true });
  const root = isRecord(project.config) ? project.config : {};
  const catalogConfig = isRecord(root.catalog) ? root.catalog : {};
  if (catalogConfig.enabled === false) throw new Error("Catalog generation is disabled in the project configuration.");
  const catalogPath = resolveProjectRelativePath(projectDirectory, catalogConfig.path ?? DEFAULT_CATALOG_PATH);
  const artifacts = buildArtifactCatalog(projectDirectory, project.config);
  writeRegistryTextFile(catalogPath, stringify({ version: 1, generated_at: now.toISOString(), artifacts }));
  return { path: catalogPath, artifactCount: artifacts.length };
}
