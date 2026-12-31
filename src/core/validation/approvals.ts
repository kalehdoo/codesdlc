import { ARTIFACT_TYPE_PREFIXES } from "../artifact-definitions.js";
import { type ArtifactIssue, type ArtifactRecord } from "./types.js";
export function extractApprovalField(
  section: string,
  field: string
): string | null {
  const escaped = field.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const match = section.match(
    new RegExp(`\\*\\*${escaped}:\\*\\*\\s*([^\\r\\n]+)`, "i")
  );

  if (!match) {
    return null;
  }

  const value = match[1].trim();

  if (
    !value ||
    value === "-" ||
    /^\[.*\]$/.test(value) ||
    /^YYYY-MM-DD$/i.test(value)
  ) {
    return null;
  }

  return value;
}

export function validateApprovals(
  approvals: ArtifactRecord[],
  recordsById: Map<string, ArtifactRecord>
): ArtifactIssue[] {
  const issues: ArtifactIssue[] = [];

  for (const approval of approvals) {
    const addIssue = (message: string) => {
      issues.push({
        file: approval.file,
        message
      });
    };

    const prefix = approval.artifactType
      ? ARTIFACT_TYPE_PREFIXES[approval.artifactType]
      : undefined;

    if (!prefix) {
      addIssue(
        "Invalid or missing artifact_type in approval metadata."
      );
      continue;
    }

    if (
      !approval.artifactId ||
      !approval.artifactId.startsWith(`${prefix}-`)
    ) {
      addIssue(
        `artifact_id must use the ${prefix}-NNNN format for artifact_type ${approval.artifactType}.`
      );
      continue;
    }

    if (
      typeof approval.artifactVersion !== "number" ||
      !Number.isInteger(approval.artifactVersion) ||
      approval.artifactVersion < 1
    ) {
      addIssue(
        "artifact_version must be a positive integer."
      );
      continue;
    }

    const target = recordsById.get(approval.artifactId);

    if (!target) {
      addIssue(
        `Approval references missing artifact ${approval.artifactId}.`
      );
      continue;
    }

    // A decided approval of an earlier version is preserved history; workflow
    // gates separately require an approval of the current version. Only a
    // pending request for a superseded version is a problem.
    if (target.version !== approval.artifactVersion && approval.status === "pending") {
      addIssue(
        `Pending approval request for version ${approval.artifactVersion} of ${approval.artifactId} is stale: the current version is ${target.version}. Create a new approval request for version ${target.version}.`
      );
    }

    if (approval.status !== "approved") {
      continue;
    }

    const metadataApprover = approval.approver?.trim();

    const approvalRecordMatch = approval.content.match(
      /##\s*8\.\s*Approval record([\s\S]*?)(?=\n##\s|\s*$)/i
    );

    const recordSection = approvalRecordMatch?.[1] ?? "";

    const recordApprover = extractApprovalField(
      recordSection,
      "Approver"
    );

    const dateTime = extractApprovalField(
      recordSection,
      "Date and time"
    );

    const timezone = extractApprovalField(
      recordSection,
      "Timezone"
    );

    const decision = extractApprovalField(
      recordSection,
      "Decision"
    );

    if (!metadataApprover) {
      addIssue(
        "Approved records require a non-empty approver in metadata."
      );
    }

    if (!recordApprover || !dateTime || !timezone) {
      addIssue(
        "Approved records require approver, date and time, and timezone in the approval record section."
      );
    }

    if (
      !decision ||
      decision.toLowerCase() !== "approved"
    ) {
      addIssue(
        "The approval record decision must be Approved when status is approved."
      );
    }

    if (
      metadataApprover &&
      recordApprover &&
      metadataApprover !== recordApprover
    ) {
      addIssue(
        "The metadata approver does not match the approver in the approval record."
      );
    }
  }

  return issues;
}
