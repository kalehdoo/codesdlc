import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { parse } from "yaml";
import { ARTIFACT_REFERENCE_PATTERN, type ArtifactDefinition } from "./artifact-definitions.js";
import { resolveArtifactLocations } from "./artifact-locations.js";
import { isRecordedTime, timeOrder } from "./dates.js";
import { extractArtifactReferences, type ArtifactReference } from "./relationships.js";

export interface ArtifactCatalogItem {
  id: string;
  type: string;
  prefix: string;
  title: string;
  status: string;
  version: number;
  path: string;
  /** Recorded times, or dates alone (YYYY-MM-DD) for artifacts created before 0.7.0. */
  createdAt?: string;
  updatedAt?: string;
  priority?: string;
  assignedTo?: string;
  references: ArtifactReference[];
  artifactId?: string;
  artifactVersion?: number;
  approvalStage?: string;
  /** REVIEW only: what was reviewed, such as `code` or `specification`. */
  reviewType?: string;
  workflowProfile?: unknown;
  resolution?: unknown;
}

/** What people see first: the type and title, such as "CR: Customer CSV export". The ID goes beside it. */
export function artifactName({ prefix, title }: Pick<ArtifactCatalogItem, "prefix" | "title">): string {
  return `${prefix}: ${title}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function markdownFiles(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return markdownFiles(path);
    return entry.isFile() && entry.name.toLowerCase().endsWith(".md") && entry.name.toLowerCase() !== "index.md" ? [path] : [];
  });
}

function dateOf(...values: unknown[]): string | undefined {
  return values.find((value) => isRecordedTime(value)) as string | undefined;
}

function textOf(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function readArtifact(file: string, definition: ArtifactDefinition, projectDirectory: string): ArtifactCatalogItem | undefined {
  const content = readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const match = content.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!match) return undefined;
  try {
    const metadata = parse(match[1]);
    if (!isRecord(metadata) || typeof metadata.id !== "string") return undefined;
    return {
      id: metadata.id,
      type: definition.type,
      prefix: definition.prefix,
      title: typeof metadata.title === "string" ? metadata.title : basename(file, ".md"),
      status: typeof metadata.status === "string" ? metadata.status : "unknown",
      version: typeof metadata.version === "number" ? metadata.version : 0,
      path: relative(projectDirectory, file),
      // Approvals use `created` and `updated`; other artifacts use the `_at` names.
      createdAt: dateOf(metadata.created_at, metadata.created),
      updatedAt: dateOf(metadata.updated_at, metadata.updated),
      priority: textOf(metadata.priority),
      assignedTo: textOf(metadata.assigned_to),
      artifactId: typeof metadata.artifact_id === "string" ? metadata.artifact_id : undefined,
      artifactVersion: typeof metadata.artifact_version === "number" ? metadata.artifact_version : undefined,
      approvalStage: typeof metadata.approval_stage === "string" ? metadata.approval_stage : undefined,
      reviewType: definition.prefix === "REVIEW" ? textOf(metadata.review_type)?.trim().toLowerCase() || undefined : undefined,
      workflowProfile: metadata.workflow_profile,
      resolution: metadata.resolution,
      references: [
        ...extractArtifactReferences(metadata),
        ...[...content.slice(match[0].length).matchAll(new RegExp(ARTIFACT_REFERENCE_PATTERN.source, "g"))]
          .map(([id]) => ({ id, field: "body" }))
      ]
    };
  } catch {
    return undefined;
  }
}

/** Every readable artifact, oldest first. */
export function buildArtifactCatalog(projectDirectory: string, projectConfig?: unknown): ArtifactCatalogItem[] {
  const items: ArtifactCatalogItem[] = [];
  for (const { definition, directory } of resolveArtifactLocations(projectDirectory, projectConfig)) {
    for (const file of markdownFiles(directory)) {
      const item = readArtifact(file, definition, projectDirectory);
      if (item) items.push(item);
    }
  }
  return items.sort((a, b) => timeOrder(a.createdAt) - timeOrder(b.createdAt) || a.id.localeCompare(b.id) || a.path.localeCompare(b.path));
}
