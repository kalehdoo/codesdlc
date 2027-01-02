import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FRONTMATTER_PATTERN as FRONTMATTER, updateFrontmatter } from "../frontmatter.js";
import { APPROVAL_STAGE_TARGETS, createArtifact } from "../artifacts/create.js";
import type { ArtifactCatalogItem } from "../catalog.js";
import { loadProjectCatalog } from "../project.js";
import { findArtifact } from "../queries.js";
import { writeTextFile } from "../files.js";

export const APPROVAL_DECISIONS = ["approved", "rejected", "changes_requested"] as const;
export type ApprovalDecision = (typeof APPROVAL_DECISIONS)[number];

const DECISION_LABELS: Record<ApprovalDecision, string> = {
  approved: "Approved",
  rejected: "Rejected",
  changes_requested: "Changes requested"
};

/** Artifact types whose status is set to approved when their approval is granted. */
const STATUS_TARGETS = ["SPEC", "PLAN", "TEST-PLAN"];
/** Target statuses that can still receive an approval decision. */
const DECIDABLE_TARGET_STATUSES = ["draft", "in_review", "changes_requested", "approved"];


export interface ApprovalDecisionInput {
  approvalId: string;
  decision: ApprovalDecision;
  approver: string;
  comments?: string;
  /** Defaults to the current time. */
  now?: Date;
  /** IANA time zone used for the recorded time. Defaults to the system time zone. */
  timeZone?: string;
}

export interface PendingApproval {
  approval: ArtifactCatalogItem;
  target: ArtifactCatalogItem;
  /** Absolute path of the approval file. */
  approvalPath: string;
  /** Absolute path of the approved artifact's file. */
  targetPath: string;
  /** The target status to set when the decision is approved, if it changes. */
  targetStatusOnApproval?: string;
}

export interface RecordedApprovalDecision {
  approvalId: string;
  approvalPath: string;
  decision: ApprovalDecision;
  recordedAt: string;
  /** Set when the target artifact's status was changed to approved. */
  targetStatusUpdated?: { id: string; path: string; from: string; to: string };
}

function isDecision(value: string): value is ApprovalDecision {
  return (APPROVAL_DECISIONS as readonly string[]).includes(value);
}

function loadCatalog(projectDirectory: string): ArtifactCatalogItem[] {
  return loadProjectCatalog(projectDirectory, { requireConfig: "recording an approval decision" }).catalog;
}

/**
 * Find a pending approval and the exact artifact version it asks a human to
 * decide on, refusing anything that cannot be decided as recorded.
 */
export function findPendingApproval(projectDirectory: string, approvalId: string): PendingApproval {
  const catalog = loadCatalog(projectDirectory);
  const approval = findArtifact(catalog, approvalId, "Approval");
  if (approval.prefix !== "APPROVAL") throw new Error(`${approvalId} is a ${approval.type}, not an approval record.`);
  if (approval.status !== "pending") {
    throw new Error(`${approvalId} is already ${approval.status}. Recorded decisions are not changed; create a new approval request instead.`);
  }
  if (!approval.artifactId) throw new Error(`${approvalId} does not name the artifact to approve (artifact_id).`);

  const target = catalog.find((item) => item.id === approval.artifactId);
  if (!target) throw new Error(`${approvalId} targets ${approval.artifactId}, which was not found.`);
  if (target.version !== approval.artifactVersion) {
    throw new Error(
      `${approvalId} asks for a decision on ${target.id} version ${approval.artifactVersion}, but ${target.id} is now version ${target.version}. ` +
      `Create a new approval request for version ${target.version}.`
    );
  }

  return {
    approval,
    target,
    approvalPath: join(projectDirectory, approval.path),
    targetPath: join(projectDirectory, target.path),
    targetStatusOnApproval: statusOnApproval(target)
  };
}

/** The status approval gives the target, if it changes. Throws when the target can no longer be approved. */
function statusOnApproval(target: ArtifactCatalogItem): string | undefined {
  if (!STATUS_TARGETS.includes(target.prefix)) return undefined;
  if (!DECIDABLE_TARGET_STATUSES.includes(target.status)) {
    throw new Error(`${target.id} is ${target.status}, so it can no longer be approved.`);
  }
  return target.status === "approved" ? undefined : "approved";
}

/** What a person is asked to decide: an existing pending approval, or one still to be created. */
export interface ApprovalRequest extends Pick<PendingApproval, "target" | "targetStatusOnApproval"> {
  /** Absent when no approval record exists yet for this version and stage. */
  approval?: ArtifactCatalogItem;
  stage?: string;
}

/**
 * Find what to decide from an approval ID, or from the ID of the artifact to
 * approve. For an artifact, uses the pending approval of its current version
 * when there is one. Writes nothing.
 */
export function findApprovalRequest(projectDirectory: string, idOrStart: string, stage?: string): ApprovalRequest {
  const catalog = loadCatalog(projectDirectory);
  const item = findArtifact(catalog, idOrStart);
  const { id } = item;
  if (item.prefix === "APPROVAL") {
    if (stage !== undefined && stage !== item.approvalStage) {
      throw new Error(`${id} is for stage ${item.approvalStage ?? "(not set)"}, not ${stage}.`);
    }
    return { ...findPendingApproval(projectDirectory, id), stage: item.approvalStage };
  }

  const stages = Object.keys(APPROVAL_STAGE_TARGETS).filter((name) => APPROVAL_STAGE_TARGETS[name] === item.type);
  if (stages.length === 0) throw new Error(`${id} is a ${item.type}, which has no approval stage.`);
  if (stage !== undefined && !stages.includes(stage)) {
    throw new Error(`Stage ${stage} cannot approve ${id}; use ${stages.join(" or ")}.`);
  }

  const approvals = catalog.filter((record) => record.prefix === "APPROVAL" && record.artifactId === id &&
    record.artifactVersion === item.version && (stage === undefined || record.approvalStage === stage));
  const pending = approvals.filter(({ status }) => status === "pending");
  if (pending.length > 1) {
    throw new Error(`${id} has more than one pending approval: ${pending.map((record) => record.id).join(", ")}. Name the one to decide.`);
  }
  if (pending.length === 1) return { ...findPendingApproval(projectDirectory, pending[0].id), stage: pending[0].approvalStage };

  const newStage = stage ?? (stages.length === 1 ? stages[0] : undefined);
  if (!newStage) throw new Error(`Add --stage to say what you are deciding about ${id}: ${stages.join(" or ")}.`);
  const approved = approvals.find((record) => record.status === "approved" && record.approvalStage === newStage);
  if (approved) throw new Error(`${id} version ${item.version} is already approved for ${newStage} by ${approved.id}.`);
  return { target: item, stage: newStage, targetStatusOnApproval: statusOnApproval(item) };
}

/**
 * The ID of the approval record for a request, creating the record when there
 * is none. Refuses when the artifact has changed version since it was shown.
 */
export function ensureApprovalRecord(projectDirectory: string, shown: ApprovalRequest, now = new Date()): string {
  if (shown.approval) return shown.approval.id;
  const { target, approval } = findApprovalRequest(projectDirectory, shown.target.id, shown.stage);
  if (target.version !== shown.target.version) {
    throw new Error(`${target.id} changed from version ${shown.target.version} to ${target.version} while you were deciding. Review the new version and try again.`);
  }
  return approval?.id ?? createArtifact(projectDirectory, {
    type: "APPROVAL",
    title: `${shown.stage === "human_validation" ? "Validate" : shown.stage === "workflow_profile" ? "Workflow profile for" : "Approve"} ${target.id} version ${target.version}`,
    references: [`artifact_id=${target.id}`],
    stage: shown.stage
  }, now).id;
}

function zonedParts(date: Date, timeZone: string): { date: string; dateTime: string; preciseTime: string; offset: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      timeZoneName: "longOffset"
    }).formatToParts(date).map((part) => [part.type, part.value])
  );
  const offset = parts.timeZoneName === "GMT" ? "+00:00" : String(parts.timeZoneName).replace("GMT", "");
  const day = `${parts.year}-${parts.month}-${parts.day}`;
  const time = `${day}T${parts.hour}:${parts.minute}:${parts.second}`;
  return {
    date: day,
    dateTime: `${time}${offset}`,
    // Metadata keeps milliseconds, so that a quick decision is never earlier than the artifact's creation.
    preciseTime: `${time}.${String(date.getUTCMilliseconds()).padStart(3, "0")}${offset}`,
    offset
  };
}

function singleLine(value: string): string {
  return value.replace(/\s*\r?\n\s*/g, " ").trim();
}

function setRecordField(section: string, field: string, value: string): string {
  const line = new RegExp(`^(-\\s*\\*\\*${field}:\\*\\*).*$`, "im");
  return line.test(section) ? section.replace(line, `$1 ${value}`) : `${section.trimEnd()}\n- **${field}:** ${value}\n`;
}

function updateBody(
  body: string,
  label: string,
  record: { approver: string; dateTime: string; timeZone: string; comments: string; date: string }
): string {
  let updated = body.replace(/^\*\*Decision:\*\*.*$/m, `**Decision:** ${label}`);

  const fields: Array<[string, string]> = [
    ["Approver", record.approver],
    ["Date and time", record.dateTime],
    ["Timezone", record.timeZone],
    ["Decision", label],
    ["Comments", record.comments]
  ];
  const recordSection = /(##\s*8\.\s*Approval record[^\n]*\n)([\s\S]*?)(?=\n##\s|$)/i;
  const sectionMatch = updated.match(recordSection);
  if (sectionMatch) {
    let section = sectionMatch[2];
    for (const [field, value] of fields) section = setRecordField(section, field, value);
    updated = updated.replace(recordSection, `${sectionMatch[1]}${section}`);
  } else {
    updated = `${updated.trimEnd()}\n\n## 8. Approval record\n\n${fields.map(([field, value]) => `- **${field}:** ${value}`).join("\n")}\n`;
  }

  const history = /(##\s*9\.\s*History[^\n]*\n[\s\S]*?)(\n(?!\|)|$)/i;
  const historyMatch = updated.match(history);
  if (historyMatch && /\n\|/.test(historyMatch[1])) {
    const row = `| ${record.date} | ${record.approver} | ${label} | Decision recorded with codesdlc record-approval |`;
    const tableEnd = historyMatch.index! + historyMatch[1].trimEnd().length;
    updated = `${updated.slice(0, tableEnd)}\n${row}${updated.slice(tableEnd)}`;
  }

  return updated.endsWith("\n") ? updated : `${updated}\n`;
}

/**
 * Record a human's decision on a pending approval: complete the approval
 * record with the approver, decision, and time zone-qualified time, and, when
 * a specification, plan, or test plan is approved, set its status to
 * approved. The CLI wrapper only allows this from an interactive terminal.
 */
export function recordApprovalDecision(
  projectDirectory: string,
  input: ApprovalDecisionInput
): RecordedApprovalDecision {
  if (!isDecision(input.decision)) {
    throw new Error(`Unknown decision ${JSON.stringify(input.decision)}; use one of ${APPROVAL_DECISIONS.join(", ")}.`);
  }
  const approver = singleLine(input.approver);
  if (!approver) throw new Error("An approver name is required.");

  const pending = findPendingApproval(projectDirectory, input.approvalId);
  const timeZone = input.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { date, dateTime, preciseTime, offset } = zonedParts(input.now ?? new Date(), timeZone);
  const label = DECISION_LABELS[input.decision];
  const comments = singleLine(input.comments ?? "") || "None.";

  const originalApproval = readFileSync(pending.approvalPath, "utf8");
  const frontmatterUpdated = updateFrontmatter(originalApproval, { status: input.decision, approver, updated: preciseTime });
  const bodyStart = frontmatterUpdated.match(FRONTMATTER)![0].length;
  const approvalContent = frontmatterUpdated.slice(0, bodyStart) + updateBody(frontmatterUpdated.slice(bodyStart), label, {
    approver,
    dateTime,
    timeZone: `${timeZone} (UTC${offset})`,
    comments,
    date
  });

  const result: RecordedApprovalDecision = {
    approvalId: pending.approval.id,
    approvalPath: pending.approval.path,
    decision: input.decision,
    recordedAt: dateTime
  };

  writeTextFile(pending.approvalPath, approvalContent);

  if (input.decision === "approved" && pending.targetStatusOnApproval) {
    try {
      const targetContent = updateFrontmatter(readFileSync(pending.targetPath, "utf8"), {
        status: pending.targetStatusOnApproval,
        updated_at: preciseTime
      });
      writeTextFile(pending.targetPath, targetContent);
    } catch (error) {
      writeTextFile(pending.approvalPath, originalApproval);
      throw new Error(
        `Unable to update ${pending.target.id}; the approval decision was not recorded: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error }
      );
    }
    result.targetStatusUpdated = {
      id: pending.target.id,
      path: pending.target.path,
      from: pending.target.status,
      to: pending.targetStatusOnApproval
    };
  }

  return result;
}
