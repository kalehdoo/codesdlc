import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseDocument } from "yaml";
import { buildArtifactCatalog, type ArtifactCatalogItem } from "../core/catalog.js";
import { findProjectConfigPath, readProjectConfig, resolveSelectedProjectPath } from "../core/config.js";
import { writeRegistryTextFile } from "../core/registry.js";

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

const FRONTMATTER = /^(---[ \t]*\r?\n)([\s\S]*?)(\r?\n---[ \t]*(?:\r?\n|$))/;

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
  const configPath = resolveSelectedProjectPath(projectDirectory, findProjectConfigPath(projectDirectory));
  if (!existsSync(configPath)) throw new Error("Initialize codesdlc before recording an approval decision.");
  return buildArtifactCatalog(projectDirectory, readProjectConfig(configPath));
}

/**
 * Find a pending approval and the exact artifact version it asks a human to
 * decide on, refusing anything that cannot be decided as recorded.
 */
export function findPendingApproval(projectDirectory: string, approvalId: string): PendingApproval {
  const catalog = loadCatalog(projectDirectory);
  const matches = catalog.filter((item) => item.id === approvalId);
  if (matches.length === 0) throw new Error(`Approval ${approvalId} was not found in the configured artifact directories.`);
  if (matches.length > 1) throw new Error(`Approval ID ${approvalId} is used by more than one file: ${matches.map((item) => item.path).join(", ")}.`);

  const approval = matches[0];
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

  let targetStatusOnApproval: string | undefined;
  if (STATUS_TARGETS.includes(target.prefix)) {
    if (!DECIDABLE_TARGET_STATUSES.includes(target.status)) {
      throw new Error(`${target.id} is ${target.status}, so it can no longer be approved.`);
    }
    if (target.status !== "approved") targetStatusOnApproval = "approved";
  }

  return {
    approval,
    target,
    approvalPath: join(projectDirectory, approval.path),
    targetPath: join(projectDirectory, target.path),
    targetStatusOnApproval
  };
}

function zonedParts(date: Date, timeZone: string): { date: string; dateTime: string; offset: string } {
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
  return { date: day, dateTime: `${day}T${parts.hour}:${parts.minute}:${parts.second}${offset}`, offset };
}

function updateFrontmatter(content: string, values: Record<string, string>): string {
  const match = content.match(FRONTMATTER);
  if (!match) throw new Error("The artifact has no YAML frontmatter.");
  const document = parseDocument(match[2]);
  // New plain scalars, so an empty quoted template value does not keep its quotes.
  for (const [key, value] of Object.entries(values)) document.set(key, document.createNode(value));
  return `${match[1]}${document.toString().trimEnd()}${match[3]}${content.slice(match[0].length)}`;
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
  const { date, dateTime, offset } = zonedParts(input.now ?? new Date(), timeZone);
  const label = DECISION_LABELS[input.decision];
  const comments = singleLine(input.comments ?? "") || "None.";

  const originalApproval = readFileSync(pending.approvalPath, "utf8");
  const frontmatterUpdated = updateFrontmatter(originalApproval, { status: input.decision, approver, updated: date });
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

  writeRegistryTextFile(pending.approvalPath, approvalContent);

  if (input.decision === "approved" && pending.targetStatusOnApproval) {
    try {
      const targetContent = updateFrontmatter(readFileSync(pending.targetPath, "utf8"), {
        status: pending.targetStatusOnApproval,
        updated_at: date
      });
      writeRegistryTextFile(pending.targetPath, targetContent);
    } catch (error) {
      writeRegistryTextFile(pending.approvalPath, originalApproval);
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
