import type { ArtifactCatalogItem } from "./catalog.js";
import type { ChangeOverview, ChangeStage } from "./queries.js";
import { isWorkflowProfileName } from "./workflow-profiles.js";

export interface NextStep {
  /** The stage being worked on; absent when the step concerns the change request itself. */
  stage?: ChangeStage["stage"];
  text: string;
  /** A codesdlc command that does the step, or records it once the work is done. Absent when no command applies. */
  command?: string;
}

const ID = /^[A-Z]+(?:-[A-Z]+)*-\d{4,}$/;

/**
 * Commands are meant to be copied into a shell, so they are built only from
 * fixed text and well-formed IDs, never from titles or other project text.
 */
function command(ids: string[], text: string): string | undefined {
  return ids.every((id) => ID.test(id)) ? `codesdlc ${text}` : undefined;
}

const DOCUMENTS = {
  specification: { type: "SPEC", name: "specification" },
  implementation_plan: { type: "PLAN", name: "implementation plan" },
  test_plan: { type: "TEST-PLAN", name: "test plan" }
} as const;

type StageName = ChangeStage["stage"];

/** The most useful thing to do next to complete a change, or undefined when nothing is left or nothing is known. */
export function suggestNextStep(changeRequest: ArtifactCatalogItem, change: Omit<ChangeOverview, "nextStep">): NextStep | undefined {
  if (!change.applies) return undefined;
  const cr = changeRequest.id;
  const stage = (name: StageName) => change.stages.find((item) => item.stage === name)!;
  const incomplete = (name: StageName) => stage(name).missing.length > 0 || stage(name).issues.length > 0;
  const last = (items: ArtifactCatalogItem[], ...statuses: string[]) =>
    items.filter((item) => statuses.length === 0 || statuses.includes(item.status)).at(-1);

  const create = (type: string, title: string, references: [string, string | undefined][]) => references.every(([, id]) => id)
    ? command(references.map(([, id]) => id!), `create-artifact --type ${type} --title "${title}"${references.map(([field, id]) => ` --reference ${field}=${id}`).join("")}`)
    : undefined;
  const setStatus = (id: string, status: string) => command([id], `set-status ${id} ${status}`);
  const approve = (id: string, stageName?: string) => command([id], `record-approval ${id}${stageName ? ` --stage ${stageName}` : ""} --decision approved`);
  const decide = (approval: ArtifactCatalogItem, name?: StageName): NextStep => ({
    stage: name,
    text: `${approval.id} is waiting for a person to decide. The approver runs this in a terminal, with rejected or changes_requested in place of approved if needed.`,
    command: approve(approval.id)
  });
  const approvalsOf = (target: ArtifactCatalogItem, name: string) => [...stage("human_validation").artifacts, ...change.approvals, ...change.other]
    .filter((item) => item.prefix === "APPROVAL" && item.artifactId === target.id && item.artifactVersion === target.version && item.approvalStage === name);

  if (change.issues.length > 0) {
    const approvals = approvalsOf(changeRequest, "workflow_profile");
    const pending = last(approvals, "pending");
    if (pending) return decide(pending);
    if (isWorkflowProfileName(changeRequest.workflowProfile) && approvals.length === 0) {
      return {
        text: `A person decides whether ${cr} may use the lighter ${changeRequest.workflowProfile} workflow. The approver runs this in a terminal. Otherwise, remove workflow_profile from it.`,
        command: approve(cr, "workflow_profile")
      };
    }
    return { text: `Correct workflow_profile in ${cr}. ${change.issues[0].message}` };
  }

  const usable = (name: StageName) => last(stage(name).artifacts, "approved") ??
    stage(name).artifacts.filter((item) => !["superseded", "rejected"].includes(item.status)).at(-1);
  const specification = usable("specification")?.id;
  const plan = usable("implementation_plan")?.id;

  const documentStep = (name: keyof typeof DOCUMENTS): NextStep => {
    const { type, name: label } = DOCUMENTS[name];
    const current = stage(name);
    const target = current.artifacts.find((item) => current.issues.some(({ file }) => file === item.path)) ?? usable(name);
    if (!target) {
      return {
        stage: name,
        text: `Create the ${label} for ${cr}, then write it.`,
        command: create(type, `${label[0].toUpperCase()}${label.slice(1)} for ${cr}`, [
          ["change_request", cr],
          ...(name === "specification" ? [] : [["specification", specification]] as [string, string | undefined][])
        ])
      };
    }
    if (target.status === "draft") {
      return { stage: name, text: `Finish writing ${target.id}, then move it to review.`, command: setStatus(target.id, "in_review") };
    }
    const approvals = approvalsOf(target, name);
    const pending = last(approvals, "pending");
    if (pending && target.status !== "changes_requested") return decide(pending, name);
    if (target.status === "changes_requested" || last(approvals, "changes_requested", "rejected")) {
      return {
        stage: name,
        text: `Version ${target.version} of ${target.id} was not approved. Start a new version and address the comments.`,
        command: pending ? undefined : command([target.id], `bump-version ${target.id} --reason "Address review comments"`)
      };
    }
    return {
      stage: name,
      text: `Review ${target.id} version ${target.version}. The approver then runs this in a terminal, with rejected or changes_requested in place of approved if needed.`,
      command: approve(target.id)
    };
  };

  const tasks = stage("task_generation");
  if (incomplete("specification")) return documentStep("specification");
  if (incomplete("implementation_plan")) return documentStep("implementation_plan");
  if (incomplete("task_generation") && tasks.artifacts.every((item) => item.status === "cancelled")) {
    return {
      stage: "task_generation",
      text: `Break the work for ${cr} into tasks, starting with the first one.`,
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
      return { stage: "task_generation", text: blocked ? `Unblock ${blocked.id}, then continue it.` : "Finish the remaining tasks." };
    }
    return task.status === "todo"
      ? { stage: "task_generation", text: `Start ${task.id}.`, command: setStatus(task.id, "in_progress") }
      : { stage: "task_generation", text: `Finish ${task.id}, then mark it completed.`, command: setStatus(task.id, "completed") };
  }

  if (incomplete("code_review")) {
    const review = last(stage("code_review").artifacts, "in_progress");
    return review
      ? { stage: "code_review", text: `Finish the review in ${review.id} and resolve its findings, then mark it completed.`, command: setStatus(review.id, "completed") }
      : { stage: "code_review", text: `Review the implementation of ${cr}.`, command: create("REVIEW", `Review of ${cr}`, [["change_request", cr], ["specification", specification]]) };
  }

  if (incomplete("human_validation")) {
    const pending = last(approvalsOf(changeRequest, "human_validation"), "pending");
    if (pending) return decide(pending, "human_validation");
    const refused = approvalsOf(changeRequest, "human_validation").length > 0;
    return {
      stage: "human_validation",
      text: refused
        ? `The last validation of ${cr} was not approved. Address the comments, then ask a person to validate it again.`
        : `A person checks that ${cr} does what was requested, then runs this in a terminal.`,
      command: approve(cr, "human_validation")
    };
  }

  if (incomplete("implementation_report")) {
    const report = last(stage("implementation_report").artifacts, "draft");
    return report
      ? { stage: "implementation_report", text: `Finish ${report.id}, then mark it final.`, command: setStatus(report.id, "final") }
      : { stage: "implementation_report", text: `Write the implementation report for ${cr}.`, command: create("REPORT", `Implementation report for ${cr}`, [["related_artifacts", cr]]) };
  }

  if (changeRequest.status === "closed") return undefined;
  return {
    text: change.profile === "high_impact"
      ? `Confirm the impact analysis, security review, rollback plan, and release authorization, which codesdlc does not check. Then close ${cr}.`
      : `Every workflow check is met. Close ${cr}.`,
    command: command([cr], `set-status ${cr} closed --resolution completed`)
  };
}
