import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildArtifactCatalog, type ArtifactCatalogItem } from "../core/catalog.js";
import { findProjectConfigPath, readProjectConfig, resolveSelectedProjectPath } from "../core/config.js";
import { updateFrontmatter } from "../core/frontmatter.js";
import { writeRegistryTextFile } from "../core/registry.js";

/** Artifact types that carry a reviewed, approvable version and a version history table. */
export const VERSIONED_TYPES = ["SPEC", "PLAN", "TEST-PLAN"] as const;
/** Statuses a new version can start in. */
export const NEW_VERSION_STATUSES = ["draft", "in_review"] as const;
/** Statuses from which an artifact can no longer be revised. */
const FINAL_STATUSES = ["superseded", "rejected"];

export interface BumpVersionInput {
  id: string;
  /** What changed and why. Recorded in the version history table. */
  reason: string;
  /** Who made the change. Recorded in the version history table. */
  author?: string;
  /** Status of the new version: draft (default) or in_review. */
  status?: string;
  now?: Date;
}

export interface VersionBump {
  id: string;
  path: string;
  fromVersion: number;
  toVersion: number;
  fromStatus: string;
  toStatus: string;
  /** True when the artifact had no version history table, so a section was added. */
  historySectionAdded: boolean;
  /** Decided approvals of earlier versions, kept as history. */
  previousApprovals: { id: string; version: number; decision: string }[];
}

function localDate(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function tableCell(value: string): string {
  return value.replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
}

/** Add a row to the end of the "Version history" table. Returns undefined when there is no such table. */
export function appendVersionHistoryRow(content: string, row: string): string | undefined {
  const lines = content.split("\n");
  const heading = lines.findIndex((line) => /^#{2,}\s*(?:\d+\.\s*)?Version history\s*$/i.test(line));
  if (heading === -1) return undefined;
  let index = heading + 1;
  while (index < lines.length && lines[index].trim() === "") index++;
  if (index >= lines.length || !lines[index].trimStart().startsWith("|")) return undefined;
  while (index < lines.length && lines[index].trimStart().startsWith("|")) index++;
  lines.splice(index, 0, row);
  return lines.join("\n");
}

/**
 * Start a new version of a specification, plan, or test plan after a material
 * change: increment `version`, set the status back to draft or in_review, and
 * add a row to its version history table. Approvals of earlier versions stay
 * as history and do not cover the new version. The previous content remains
 * in version control.
 */
export function bumpArtifactVersion(projectDirectory: string, input: BumpVersionInput): VersionBump {
  const configPath = resolveSelectedProjectPath(projectDirectory, findProjectConfigPath(projectDirectory));
  if (!existsSync(configPath)) throw new Error("Initialize codesdlc before changing an artifact version.");
  const catalog = buildArtifactCatalog(projectDirectory, readProjectConfig(configPath));

  const matches = catalog.filter((item) => item.id === input.id);
  if (matches.length === 0) throw new Error(`Artifact ${input.id} was not found in the configured artifact directories.`);
  if (matches.length > 1) throw new Error(`Artifact ID ${input.id} is used by more than one file: ${matches.map((item) => item.path).join(", ")}.`);
  const artifact = matches[0];

  if (!(VERSIONED_TYPES as readonly string[]).includes(artifact.prefix)) {
    throw new Error(`bump-version applies to ${VERSIONED_TYPES.join(", ")}; ${artifact.id} is a ${artifact.type}.`);
  }
  if (FINAL_STATUSES.includes(artifact.status)) {
    throw new Error(`${artifact.id} is ${artifact.status} and cannot be revised; create a new artifact instead.`);
  }
  if (!Number.isInteger(artifact.version) || artifact.version < 1) {
    throw new Error(`${artifact.id} has no valid version to increment; fix its version field first.`);
  }
  const reason = input.reason?.trim();
  if (!reason) throw new Error("Describe the change with --reason; it is recorded in the version history.");
  const toStatus = input.status ?? "draft";
  if (!(NEW_VERSION_STATUSES as readonly string[]).includes(toStatus)) {
    throw new Error(`A new version starts as ${NEW_VERSION_STATUSES.join(" or ")}, not ${toStatus}.`);
  }

  const approvals = catalog.filter((item: ArtifactCatalogItem) => item.prefix === "APPROVAL" && item.artifactId === artifact.id);
  const pending = approvals.filter((item) => item.status === "pending" && item.artifactVersion === artifact.version);
  if (pending.length > 0) {
    throw new Error(
      `${pending.map((item) => item.id).join(", ")} ${pending.length === 1 ? "is a pending approval request" : "are pending approval requests"} ` +
      `for version ${artifact.version} of ${artifact.id}. Have the approver decide it, or delete the unneeded draft, before starting a new version.`
    );
  }

  const now = input.now ?? new Date();
  const date = localDate(now);
  const toVersion = artifact.version + 1;
  const filePath = join(projectDirectory, artifact.path);
  let content = updateFrontmatter(readFileSync(filePath, "utf8"), { version: toVersion, status: toStatus, updated_at: date });
  const row = `| ${toVersion} | ${date} | ${tableCell(input.author ?? "")} | ${tableCell(reason)} |`;
  const withHistory = appendVersionHistoryRow(content, row);
  content = withHistory ?? `${content.trimEnd()}\n\n## Version history\n\n| Version | Date | Author | Description |\n|---|---|---|---|\n${row}\n`;
  writeRegistryTextFile(filePath, content);

  return {
    id: artifact.id,
    path: artifact.path,
    fromVersion: artifact.version,
    toVersion,
    fromStatus: artifact.status,
    toStatus,
    historySectionAdded: withHistory === undefined,
    previousApprovals: approvals
      .filter((item) => item.status !== "pending" && typeof item.artifactVersion === "number")
      .map((item) => ({ id: item.id, version: item.artifactVersion as number, decision: item.status }))
  };
}
