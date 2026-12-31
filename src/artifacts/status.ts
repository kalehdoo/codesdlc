import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { ARTIFACT_DEFINITIONS } from "../core/artifact-definitions.js";
import { buildArtifactCatalog } from "../core/catalog.js";
import { findProjectConfigPath, readProjectConfig, resolveSelectedProjectPath } from "../core/config.js";
import { updateFrontmatter } from "../core/frontmatter.js";
import { restoreRegistryTextFile, upsertRegistryIndexEntry, writeRegistryTextFile } from "../core/registry.js";
import { CHANGE_REQUEST_RESOLUTIONS } from "../core/workflow-gates.js";

/** Artifact types whose `approved` status must come from a recorded human approval. */
const APPROVAL_GATED = ["SPEC", "PLAN", "TEST-PLAN"];
/** Artifact types listed in a registry index beside their files. */
const INDEXED = ["CR", "AB"];

export interface SetStatusInput {
  id: string;
  status: string;
  /** CR only, with status closed: completed, rejected, deferred, or cancelled. */
  resolution?: string;
  now?: Date;
}

export interface StatusChange {
  id: string;
  path: string;
  from: string;
  to: string;
  resolution?: string;
  /** Project-relative path of the registry index that was updated, if any. */
  indexPath?: string;
}

function localDate(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/**
 * Change an artifact's status, and its registry index entry for CRs and
 * backlog items, in one step. Statuses that need human approval evidence are
 * refused: those come from `record-approval`.
 */
export function setArtifactStatus(projectDirectory: string, input: SetStatusInput): StatusChange {
  const configPath = resolveSelectedProjectPath(projectDirectory, findProjectConfigPath(projectDirectory));
  if (!existsSync(configPath)) throw new Error("Initialize codesdlc before changing an artifact status.");
  const catalog = buildArtifactCatalog(projectDirectory, readProjectConfig(configPath));

  const matches = catalog.filter((item) => item.id === input.id);
  if (matches.length === 0) throw new Error(`Artifact ${input.id} was not found in the configured artifact directories.`);
  if (matches.length > 1) throw new Error(`Artifact ID ${input.id} is used by more than one file: ${matches.map((item) => item.path).join(", ")}.`);
  const artifact = matches[0];
  const definition = ARTIFACT_DEFINITIONS.find((item) => item.prefix === artifact.prefix);

  if (artifact.prefix === "APPROVAL") {
    throw new Error("Approval decisions are recorded by the approver with codesdlc record-approval, not set-status.");
  }
  if (!definition?.statuses.includes(input.status)) {
    throw new Error(`${input.status} is not a ${artifact.type} status; use one of ${definition?.statuses.join(", ")}.`);
  }
  if (input.status === "approved" && APPROVAL_GATED.includes(artifact.prefix)) {
    throw new Error(
      `${artifact.id} becomes approved only through a recorded human approval. ` +
      `Request one with codesdlc create-artifact --type APPROVAL --reference artifact_id=${artifact.id}; the approver records it with codesdlc record-approval.`
    );
  }

  let resolution: string | undefined;
  if (input.resolution !== undefined) {
    if (artifact.prefix !== "CR" || input.status !== "closed") throw new Error("--resolution applies only when closing a change request.");
    if (!(CHANGE_REQUEST_RESOLUTIONS as readonly string[]).includes(input.resolution)) {
      throw new Error(`Unknown resolution ${input.resolution}; use one of ${CHANGE_REQUEST_RESOLUTIONS.join(", ")}.`);
    }
    resolution = input.resolution;
  }

  const filePath = join(projectDirectory, artifact.path);
  const original = readFileSync(filePath, "utf8");
  const fields: Record<string, string | undefined> = { status: input.status, updated_at: localDate(input.now ?? new Date()) };
  if (resolution) fields.resolution = resolution;
  // Reopening a CR clears a resolution that no longer applies.
  if (artifact.prefix === "CR" && input.status !== "closed") fields.resolution = undefined;
  writeRegistryTextFile(filePath, updateFrontmatter(original, fields));

  const change: StatusChange = { id: artifact.id, path: artifact.path, from: artifact.status, to: input.status, resolution };
  if (INDEXED.includes(artifact.prefix)) {
    const indexPath = join(dirname(filePath), "index.yml");
    try {
      upsertRegistryIndexEntry(indexPath, { id: artifact.id, file: basename(filePath), status: input.status });
    } catch (error) {
      restoreRegistryTextFile(filePath, original);
      throw new Error(`Unable to update ${indexPath}; the status was not changed: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
    change.indexPath = join(dirname(artifact.path), "index.yml");
  }
  return change;
}
