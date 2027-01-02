import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parse, stringify } from "yaml";
import { ARTIFACT_DEFINITIONS, ARTIFACT_REFERENCE_PATTERN } from "../artifact-definitions.js";
import { artifactFileName, createArtifactId } from "../artifact-ids.js";
import { localDate, timestamp } from "../dates.js";
import { findArtifact } from "../queries.js";
import { buildArtifactCatalog } from "../catalog.js";
import { findArtifactTemplate, findProjectConfigPath, readProjectConfig, resolveSelectedProjectPath } from "../config.js";
import { resolveArtifactDirectory } from "../artifact-locations.js";
import { getFrameworkRoot } from "../paths.js";

const TEMPLATE_BY_PREFIX: Record<string, string> = {
  AB: "agent-backlog-item.md", SPEC: "specification.md", PLAN: "implementation-plan.md", TASK: "task.md",
  "TEST-PLAN": "test-plan.md", REVIEW: "review.md", APPROVAL: "approval.md", REPORT: "implementation-report.md"
};

function record(value: unknown): Record<string, any> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, any> : {};
}


export interface CreateArtifactInput {
  type: string;
  title: string;
  references?: string[];
  /** APPROVAL only: the approval stage; required when the target is a change request. */
  stage?: string;
  /** REVIEW only, and required for it: what was reviewed. */
  reviewType?: string;
}

/** Kinds of review. Only a code review counts toward closing a change. */
export const REVIEW_TYPES = ["code", "specification"];

/** Approval stages, and the artifact type each one approves. */
export const APPROVAL_STAGE_TARGETS: Record<string, string> = {
  specification: "specification",
  implementation_plan: "implementation_plan",
  test_plan: "test_plan",
  workflow_profile: "change_request",
  human_validation: "change_request"
};

export function createArtifact(projectDirectory: string, input: CreateArtifactInput, now = new Date()): { id: string; filePath: string } {
  const definition = ARTIFACT_DEFINITIONS.find((item) => item.type === input.type || item.prefix.toLowerCase() === input.type.toLowerCase());
  if (!definition || !TEMPLATE_BY_PREFIX[definition.prefix]) throw new Error(`Unsupported create-artifact type: ${input.type}.`);
  if (!input.title.trim()) throw new Error("An artifact title is required.");

  const configPath = resolveSelectedProjectPath(projectDirectory, findProjectConfigPath(projectDirectory));
  if (!existsSync(configPath)) throw new Error("Initialize codesdlc before creating an artifact.");
  const config = record(readProjectConfig(configPath));
  const directory = resolveArtifactDirectory(projectDirectory, config, definition.prefix);
  const catalog = buildArtifactCatalog(projectDirectory, config);
  const prefix = definition.prefix;
  const references = input.references ?? [];
  /** The full ID of a referenced artifact, which the caller may have shortened. */
  const resolveTarget = (field: string, value: string): string => {
    const target = findArtifact(catalog, value, "Referenced artifact");
    const expectedPrefix = field === "change_request" || field === "source_change_request" ? "CR" : field === "specification" ? "SPEC" : field === "plan" ? "PLAN" : undefined;
    if (expectedPrefix && target.prefix !== expectedPrefix) throw new Error(`${field} must reference the expected artifact type.`);
    return target.id;
  };
  const suppliedReferences = new Map<string, string[]>();
  for (const entry of references) {
    const separator = entry.indexOf("=");
    const field = entry.slice(0, separator);
    const value = entry.slice(separator + 1);
    if (separator < 1 || !value || !/^[a-z_]+$/.test(field)) throw new Error(`Invalid reference '${entry}'; use field=ARTIFACT-ID.`);
    suppliedReferences.set(field, [...(suppliedReferences.get(field) ?? []), resolveTarget(field, value)]);
  }
  for (const field of definition.requiredReferences ?? []) {
    if (!suppliedReferences.has(field)) throw new Error(`Provide --reference ${field}=ID for this artifact.`);
  }
  if (prefix === "APPROVAL" && !suppliedReferences.has("artifact_id")) {
    throw new Error("Provide --reference artifact_id=ID for an approval draft.");
  }
  const approvalTarget = prefix === "APPROVAL"
    ? catalog.find((item) => item.id === suppliedReferences.get("artifact_id")?.[0])
    : undefined;
  if (input.stage !== undefined && prefix !== "APPROVAL") throw new Error("--stage applies only to APPROVAL artifacts.");
  if (prefix === "REVIEW") {
    if (!input.reviewType || !REVIEW_TYPES.includes(input.reviewType)) throw new Error(`Provide --review-type for a review: ${REVIEW_TYPES.join(" or ")}.`);
  } else if (input.reviewType !== undefined) {
    throw new Error("--review-type applies only to REVIEW artifacts.");
  }
  let approvalStage: string | undefined;
  if (approvalTarget) {
    approvalStage = input.stage ?? (APPROVAL_STAGE_TARGETS[approvalTarget.type] === approvalTarget.type ? approvalTarget.type : undefined);
    const stages = Object.keys(APPROVAL_STAGE_TARGETS).filter((stage) => APPROVAL_STAGE_TARGETS[stage] === approvalTarget.type);
    if (stages.length === 0) throw new Error(`${approvalTarget.id} is a ${approvalTarget.type}, which has no approval stage.`);
    if (!approvalStage) throw new Error(`Provide --stage for an approval of ${approvalTarget.id}: one of ${stages.join(", ")}.`);
    if (APPROVAL_STAGE_TARGETS[approvalStage] !== approvalTarget.type) {
      throw new Error(`Stage ${approvalStage} cannot approve ${approvalTarget.id}; use one of ${stages.join(", ")}.`);
    }
    // One decision per version and stage is enough. After a refusal, a new request is fine.
    const existing = catalog.filter((item) => item.prefix === "APPROVAL" && item.artifactId === approvalTarget.id &&
      item.artifactVersion === approvalTarget.version && item.approvalStage === approvalStage);
    const subject = `${approvalTarget.id} version ${approvalTarget.version}`;
    const approved = existing.find((item) => item.status === "approved");
    if (approved) throw new Error(`${subject} is already approved for ${approvalStage} by ${approved.id}. No new request is needed.`);
    const pending = existing.find((item) => item.status === "pending");
    if (pending) throw new Error(`${pending.id} already asks for the ${approvalStage} approval of ${subject}. Use it instead of a new request.`);
  }
  const collectionReferences = new Map<string, string[]>();
  for (const field of definition.requiredReferenceCollections ?? []) {
    const values = suppliedReferences.get(field) ?? [];
    if (values.length === 0) throw new Error(`Provide at least one --reference ${field}=ID for this artifact.`);
    collectionReferences.set(field, values);
  }

  const templatePath = findArtifactTemplate(projectDirectory, config, TEMPLATE_BY_PREFIX[prefix], getFrameworkRoot());
  let content = readFileSync(templatePath, "utf8");
  const date = localDate(now);
  const created = timestamp(now);
  const frontmatterMatch = content.match(/^(---[ \t]*\r?\n)([\s\S]*?)(\r?\n---[ \t]*(?:\r?\n|$))/);
  if (!frontmatterMatch) throw new Error(`Template ${TEMPLATE_BY_PREFIX[prefix]} has no valid frontmatter.`);
  const metadata = record(parse(frontmatterMatch[2]));
  const id = createArtifactId(prefix, config, catalog.map((item) => item.id));
  metadata.id = id;
  metadata.title = input.title;
  metadata.version = 1;
  metadata.created_at = prefix === "APPROVAL" ? undefined : created;
  metadata.updated_at = prefix === "APPROVAL" ? undefined : created;
  if (prefix === "APPROVAL") { metadata.created = created; metadata.updated = created; }
  const requiredFields = new Set([...(definition.requiredReferences ?? []), ...(definition.requiredReferenceCollections ?? [])]);
  // Drop the template's example links (plain or nested) so they cannot be
  // mistaken for real references; keep the new artifact's own ID and title.
  for (const [field, value] of Object.entries(metadata)) {
    if (field === "id" || field === "title" || requiredFields.has(field)) continue;
    const containsArtifactId = (JSON.stringify(value) ?? "").search(ARTIFACT_REFERENCE_PATTERN) >= 0;
    if (containsArtifactId) delete metadata[field];
  }
  for (const [field, values] of suppliedReferences) {
    metadata[field] = collectionReferences.has(field) || values.length > 1 ? values : values[0];
  }
  for (const [field, values] of collectionReferences) metadata[field] = values;
  if (prefix === "REVIEW") metadata.review_type = input.reviewType;
  if (approvalTarget) {
    metadata.artifact_type = approvalTarget.type;
    metadata.artifact_id = approvalTarget.id;
    metadata.artifact_version = approvalTarget.version;
    metadata.approval_stage = approvalStage;
  }
  const yaml = stringify(metadata).trimEnd();
  content = `${frontmatterMatch[1]}${yaml}${frontmatterMatch[3]}${content.slice(frontmatterMatch[0].length)}`;
  const bodyStart = content.indexOf(frontmatterMatch[3]) + frontmatterMatch[3].length;
  const frontmatter = content.slice(0, bodyStart);
  const body = content.slice(bodyStart).replace(new RegExp(ARTIFACT_REFERENCE_PATTERN.source, "g"), "[artifact ID]");
  content = `${frontmatter}${body}`.replace(/\[Title\]/g, () => input.title).replace(/YYYY-MM-DD/g, date);
  mkdirSync(directory, { recursive: true });
  const path = join(directory, artifactFileName(id, input.title));
  writeFileSync(path, content, { flag: "wx" });
  return { id, filePath: relative(projectDirectory, path) };
}
