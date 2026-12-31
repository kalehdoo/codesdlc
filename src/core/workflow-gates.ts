import type { ArtifactReference } from "./relationships.js";
import {
  compareWorkflowProfiles,
  DEFAULT_WORKFLOW_PROFILE,
  effectiveWorkflowStages,
  isWorkflowProfileName,
  stageRequires,
  WORKFLOW_PROFILES,
  type WorkflowProfileName,
  type WorkflowStages
} from "./workflow-profiles.js";

export interface WorkflowArtifact {
  id: string;
  prefix: string;
  status: string;
  version: number;
  file: string;
  artifactId?: string;
  artifactVersion?: number;
  approvalStage?: string;
  /** CR only: the requested per-change profile (`workflow_profile`). */
  workflowProfile?: unknown;
  /** CR only: why a closed CR was closed (`resolution`). */
  resolution?: unknown;
  references: ArtifactReference[];
}

export interface WorkflowGateIssue {
  file: string;
  message: string;
}

/** Approval stage that authorizes a CR to use a weaker profile than the project default. */
export const WORKFLOW_PROFILE_APPROVAL_STAGE = "workflow_profile";
/** Approval stage that records human validation of a completed CR. */
export const HUMAN_VALIDATION_APPROVAL_STAGE = "human_validation";

/** Resolutions of a closed CR that mean nothing was delivered, so completion checks do not apply. */
export const UNDELIVERED_RESOLUTIONS = ["rejected", "deferred", "cancelled"] as const;
export const CHANGE_REQUEST_RESOLUTIONS = ["completed", ...UNDELIVERED_RESOLUTIONS] as const;

const ACTIVE_TASK_STATUSES = ["in_progress", "in_review", "completed"];
const FINISHED_TASK_STATUSES = ["completed", "cancelled"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function referencedIds(artifact: WorkflowArtifact, field: string): string[] {
  return artifact.references.filter((reference) => reference.field === field).map((reference) => reference.id);
}

function hasApproval(
  target: WorkflowArtifact,
  stage: string,
  artifacts: WorkflowArtifact[]
): boolean {
  return artifacts.some((record) =>
    record.prefix === "APPROVAL" &&
    record.status === "approved" &&
    record.artifactId === target.id &&
    record.artifactVersion === target.version &&
    record.approvalStage === stage
  );
}

/**
 * Find the change request an artifact belongs to by following its metadata
 * links (never body text): a direct `change_request`, then its specification,
 * plan, or approval target, then a CR listed in `related_artifacts`.
 */
function changeRequestFor(
  artifact: WorkflowArtifact,
  byId: Map<string, WorkflowArtifact>,
  visited = new Set<string>()
): string | undefined {
  if (artifact.prefix === "CR") return artifact.id;
  if (visited.has(artifact.id)) return undefined;
  visited.add(artifact.id);

  const direct = referencedIds(artifact, "change_request").find((id) => byId.get(id)?.prefix === "CR");
  if (direct) return direct;

  const parents = [
    ...referencedIds(artifact, "specification"),
    ...referencedIds(artifact, "plan"),
    ...(artifact.artifactId ? [artifact.artifactId] : [])
  ];
  for (const parentId of parents) {
    const parent = byId.get(parentId);
    const found = parent && changeRequestFor(parent, byId, visited);
    if (found) return found;
  }

  return referencedIds(artifact, "related_artifacts").find((id) => byId.get(id)?.prefix === "CR");
}

interface ChangeProfile {
  profile: WorkflowProfileName;
  stages: WorkflowStages;
}

function resolveChangeProfile(
  changeRequest: WorkflowArtifact,
  defaultProfile: WorkflowProfileName,
  workflow: Record<string, unknown>,
  artifacts: WorkflowArtifact[],
  issues: WorkflowGateIssue[]
): ChangeProfile {
  let profile = defaultProfile;
  const requested = changeRequest.workflowProfile;

  if (requested !== undefined) {
    if (!isWorkflowProfileName(requested)) {
      issues.push({
        file: changeRequest.file,
        message: `${changeRequest.id} has an unknown workflow_profile ${JSON.stringify(requested)}; use one of ${WORKFLOW_PROFILES.join(", ")}. The project default ${defaultProfile} applies.`
      });
    } else if (compareWorkflowProfiles(requested, defaultProfile) < 0 &&
      !hasApproval(changeRequest, WORKFLOW_PROFILE_APPROVAL_STAGE, artifacts)) {
      issues.push({
        file: changeRequest.file,
        message: `${changeRequest.id} requests the weaker ${requested} profile, but there is no approved ${WORKFLOW_PROFILE_APPROVAL_STAGE} approval for ${changeRequest.id} version ${changeRequest.version}. The project default ${defaultProfile} applies.`
      });
    } else {
      profile = requested;
    }
  }

  return { profile, stages: effectiveWorkflowStages(profile, workflow) };
}

function checkCompletion(
  changeRequest: WorkflowArtifact,
  change: ChangeProfile,
  members: WorkflowArtifact[],
  artifacts: WorkflowArtifact[],
  issues: WorkflowGateIssue[]
): void {
  const missing = (requirement: string) => issues.push({
    file: changeRequest.file,
    message: `${changeRequest.id} is closed, but its ${change.profile} profile requires ${requirement}.`
  });
  const ofType = (prefix: string, statuses?: string[]) => members.filter((artifact) =>
    artifact.prefix === prefix && (!statuses || statuses.includes(artifact.status))
  );
  const { stages } = change;

  if (stageRequires(stages, "specification", "required") && ofType("SPEC", ["approved"]).length === 0) {
    missing("an approved specification");
  }
  if (stageRequires(stages, "implementation_plan", "required") && ofType("PLAN", ["approved"]).length === 0) {
    missing("an approved implementation plan");
  }
  if (stageRequires(stages, "task_generation", "required") && ofType("TASK", ["completed"]).length === 0) {
    missing("at least one completed task");
  }
  for (const task of ofType("TASK")) {
    if (!FINISHED_TASK_STATUSES.includes(task.status)) {
      missing(`every task to be completed or cancelled (${task.id} is ${task.status})`);
    }
  }
  if (stageRequires(stages, "test_plan", "required") && ofType("TEST-PLAN", ["approved"]).length === 0) {
    missing("an approved test plan");
  }
  if (stageRequires(stages, "code_review", "required") && ofType("REVIEW", ["completed"]).length === 0) {
    missing("a completed review");
  }
  if (stageRequires(stages, "human_validation", "required") &&
    !hasApproval(changeRequest, HUMAN_VALIDATION_APPROVAL_STAGE, artifacts)) {
    missing(`an approved ${HUMAN_VALIDATION_APPROVAL_STAGE} approval for ${changeRequest.id} version ${changeRequest.version}`);
  }
  if (stageRequires(stages, "implementation_report", "required") && ofType("REPORT", ["final"]).length === 0) {
    missing("a final implementation report");
  }
}

/**
 * Apply workflow-profile gates to each change. The project default profile
 * comes from `workflow.profile`; a CR may request another profile, but a
 * weaker one only counts with a recorded human approval. Artifacts not linked
 * to any CR are checked against the project default.
 */
export function validateWorkflowGates(
  artifacts: WorkflowArtifact[],
  config: unknown
): WorkflowGateIssue[] {
  if (!isRecord(config) || !isRecord(config.workflow)) return [];

  const workflow = config.workflow;
  const issues: WorkflowGateIssue[] = [];
  const byId = new Map(artifacts.map((artifact) => [artifact.id, artifact]));

  let defaultProfile = DEFAULT_WORKFLOW_PROFILE;
  if (isWorkflowProfileName(workflow.profile)) defaultProfile = workflow.profile;
  const projectDefault: ChangeProfile = {
    profile: defaultProfile,
    stages: effectiveWorkflowStages(defaultProfile, workflow)
  };

  const changeProfiles = new Map<string, ChangeProfile>();
  for (const artifact of artifacts) {
    if (artifact.prefix !== "CR") continue;
    changeProfiles.set(artifact.id, resolveChangeProfile(artifact, defaultProfile, workflow, artifacts, issues));
  }

  const changeOf = new Map(artifacts.map((artifact) => [artifact.id, changeRequestFor(artifact, byId)]));
  const profileOf = (artifact: WorkflowArtifact): ChangeProfile => {
    const changeRequestId = changeOf.get(artifact.id);
    return (changeRequestId && changeProfiles.get(changeRequestId)) || projectDefault;
  };

  const approvedTargets = [
    { prefix: "SPEC", stage: "specification" },
    { prefix: "PLAN", stage: "implementation_plan" },
    { prefix: "TEST-PLAN", stage: "test_plan" }
  ];
  for (const rule of approvedTargets) {
    for (const artifact of artifacts) {
      if (artifact.prefix !== rule.prefix || artifact.status !== "approved") continue;
      if (!stageRequires(profileOf(artifact).stages, rule.stage, "require_human_approval")) continue;
      if (!hasApproval(artifact, rule.stage, artifacts)) {
        issues.push({
          file: artifact.file,
          message: `Workflow requires an approved ${rule.stage} approval for ${artifact.id} version ${artifact.version}.`
        });
      }
    }
  }

  for (const task of artifacts) {
    if (task.prefix !== "TASK" || !ACTIVE_TASK_STATUSES.includes(task.status)) continue;
    const { stages } = profileOf(task);
    if (!stageRequires(stages, "implementation", "require_approved_readiness")) continue;

    for (const requiredField of ["specification", "plan"]) {
      const reference = task.references.find((item) => item.field === requiredField);
      const target = reference && byId.get(reference.id);
      if (!target || target.status !== "approved") {
        issues.push({
          file: task.file,
          message: `Implementation readiness requires TASK ${task.id} to reference an approved ${requiredField}.`
        });
      }
    }

    if (stageRequires(stages, "test_plan", "required")) {
      const specifications = referencedIds(task, "specification");
      const hasApprovedTestPlan = artifacts.some((artifact) =>
        artifact.prefix === "TEST-PLAN" &&
        artifact.status === "approved" &&
        referencedIds(artifact, "specification").some((id) => specifications.includes(id))
      );
      if (!hasApprovedTestPlan) {
        issues.push({
          file: task.file,
          message: `Implementation readiness requires an approved test plan for ${specifications.join(", ") || "the task's specification"} before TASK ${task.id} starts.`
        });
      }
    }
  }

  for (const changeRequest of artifacts) {
    if (changeRequest.prefix !== "CR") continue;

    const resolution = changeRequest.resolution;
    if (resolution !== undefined &&
      !(CHANGE_REQUEST_RESOLUTIONS as readonly unknown[]).includes(resolution)) {
      issues.push({
        file: changeRequest.file,
        message: `${changeRequest.id} has an unknown resolution ${JSON.stringify(resolution)}; use one of ${CHANGE_REQUEST_RESOLUTIONS.join(", ")}.`
      });
      continue;
    }

    if (changeRequest.status !== "closed") continue;
    if ((UNDELIVERED_RESOLUTIONS as readonly unknown[]).includes(resolution)) continue;

    const members = artifacts.filter((artifact) =>
      artifact.prefix !== "CR" && changeOf.get(artifact.id) === changeRequest.id
    );
    const change = changeProfiles.get(changeRequest.id) ?? projectDefault;
    checkCompletion(changeRequest, change, members, artifacts, issues);
  }

  return issues;
}
