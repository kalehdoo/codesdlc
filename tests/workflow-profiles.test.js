import assert from "node:assert/strict";
import test from "node:test";
import { evaluateChangeCompletion, validateWorkflowGates } from "../dist/core/workflow-gates.js";
import { effectiveWorkflowStages, loadWorkflowProfiles } from "../dist/core/workflow-profiles.js";

function artifact(id, status, references = {}, extra = {}) {
  const prefix = id.replace(/-\d+$/, "");
  return {
    id,
    prefix,
    status,
    version: 1,
    file: `${id}.md`,
    references: Object.entries(references).flatMap(([field, ids]) =>
      [ids].flat().map((value) => ({ id: value, field }))
    ),
    ...extra
  };
}

function approval(id, targetId, stage, extra = {}) {
  return artifact(id, "approved", {}, {
    artifactId: targetId,
    artifactVersion: 1,
    approvalStage: stage,
    ...extra
  });
}

const config = (profile, stages = {}) => ({ workflow: { profile, ...stages } });
const messages = (issues) => issues.map((issue) => issue.message).join("\n");

/** An approved specification under CR-0001, without approval evidence. */
function approvedSpecChange(changeRequestExtra = {}) {
  return [
    artifact("CR-0001", "in_progress", {}, changeRequestExtra),
    artifact("SPEC-0001", "approved", { change_request: "CR-0001" })
  ];
}

test("loads all three profiles from the packaged policy", () => {
  const profiles = loadWorkflowProfiles();
  assert.deepEqual(Object.keys(profiles), ["trivial", "standard", "high_impact"]);
  assert.equal(profiles.trivial.specification.require_human_approval, false);
  assert.equal(profiles.standard.specification.require_human_approval, true);
});

test("project stage settings can make a profile stricter but never weaker", () => {
  const stricter = effectiveWorkflowStages("trivial", { specification: { require_human_approval: true } });
  assert.equal(stricter.specification.require_human_approval, true);

  const weaker = effectiveWorkflowStages("standard", { specification: { require_human_approval: false } });
  assert.equal(weaker.specification.require_human_approval, true);
});

test("the project profile decides approval gates for each change", () => {
  assert.match(
    messages(validateWorkflowGates(approvedSpecChange(), config("standard"))),
    /requires an approved specification approval for SPEC-0001/
  );
  assert.deepEqual(validateWorkflowGates(approvedSpecChange(), config("trivial")), []);
  assert.match(
    messages(validateWorkflowGates(approvedSpecChange(), config("trivial", { specification: { require_human_approval: true } }))),
    /requires an approved specification approval for SPEC-0001/
  );
});

test("a weaker per-change profile needs a human approval of the exact CR version", () => {
  const unapproved = validateWorkflowGates(approvedSpecChange({ workflowProfile: "trivial" }), config("standard"));
  assert.match(messages(unapproved), /CR-0001 requests the weaker trivial profile/);
  assert.match(messages(unapproved), /requires an approved specification approval for SPEC-0001/);

  const approved = [
    ...approvedSpecChange({ workflowProfile: "trivial" }),
    approval("APPROVAL-0001", "CR-0001", "workflow_profile")
  ];
  assert.deepEqual(validateWorkflowGates(approved, config("standard")), []);

  const staleApproval = [
    ...approvedSpecChange({ workflowProfile: "trivial" }),
    approval("APPROVAL-0001", "CR-0001", "workflow_profile", { artifactVersion: 2 })
  ];
  assert.match(messages(validateWorkflowGates(staleApproval, config("standard"))), /requests the weaker trivial profile/);
});

test("a stricter per-change profile applies without approval", () => {
  const issues = validateWorkflowGates(approvedSpecChange({ workflowProfile: "high_impact" }), config("trivial"));
  assert.doesNotMatch(messages(issues), /requests the weaker/);
  assert.match(messages(issues), /requires an approved specification approval for SPEC-0001/);
});

test("an unknown per-change profile is reported and the project default applies", () => {
  const issues = validateWorkflowGates(approvedSpecChange({ workflowProfile: "relaxed" }), config("standard"));
  assert.match(messages(issues), /unknown workflow_profile "relaxed"/);
  assert.match(messages(issues), /requires an approved specification approval for SPEC-0001/);
});

test("readiness needs an approved test plan for the task's own specification", () => {
  const artifacts = [
    artifact("CR-0001", "in_progress"),
    artifact("SPEC-0001", "approved", { change_request: "CR-0001" }),
    artifact("SPEC-0002", "approved", { change_request: "CR-0001" }),
    artifact("PLAN-0001", "approved", { change_request: "CR-0001", specification: "SPEC-0001" }),
    artifact("TEST-PLAN-0002", "approved", { specification: "SPEC-0002" }),
    artifact("TASK-0001", "in_progress", { specification: "SPEC-0001", plan: "PLAN-0001" }),
    approval("APPROVAL-0001", "SPEC-0001", "specification"),
    approval("APPROVAL-0002", "SPEC-0002", "specification"),
    approval("APPROVAL-0003", "PLAN-0001", "implementation_plan"),
    approval("APPROVAL-0004", "TEST-PLAN-0002", "test_plan")
  ];
  assert.match(
    messages(validateWorkflowGates(artifacts, config("standard"))),
    /requires an approved test plan for SPEC-0001 before TASK TASK-0001 starts/
  );
  assert.deepEqual(validateWorkflowGates(artifacts, config("trivial")), []);
});

test("a closed change must have everything its profile requires", () => {
  const issues = validateWorkflowGates([
    artifact("CR-0001", "closed"),
    artifact("TASK-0001", "in_progress", { change_request: "CR-0001" })
  ], config("standard"));
  const text = messages(issues);
  for (const requirement of [
    "an approved specification",
    "an approved implementation plan",
    "every task to be completed or cancelled \\(TASK-0001 is in_progress\\)",
    "an approved test plan",
    "a completed code review",
    "an approved human_validation approval for CR-0001 version 1",
    "a final implementation report"
  ]) {
    assert.match(text, new RegExp(`CR-0001 is closed, but its standard profile requires ${requirement}`));
  }
});

test("a closed trivial change needs only its final report", () => {
  const changeRequest = artifact("CR-0001", "closed", {}, { workflowProfile: "trivial" });
  const profileApproval = approval("APPROVAL-0001", "CR-0001", "workflow_profile");
  assert.match(
    messages(validateWorkflowGates([changeRequest, profileApproval], config("standard"))),
    /trivial profile requires a final implementation report/
  );
  assert.deepEqual(validateWorkflowGates([
    changeRequest,
    profileApproval,
    artifact("REPORT-0001", "final", { related_artifacts: "CR-0001" })
  ], config("standard")), []);
});

test("a change closed without delivery skips completion checks", () => {
  for (const resolution of ["rejected", "deferred", "cancelled"]) {
    assert.deepEqual(validateWorkflowGates([artifact("CR-0001", "closed", {}, { resolution })], config("standard")), []);
  }
  assert.match(
    messages(validateWorkflowGates([artifact("CR-0001", "closed", {}, { resolution: "abandoned" })], config("standard"))),
    /unknown resolution "abandoned"/
  );
});

test("an open change lists what validation would require once it is closed", () => {
  const change = (status, extra) => [
    artifact("CR-0001", status, {}, extra),
    artifact("SPEC-0001", "approved", { change_request: "CR-0001" }),
    artifact("TASK-0001", "in_progress", { change_request: "CR-0001", specification: "SPEC-0001" }),
    approval("APPROVAL-0001", "SPEC-0001", "specification"),
    artifact("SPEC-0002", "draft", { change_request: "CR-0002" }),
    artifact("CR-0002", "open")
  ];
  for (const profile of ["trivial", "standard", "high_impact"]) {
    const open = change("in_progress");
    const completion = evaluateChangeCompletion(open[0], open, config(profile));
    const missing = completion.stages.flatMap((stage) => stage.missing);
    const closedIssues = validateWorkflowGates(change("closed"), config(profile)).filter(({ message }) => message.includes("is closed, but"));
    assert.deepEqual(
      // The change's page lists the tasks; validation names them in the message.
      missing.map((requirement) => `CR-0001 is closed, but its ${profile} profile requires ${requirement}.`.replace("(1 of 1 left)", "(TASK-0001 is in_progress)")),
      closedIssues.map(({ message }) => message)
    );
    assert.ok(missing.length > 0);
    assert.deepEqual(completion.members.map(({ id }) => id), ["SPEC-0001", "TASK-0001", "APPROVAL-0001"]);
    assert.ok(completion.issues.every(({ message }) => !message.includes("is closed, but")));

    const closed = change("closed");
    assert.deepEqual(evaluateChangeCompletion(closed[0], closed, config(profile)), {
      ...completion
    }, "closing does not change what is missing");
  }

  const rejected = change("closed", { resolution: "rejected" });
  const undelivered = evaluateChangeCompletion(rejected[0], rejected, config("standard"));
  assert.equal(undelivered.applies, false);
  assert.ok(undelivered.stages.every((stage) => !stage.required && stage.missing.length === 0));
  assert.equal(evaluateChangeCompletion(rejected[0], rejected, undefined).profile, undefined);
});
