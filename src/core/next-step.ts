import type { ArtifactCatalogItem } from "./catalog.js";
import type { ChangeOverview, ChangeStage } from "./queries.js";
import { ANY_PREFIX, idPattern } from "./id-pattern.js";
import { isWorkflowProfileName } from "./workflow-profiles.js";

export interface NextStep {
  /** The stage being worked on; absent when the step concerns the change request itself. */
  stage?: ChangeStage["stage"];
  text: string;
  /** The agent skill that does the step. Absent when there is nothing for an agent to do. */
  skill?: { name: string; id: string; /** What to ask the agent. */ prompt: string };
  /** A codesdlc command that does the step, or records it once the work is done. Absent when no command applies. */
  command?: string;
  /** How the command relates to the skill, as a heading. Present with `command`. */
  commandLabel?: string;
  /** What to know before running the command. Present with `command`. */
  commandNote?: string;
}

/** An approval that a person can record now, and that the change needs. */
export interface RequiredApproval {
  /** The artifact to decide on. */
  target: ArtifactCatalogItem;
  /** The stage it belongs to; absent for the choice of a lighter workflow. */
  stage?: ChangeStage["stage"];
  command: string;
}

type Progress = Omit<ChangeOverview, "nextStep" | "requiredApprovals">;
type Suggestion = Pick<NextStep, "stage" | "text" | "command"> & { skill?: [name: string, id: string] };

const ID = idPattern(ANY_PREFIX);

/**
 * Commands are meant to be copied into a shell, so they are built only from
 * fixed text and well-formed IDs, never from titles or other project text.
 */
function command(ids: string[], text: string): string | undefined {
  return ids.every((id) => ID.test(id)) ? `codesdlc ${text}` : undefined;
}

const approveCommand = (id: string, stage?: string) => command([id], `record-approval ${id}${stage ? ` --stage ${stage}` : ""} --decision approved`);

/** Approvals of an artifact's current version for one stage, whatever was decided. */
function approvalsOf(change: Progress, target: ArtifactCatalogItem, stage: string): ArtifactCatalogItem[] {
  return [...change.stages.find((item) => item.stage === "human_validation")!.artifacts, ...change.approvals, ...change.other]
    .filter((item) => item.prefix === "APPROVAL" && item.artifactId === target.id && item.artifactVersion === target.version && item.approvalStage === stage);
}

const DOCUMENTS = {
  specification: { type: "SPEC", name: "specification", skill: "specification" },
  implementation_plan: { type: "PLAN", name: "implementation plan", skill: "implementation-planning" },
  test_plan: { type: "TEST-PLAN", name: "test plan", skill: "test-planning" }
} as const;

function describeCommand(text: string, hasSkill: boolean): Required<Pick<NextStep, "commandLabel" | "commandNote">> {
  const run = "Run it in a terminal, in the project folder.";
  if (text.startsWith("codesdlc record-approval ")) {
    return {
      commandLabel: hasSkill ? "Then record your decision" : "Record your decision",
      commandNote: "Only a person can decide, in a terminal. Use rejected or changes_requested in place of approved if needed."
    };
  }
  const commandLabel = "Do it yourself";
  if (text.startsWith("codesdlc create-artifact ")) return { commandLabel, commandNote: `Creates an empty draft for you to fill in. ${run}` };
  if (/^codesdlc set-status \S+ (?:in_review|completed|final)$/.test(text)) {
    return { commandLabel, commandNote: "Once the work is done, run it in a terminal, in the project folder." };
  }
  return { commandLabel, commandNote: run };
}

type StageName = ChangeStage["stage"];

/**
 * Every approval a person can record now: documents in review, and approvals
 * already requested. Work can continue beside some of them, so the next step
 * alone does not always show them.
 */
export function listRequiredApprovals(changeRequest: ArtifactCatalogItem, change: Progress): RequiredApproval[] {
  if (!change.applies || changeRequest.status === "closed") return [];
  const required: RequiredApproval[] = [];
  const add = (target: ArtifactCatalogItem, stage: StageName | undefined, text: string | undefined) => {
    if (text) required.push({ target, ...(stage && { stage }), command: text });
  };
  const pending = (target: ArtifactCatalogItem, stage: string) => approvalsOf(change, target, stage).filter((item) => item.status === "pending").at(-1);

  const profile = pending(changeRequest, "workflow_profile");
  if (profile) add(changeRequest, undefined, approveCommand(profile.id));
  for (const { stage, missing, issues, artifacts } of change.stages) {
    if (missing.length === 0 && issues.length === 0) continue;
    if (stage === "human_validation") {
      const request = pending(changeRequest, stage);
      if (request) add(changeRequest, stage, approveCommand(request.id));
    } else if (stage in DOCUMENTS) {
      for (const target of artifacts) {
        const unproven = target.status === "approved" && issues.some(({ file }) => file === target.path);
        if (target.status !== "in_review" && !unproven) continue;
        const request = pending(target, stage);
        // A version that was turned down needs changes first, not another decision.
        if (request) add(target, stage, approveCommand(request.id));
        else if (approvalsOf(change, target, stage).length === 0) add(target, stage, approveCommand(target.id));
      }
    }
  }
  return required;
}

/** The most useful thing to do next to complete a change, or undefined when nothing is left or nothing is known. */
export function suggestNextStep(changeRequest: ArtifactCatalogItem, change: Progress): NextStep | undefined {
  const suggestion = suggest(changeRequest, change);
  if (!suggestion) return undefined;
  const { skill: [name, id] = [], command: commandText, ...step } = suggestion;
  // Prompts are pasted into an agent, so like commands they hold only fixed text and well-formed IDs.
  const skill = name && id && ID.test(id) ? { name, id, prompt: `Use the ${name} skill for ${id}` } : undefined;
  return { ...step, ...(skill && { skill }), ...(commandText && { command: commandText, ...describeCommand(commandText, skill !== undefined) }) };
}

function suggest(changeRequest: ArtifactCatalogItem, change: Progress): Suggestion | undefined {
  if (!change.applies) return undefined;
  const cr = changeRequest.id;
  const stage = (name: StageName) => change.stages.find((item) => item.stage === name)!;
  const incomplete = (name: StageName) => stage(name).missing.length > 0 || stage(name).issues.length > 0;
  const last = (items: ArtifactCatalogItem[], ...statuses: string[]) =>
    items.filter((item) => statuses.length === 0 || statuses.includes(item.status)).at(-1);

  const create = (type: string, title: string, references: [string, string | undefined][], options = "") => references.every(([, id]) => id)
    ? command(references.map(([, id]) => id!), `create-artifact --type ${type} --title "${title}"${references.map(([field, id]) => ` --reference ${field}=${id}`).join("")}${options}`)
    : undefined;
  const setStatus = (id: string, status: string) => command([id], `set-status ${id} ${status}`);
  const decide = (approval: ArtifactCatalogItem, name?: StageName): Suggestion => ({
    stage: name,
    text: `${approval.id} is waiting for a person to decide.`,
    command: approveCommand(approval.id)
  });

  if (change.issues.length > 0) {
    const approvals = approvalsOf(change, changeRequest, "workflow_profile");
    const pending = last(approvals, "pending");
    if (pending) return decide(pending);
    if (isWorkflowProfileName(changeRequest.workflowProfile) && approvals.length === 0) {
      return {
        text: `A person decides whether ${cr} may use the lighter ${changeRequest.workflowProfile} workflow. Otherwise, remove workflow_profile from it.`,
        command: approveCommand(cr, "workflow_profile")
      };
    }
    return { text: `Correct workflow_profile in ${cr}. ${change.issues[0].message}` };
  }

  const usable = (name: StageName) => last(stage(name).artifacts, "approved") ??
    stage(name).artifacts.filter((item) => !["superseded", "rejected"].includes(item.status)).at(-1);
  const specification = usable("specification")?.id;
  const plan = usable("implementation_plan")?.id;

  const documentStep = (name: keyof typeof DOCUMENTS): Suggestion => {
    const { type, name: label, skill } = DOCUMENTS[name];
    const current = stage(name);
    const target = current.artifacts.find((item) => current.issues.some(({ file }) => file === item.path)) ?? usable(name);
    if (!target) {
      return {
        stage: name,
        text: `Create the ${label} for ${cr}, then write it.`,
        skill: [skill, cr],
        command: create(type, `${label[0].toUpperCase()}${label.slice(1)} for ${cr}`, [
          ["change_request", cr],
          ...(name === "specification" ? [] : [["specification", specification]] as [string, string | undefined][])
        ])
      };
    }
    if (target.status === "draft") {
      return { stage: name, text: `Finish writing ${target.id}, then move it to review.`, skill: [skill, target.id], command: setStatus(target.id, "in_review") };
    }
    const approvals = approvalsOf(change, target, name);
    const pending = last(approvals, "pending");
    if (pending && target.status !== "changes_requested") return decide(pending, name);
    if (target.status === "changes_requested" || last(approvals, "changes_requested", "rejected")) {
      return {
        stage: name,
        text: `Version ${target.version} of ${target.id} was not approved. Start a new version and address the comments.`,
        skill: pending ? undefined : [skill, target.id],
        command: pending ? undefined : command([target.id], `bump-version ${target.id} --reason "Address review comments"`)
      };
    }
    return {
      stage: name,
      text: `Review ${target.id} version ${target.version}, then record your decision.`,
      skill: name === "specification" ? ["spec-review", target.id] : undefined,
      command: approveCommand(target.id)
    };
  };

  const tasks = stage("task_generation");
  if (incomplete("specification")) return documentStep("specification");
  if (incomplete("implementation_plan")) return documentStep("implementation_plan");
  if (incomplete("task_generation") && tasks.artifacts.every((item) => item.status === "cancelled")) {
    return {
      stage: "task_generation",
      text: `Break the work for ${cr} into tasks, starting with the first one.`,
      skill: ["ticket-generation", cr],
      command: create("TASK", `First task for ${cr}`, [["change_request", cr], ["specification", specification], ["plan", plan]])
    };
  }
  // The test plan comes before finishing tasks: tasks may not start without it.
  if (incomplete("test_plan")) return documentStep("test_plan");
  if (incomplete("task_generation")) {
    if (tasks.issues.length > 0) return { stage: "task_generation", text: tasks.issues[0].message };
    const task = last(tasks.artifacts, "in_progress", "in_review") ?? tasks.artifacts.find((item) => item.status === "todo");
    if (!task) {
      const blocked = last(tasks.artifacts, "blocked");
      return { stage: "task_generation", text: blocked ? `Unblock ${blocked.id}, then continue it.` : "Finish the remaining tasks.", skill: ["implementation", blocked?.id ?? cr] };
    }
    return task.status === "todo"
      ? { stage: "task_generation", text: `Start ${task.id}.`, skill: ["implementation", task.id], command: setStatus(task.id, "in_progress") }
      : { stage: "task_generation", text: `Finish ${task.id}, then mark it completed.`, skill: ["implementation", task.id], command: setStatus(task.id, "completed") };
  }

  if (incomplete("code_review")) {
    const review = last(stage("code_review").artifacts, "in_progress");
    return review
      ? { stage: "code_review", text: `Finish the review in ${review.id} and resolve its findings, then mark it completed.`, skill: ["code-review", cr], command: setStatus(review.id, "completed") }
      : { stage: "code_review", text: `Review the implementation of ${cr}.`, skill: ["code-review", cr], command: create("REVIEW", `Code review of ${cr}`, [["change_request", cr], ["specification", specification]], " --review-type code") };
  }

  if (incomplete("human_validation")) {
    const pending = last(approvalsOf(change, changeRequest, "human_validation"), "pending");
    if (pending) return decide(pending, "human_validation");
    const refused = approvalsOf(change, changeRequest, "human_validation").length > 0;
    return {
      stage: "human_validation",
      text: refused
        ? `The last validation of ${cr} was not approved. Address the comments, then ask a person to validate it again.`
        : `A person checks that ${cr} does what was requested.`,
      // Comments are addressed in the code; otherwise the agent prepares what the person checks.
      skill: [refused ? "implementation" : "human-validation-preparation", cr],
      command: approveCommand(cr, "human_validation")
    };
  }

  if (incomplete("implementation_report")) {
    const report = last(stage("implementation_report").artifacts, "draft");
    return report
      ? { stage: "implementation_report", text: `Finish ${report.id}, then mark it final.`, skill: ["implementation-report", cr], command: setStatus(report.id, "final") }
      : { stage: "implementation_report", text: `Write the implementation report for ${cr}.`, skill: ["implementation-report", cr], command: create("REPORT", `Implementation report for ${cr}`, [["related_artifacts", cr]]) };
  }

  if (changeRequest.status === "closed") return undefined;
  return {
    text: change.profile === "high_impact"
      ? `Confirm the impact analysis, security review, rollback plan, and release authorization, which codesdlc does not check. Then close ${cr}.`
      : `Every workflow check is met. Close ${cr}.`,
    command: command([cr], `set-status ${cr} closed --resolution completed`)
  };
}
