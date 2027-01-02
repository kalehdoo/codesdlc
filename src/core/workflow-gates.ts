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
  /** REVIEW only: what was reviewed (`review_type`). */
  reviewType?: string;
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

export interface ChangeProfile {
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

/**
 * Whether a review covers the implementation. Reviews of a specification or a
 * request do not count. Reviews without a type are from before 0.8.0 and do.
 */
export function isCodeReview(artifact: { prefix: string; reviewType?: string }): boolean {
  return artifact.prefix === "REVIEW" && (artifact.reviewType === undefined || artifact.reviewType === "code");
}

/** One lifecycle stage of a change, and what closing the change as completed still needs from it. */
export interface CompletionStage {
  stage: "specification" | "implementation_plan" | "task_generation" | "test_plan" | "code_review" | "human_validation" | "implementation_report";
  /** Whether the change's workflow profile requires this stage. */
  required: boolean;
  /** Unmet requirements, worded to follow "requires". Can be non-empty for an optional stage that was started. */
  missing: string[];
}

function completionStages(
  changeRequest: WorkflowArtifact,
  stages: WorkflowStages,
  members: WorkflowArtifact[],
  artifacts: WorkflowArtifact[],
  /** How to word the unfinished tasks, for a reader who sees the tasks listed or one who does not. */
  describeTasks = (unfinished: WorkflowArtifact[], total: number) => `${unfinished.length} of ${total} left`
): CompletionStage[] {
  const has = (prefix: string, status: string) => members.some((artifact) => artifact.prefix === prefix && artifact.status === status);
  const check = (stage: CompletionStage["stage"], satisfied: boolean, requirement: string): CompletionStage => {
    const required = stageRequires(stages, stage, "required");
    return { stage, required, missing: required && !satisfied ? [requirement] : [] };
  };

  const tasks = check("task_generation", has("TASK", "completed"), "at least one completed task");
  const allTasks = members.filter((artifact) => artifact.prefix === "TASK");
  const unfinished = allTasks.filter((task) => !FINISHED_TASK_STATUSES.includes(task.status));
  // One requirement however many tasks are left; it also covers having none completed yet.
  if (unfinished.length > 0) tasks.missing = [`every task to be completed or cancelled (${describeTasks(unfinished, allTasks.length)})`];
  return [
    check("specification", has("SPEC", "approved"), "an approved specification"),
    check("implementation_plan", has("PLAN", "approved"), "an approved implementation plan"),
    tasks,
    check("test_plan", has("TEST-PLAN", "approved"), "an approved test plan"),
    check("code_review", members.some((artifact) => isCodeReview(artifact) && artifact.status === "completed"), "a completed code review"),
    check(
      "human_validation",
      hasApproval(changeRequest, HUMAN_VALIDATION_APPROVAL_STAGE, artifacts),
      `an approved ${HUMAN_VALIDATION_APPROVAL_STAGE} approval for ${changeRequest.id} version ${changeRequest.version}`
    ),
    check("implementation_report", has("REPORT", "final"), "a final implementation report")
  ];
}

function isUndelivered(changeRequest: WorkflowArtifact): boolean {
  return changeRequest.status === "closed" && (UNDELIVERED_RESOLUTIONS as readonly unknown[]).includes(changeRequest.resolution);
}

function checkCompletion(
  changeRequest: WorkflowArtifact,
  change: ChangeProfile,
  members: WorkflowArtifact[],
  artifacts: WorkflowArtifact[]
): WorkflowGateIssue[] {
  const listTasks = (unfinished: WorkflowArtifact[]) => unfinished.map(({ id, status }) => `${id} is ${status}`).join(", ");
  return completionStages(changeRequest, change.stages, members, artifacts, listTasks).flatMap(({ missing }) => missing.map((requirement) => ({
    file: changeRequest.file,
    message: `${changeRequest.id} is closed, but its ${change.profile} profile requires ${requirement}.`
  })));
}

export interface WorkflowContext {
  projectDefault: ChangeProfile;
  /** Each change request's profile, by ID. */
  changeProfiles: Map<string, ChangeProfile>;
  /** The change request each artifact belongs to, by artifact ID. */
  changeOf: Map<string, string | undefined>;
  byId: Map<string, WorkflowArtifact>;
  /** Problems with the profiles that change requests ask for. */
  profileIssues: WorkflowGateIssue[];
}

function workflowContext(artifacts: WorkflowArtifact[], workflow: Record<string, unknown>): WorkflowContext {
  const profileIssues: WorkflowGateIssue[] = [];
  const byId = new Map(artifacts.map((artifact) => [artifact.id, artifact]));
  const defaultProfile = isWorkflowProfileName(workflow.profile) ? workflow.profile : DEFAULT_WORKFLOW_PROFILE;
  const changeProfiles = new Map<string, ChangeProfile>();
  for (const artifact of artifacts) {
    if (artifact.prefix !== "CR") continue;
    changeProfiles.set(artifact.id, resolveChangeProfile(artifact, defaultProfile, workflow, artifacts, profileIssues));
  }
  return {
    projectDefault: { profile: defaultProfile, stages: effectiveWorkflowStages(defaultProfile, workflow) },
    changeProfiles,
    changeOf: new Map(artifacts.map((artifact) => [artifact.id, changeRequestFor(artifact, byId)])),
    byId,
    profileIssues
  };
}

function membersOf(changeRequest: WorkflowArtifact, artifacts: WorkflowArtifact[], context: WorkflowContext): WorkflowArtifact[] {
  return artifacts.filter((artifact) => artifact.prefix !== "CR" && context.changeOf.get(artifact.id) === changeRequest.id);
}

/** Workflow results shared by every change, so that describing many changes evaluates the project once. */
export interface WorkflowEvaluation {
  artifacts: WorkflowArtifact[];
  workflow: Record<string, unknown> | undefined;
  context: WorkflowContext;
  gateIssues: WorkflowGateIssue[];
}

export function evaluateWorkflow(artifacts: WorkflowArtifact[], config: unknown): WorkflowEvaluation {
  const workflow = isRecord(config) && isRecord(config.workflow) ? config.workflow : undefined;
  return { artifacts, workflow, context: workflowContext(artifacts, workflow ?? {}), gateIssues: validateWorkflowGates(artifacts, config) };
}

export interface ChangeCompletion {
  /** Absent when the project has no valid workflow configuration, in which case nothing is required. */
  profile?: WorkflowProfileName;
  /** False for a change closed without delivery: nothing further is required of it. */
  applies: boolean;
  stages: CompletionStage[];
  /** Artifacts that belong to the change, without the change request itself. */
  members: WorkflowArtifact[];
  /** Workflow gate issues on the change and its artifacts, other than the unmet requirements in `stages`. */
  issues: WorkflowGateIssue[];
}

/**
 * What a change has and still needs before it can be closed as completed,
 * whatever its current status. Uses the same requirements that
 * `validateWorkflowGates` applies to closed changes.
 */
export function evaluateChangeCompletion(
  changeRequest: WorkflowArtifact,
  artifacts: WorkflowArtifact[],
  config: unknown,
  { workflow, context, gateIssues } = evaluateWorkflow(artifacts, config)
): ChangeCompletion {
  const members = membersOf(changeRequest, artifacts, context);
  const change = context.changeProfiles.get(changeRequest.id) ?? context.projectDefault;
  const applies = workflow !== undefined && !isUndelivered(changeRequest);

  const files = new Set([changeRequest, ...members].map(({ file }) => file));
  const completionMessages = new Set(checkCompletion(changeRequest, change, members, artifacts).map(({ message }) => message));
  return {
    profile: workflow && change.profile,
    applies,
    stages: completionStages(changeRequest, applies ? change.stages : {}, members, artifacts)
      .map((stage) => applies ? stage : { ...stage, missing: [] }),
    members,
    issues: gateIssues.filter(({ file, message }) => files.has(file) && !completionMessages.has(message))
  };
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
  const context = workflowContext(artifacts, workflow);
  const { byId, changeOf, changeProfiles, projectDefault } = context;
  const issues: WorkflowGateIssue[] = [...context.profileIssues];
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

    if (changeRequest.status !== "closed" || isUndelivered(changeRequest)) continue;
    const change = changeProfiles.get(changeRequest.id) ?? projectDefault;
    issues.push(...checkCompletion(changeRequest, change, membersOf(changeRequest, artifacts, context), artifacts));
  }

  return issues;
}
