import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ARTIFACT_DEFINITIONS } from "../artifact-definitions.js";
import { loadProjectCatalog } from "../project.js";
import { findArtifact } from "../queries.js";
import { updateFrontmatter } from "../frontmatter.js";
import { timestamp } from "../dates.js";
import { writeTextFile } from "../files.js";
import { CHANGE_REQUEST_RESOLUTIONS } from "../workflow-gates.js";

/** Artifact types whose `approved` status must come from a recorded human approval. */
const APPROVAL_GATED = ["SPEC", "PLAN", "TEST-PLAN"];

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
}

/**
 * Change an artifact's status. Statuses that need human approval evidence are
 * refused: those come from `record-approval`.
 */
export function setArtifactStatus(projectDirectory: string, input: SetStatusInput): StatusChange {
  const { catalog } = loadProjectCatalog(projectDirectory, { requireConfig: "changing an artifact status" });
  const artifact = findArtifact(catalog, input.id);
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
  const fields: Record<string, string | undefined> = { status: input.status, updated_at: timestamp(input.now ?? new Date()) };
  if (resolution) fields.resolution = resolution;
  // Reopening a CR clears a resolution that no longer applies.
  if (artifact.prefix === "CR" && input.status !== "closed") fields.resolution = undefined;
  writeTextFile(filePath, updateFrontmatter(original, fields));

  return { id: artifact.id, path: artifact.path, from: artifact.status, to: input.status, resolution };
}
