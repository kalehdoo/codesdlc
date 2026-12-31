import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ArtifactCatalogItem } from "../catalog.js";

/** The full Markdown contents of a catalogued artifact. */
export function readArtifactFile(projectDirectory: string, artifact: Pick<ArtifactCatalogItem, "path">): string {
  return readFileSync(join(projectDirectory, artifact.path), "utf8");
}
