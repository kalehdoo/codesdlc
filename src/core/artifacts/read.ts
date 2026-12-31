import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ArtifactCatalogItem } from "../catalog.js";
import { resolveSelectedProjectPath } from "../config.js";

/**
 * The full Markdown contents of a catalogued artifact. The path is checked
 * again here, because a folder may have become a symlink since the scan.
 */
export function readArtifactFile(projectDirectory: string, artifact: Pick<ArtifactCatalogItem, "path">): string {
  return readFileSync(resolveSelectedProjectPath(projectDirectory, join(projectDirectory, artifact.path)), "utf8");
}
