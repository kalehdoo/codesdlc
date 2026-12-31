import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, basename } from "node:path";
import { parse } from "yaml";
import { ARTIFACT_REFERENCE_PATTERN, type ArtifactDefinition } from "../artifact-definitions.js";
import { extractArtifactReferences } from "../relationships.js";
import { isRecord, type ArtifactIssue, type ArtifactMetadata, type ArtifactRecord } from "./types.js";
export function findMarkdownFiles(directory: string): string[] {
  if (!existsSync(directory)) {
    return [];
  }

  const files: string[] = [];

  for (const entry of readdirSync(directory)) {
    const fullPath = join(directory, entry);
    const stats = statSync(fullPath);

    if (stats.isDirectory()) {
      files.push(...findMarkdownFiles(fullPath));
    } else if (
      stats.isFile() &&
      entry.toLowerCase().endsWith(".md") &&
      entry.toLowerCase() !== "index.md"
    ) {
      files.push(fullPath);
    }
  }

  return files;
}

export function readFrontmatter(
  content: string
): { metadata: unknown; body: string } | null {
  const normalized = content.replace(/^\uFEFF/, "");

  const match = normalized.match(
    /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/
  );

  if (!match) {
    return null;
  }

  try {
    return {
      metadata: parse(match[1]),
      body: normalized.slice(match[0].length)
    };
  } catch {
    return null;
  }
}

export function validateDate(value: unknown): boolean {
  if (typeof value !== "string") {
    return false;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

export function validateArtifactFile(
  file: string,
  definition: ArtifactDefinition,
  projectDirectory: string,
): {
  record?: ArtifactRecord;
  issues: ArtifactIssue[];
} {
  const issues: ArtifactIssue[] = [];
  const content = readFileSync(file, "utf8");
  const parsed = readFrontmatter(content);
  const displayFile = relative(projectDirectory, file);

  if (!parsed) {
    return {
      issues: [{
        file: displayFile,
        message: "Missing or invalid YAML frontmatter."
      }]
    };
  }

  if (!isRecord(parsed.metadata)) {
    return {
      issues: [{
        file: displayFile,
        message: "Frontmatter must contain a YAML object."
      }]
    };
  }

  const metadata = parsed.metadata as ArtifactMetadata;
  const filename = basename(file, ".md");

  const expectedId = new RegExp(
    `^${definition.prefix}-\\d{4,}$`
  );

  if (typeof metadata.id !== "string" || !metadata.id.trim()) {
    issues.push({
      file: displayFile,
      message: "Missing required metadata field: id."
    });
  } else {
    if (!expectedId.test(metadata.id)) {
      issues.push({
        file: displayFile,
        message: `ID must use the ${definition.prefix}-NNNN format.`
      });
    }

    const isChangeRequest = definition.prefix === "CR";

    const validFilename = isChangeRequest
      ? new RegExp(`^${definition.prefix}-\\d{4,}(?:-[a-z0-9]+(?:-[a-z0-9]+)*)?$`).test(filename)
      : filename === metadata.id;

    if (!validFilename) {
      issues.push({
        file: displayFile,
        message: isChangeRequest
          ? `Filename must use ${metadata.id}-short-description.md format.`
          : `Filename must be ${metadata.id}.md to match its ID.`
      });
    }
  }

  if (typeof metadata.title !== "string" || !metadata.title.trim()) {
    issues.push({
      file: displayFile,
      message: "Missing required metadata field: title."
    });
  }

  if (definition.prefix === "CDR" && typeof metadata.change_request !== "string") {
    issues.push({
      file: displayFile,
      message: "Change decision records must reference a change_request."
    });
  }

  if (
    (definition.prefix === "CDR" || definition.prefix === "PDR") &&
    metadata.status === "superseded" &&
    typeof metadata.supersedes !== "string"
  ) {
    issues.push({
      file: displayFile,
      message: "A superseded decision record must reference the decision it supersedes."
    });
  }

  if (
    typeof metadata.status !== "string" ||
    !definition.statuses.includes(metadata.status)
  ) {
    issues.push({
      file: displayFile,
      message: `Invalid status. Allowed values: ${definition.statuses.join(", ")}.`
    });
  }

  for (const field of definition.requiredReferences ?? []) {
    const value = (metadata as Record<string, unknown>)[field];
    const validReference = typeof value === "string" && new RegExp(`^(?:${ARTIFACT_REFERENCE_PATTERN.source})$`).test(value);
    if (!validReference) {
      issues.push({
        file: displayFile,
        message: `${definition.type} artifacts must include a valid ${field} reference.`
      });
    }
  }

  for (const field of definition.requiredReferenceCollections ?? []) {
    const containsArtifactId = (value: unknown): boolean => {
      if (typeof value === "string") return (value.match(ARTIFACT_REFERENCE_PATTERN) ?? []).length > 0;
      if (Array.isArray(value)) return value.some(containsArtifactId);
      if (isRecord(value)) return Object.values(value).some(containsArtifactId);
      return false;
    };
    if (!containsArtifactId((metadata as Record<string, unknown>)[field])) {
      issues.push({
        file: displayFile,
        message: `${definition.type} artifacts must include at least one artifact ID in ${field}.`
      });
    }
  }

  const createdDate =
    definition.prefix === "APPROVAL"
      ? metadata.created
      : metadata.created_at;

  const updatedDate =
    definition.prefix === "APPROVAL"
      ? metadata.updated ?? createdDate
      : metadata.updated_at ?? createdDate;

  const createdField =
    definition.prefix === "APPROVAL" ? "created" : "created_at";

  const updatedField =
    definition.prefix === "APPROVAL" ? "updated" : "updated_at";

  if (!validateDate(createdDate)) {
    issues.push({
      file: displayFile,
      message: `${createdField} must be a valid YYYY-MM-DD date.`
    });
  }

  if (!validateDate(updatedDate)) {
    issues.push({
      file: displayFile,
      message: `${updatedField} must be a valid YYYY-MM-DD date.`
    });
  }

  if (
    typeof createdDate === "string" &&
    typeof updatedDate === "string" &&
    validateDate(createdDate) &&
    validateDate(updatedDate) &&
    updatedDate < createdDate
  ) {
    issues.push({
      file: displayFile,
      message: "Updated date cannot be earlier than created date."
    });
  }

  if (
    typeof metadata.version !== "number" ||
    !Number.isInteger(metadata.version) ||
    metadata.version < 1
  ) {
    issues.push({
      file: displayFile,
      message: "version must be a positive integer."
    });
  }

  if (
    typeof metadata.id !== "string" ||
    typeof metadata.status !== "string"
  ) {
    return { issues };
  }

  return {
    record: {
      id: metadata.id,
      file: displayFile,
      status: metadata.status,
      version:
        typeof metadata.version === "number" &&
        Number.isInteger(metadata.version) &&
        metadata.version >= 1
          ? metadata.version
          : 0,
      content: parsed.body,
      artifactType:
        typeof metadata.artifact_type === "string"
          ? metadata.artifact_type
          : undefined,
      artifactId:
        typeof metadata.artifact_id === "string"
          ? metadata.artifact_id
          : undefined,
      artifactVersion:
        typeof metadata.artifact_version === "number"
          ? metadata.artifact_version
          : undefined,
      approvalStage:
        typeof metadata.approval_stage === "string"
          ? metadata.approval_stage
          : undefined,
      workflowProfile: metadata.workflow_profile,
      resolution: metadata.resolution,
      approver:
        typeof metadata.approver === "string"
          ? metadata.approver
          : undefined,
          createdAt:
  typeof createdDate === "string" ? createdDate : undefined,
      prefix: definition.prefix,
      references: extractArtifactReferences(metadata)
    },
    issues
  };
}
