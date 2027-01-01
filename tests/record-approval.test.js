import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { parse } from "yaml";
import { ensureApprovalRecord, findApprovalRequest, recordApprovalDecision } from "../dist/core/approvals/record.js";
import { createArtifact } from "../dist/core/artifacts/create.js";
import { createChangeRequest } from "../dist/core/change-requests/create.js";
import { buildArtifactCatalog } from "../dist/core/catalog.js";
import { readProjectConfig } from "../dist/core/config.js";
import { validateArtifacts } from "../dist/core/validation/artifacts.js";

const repositoryRoot = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const cliPath = join(repositoryRoot, "dist/cli.js");
/** Artifacts must not be created after the fixed decision time, whatever day the tests run. */
const createdOn = new Date("2026-12-29T12:00:00Z");
const decisionTime = { now: new Date("2026-12-30T15:04:05Z"), timeZone: "America/New_York" };

function withSampleCopy(run) {
  const projectRoot = mkdtempSync(join(tmpdir(), "codesdlc-approval-"));
  try {
    cpSync(join(repositoryRoot, "examples/sample-project"), projectRoot, { recursive: true });
    run(projectRoot);
  } finally {
    rmSync(projectRoot, { recursive: true, force: true });
  }
}

function frontmatter(projectRoot, path) {
  return parse(readFileSync(join(projectRoot, path), "utf8").split(/^---$/m)[1]);
}

function validate(projectRoot) {
  return validateArtifacts(projectRoot, readProjectConfig(join(projectRoot, "sdlc/config/codesdlc.yml")));
}

/** A draft specification under CR-0001 with a pending approval request for it. */
function draftSpecWithApproval(projectRoot) {
  const spec = createArtifact(projectRoot, { type: "SPEC", title: "JSON export", references: ["change_request=CR-0001"] }, createdOn);
  const approval = createArtifact(projectRoot, { type: "APPROVAL", title: "Approve JSON export", references: [`artifact_id=${spec.id}`] }, createdOn);
  return { spec, approval };
}

test("create-artifact writes the new ID and drops the template's example links", () => {
  withSampleCopy((projectRoot) => {
    const spec = createArtifact(projectRoot, { type: "SPEC", title: "JSON export", references: ["change_request=CR-0001"] });
    const metadata = frontmatter(projectRoot, spec.filePath);
    const titled = createArtifact(projectRoot, { type: "SPEC", title: "Follow-up to SPEC-0001", references: ["change_request=CR-0001"] });
    assert.equal(frontmatter(projectRoot, titled.filePath).title, "Follow-up to SPEC-0001", "a title may mention an artifact");
    assert.equal(metadata.id, "SPEC-0002");
    assert.equal(metadata.change_request, "CR-0001");
    assert.equal(metadata.related_artifacts, undefined);

    const config = readProjectConfig(join(projectRoot, "sdlc/config/codesdlc.yml"));
    assert.ok(buildArtifactCatalog(projectRoot, config).some((item) => item.id === "SPEC-0002"));
  });
});

test("create-artifact does not use up an ID when the request is rejected", () => {
  withSampleCopy((projectRoot) => {
    assert.throws(() => createArtifact(projectRoot, { type: "SPEC", title: "Bad", references: ["change_request=CR-9999"] }), /not found/);
    const spec = createArtifact(projectRoot, { type: "SPEC", title: "Good", references: ["change_request=CR-0001"] });
    assert.equal(spec.id, "SPEC-0002");
  });
});

test("approving a specification completes the record and approves the exact version", () => {
  withSampleCopy((projectRoot) => {
    const { spec, approval } = draftSpecWithApproval(projectRoot);
    const recorded = recordApprovalDecision(projectRoot, {
      approvalId: approval.id,
      decision: "approved",
      approver: "Alex Rivera",
      comments: "Scope approved.",
      ...decisionTime
    });

    assert.equal(recorded.recordedAt, "2026-12-30T10:04:05-05:00");
    assert.deepEqual(recorded.targetStatusUpdated, { id: spec.id, path: spec.filePath, from: "draft", to: "approved" });

    const content = readFileSync(join(projectRoot, approval.filePath), "utf8");
    const metadata = frontmatter(projectRoot, approval.filePath);
    assert.equal(metadata.status, "approved");
    assert.equal(metadata.approver, "Alex Rivera");
    assert.match(content, /^approver: Alex Rivera$/m);
    assert.match(content, /^\*\*Decision:\*\* Approved$/m);
    assert.match(content, /- \*\*Date and time:\*\* 2026-12-30T10:04:05-05:00/);
    assert.match(content, /- \*\*Timezone:\*\* America\/New_York \(UTC-05:00\)/);
    assert.match(content, /- \*\*Comments:\*\* Scope approved\./);
    assert.match(content, /\| 2026-12-30 \| Alex Rivera \| Approved \| Decision recorded with codesdlc record-approval \|\n$/);

    assert.equal(frontmatter(projectRoot, spec.filePath).status, "approved");
    const result = validate(projectRoot);
    assert.equal(result.valid, true, JSON.stringify(result.issues));
  });
});

test("a rejection is recorded without changing the target", () => {
  withSampleCopy((projectRoot) => {
    const { spec, approval } = draftSpecWithApproval(projectRoot);
    const recorded = recordApprovalDecision(projectRoot, {
      approvalId: approval.id,
      decision: "rejected",
      approver: "Alex Rivera",
      ...decisionTime
    });
    assert.equal(recorded.targetStatusUpdated, undefined);
    assert.equal(frontmatter(projectRoot, approval.filePath).status, "rejected");
    assert.match(readFileSync(join(projectRoot, approval.filePath), "utf8"), /- \*\*Decision:\*\* Rejected/);
    assert.equal(frontmatter(projectRoot, spec.filePath).status, "draft");
  });
});

test("a human validation of a change request leaves the request unchanged", () => {
  withSampleCopy((projectRoot) => {
    const changeRequest = createChangeRequest(projectRoot, {
      title: "JSON export",
      createdBy: "Product owner",
      type: "feature",
      requestText: "Offer a JSON export."
    });
    const before = readFileSync(changeRequest.filePath, "utf8");
    const approval = createArtifact(projectRoot, {
      type: "APPROVAL",
      title: "Validate JSON export",
      references: [`artifact_id=${changeRequest.id}`],
      stage: "human_validation"
    });
    const recorded = recordApprovalDecision(projectRoot, {
      approvalId: approval.id,
      decision: "approved",
      approver: "Product owner",
      ...decisionTime
    });
    assert.equal(recorded.targetStatusUpdated, undefined);
    assert.equal(frontmatter(projectRoot, approval.filePath).approval_stage, "human_validation");
    assert.equal(readFileSync(changeRequest.filePath, "utf8"), before);
  });
});

test("a decision on a changed artifact version is refused without writing", () => {
  withSampleCopy((projectRoot) => {
    const { spec, approval } = draftSpecWithApproval(projectRoot);
    const specPath = join(projectRoot, spec.filePath);
    writeFileSync(specPath, readFileSync(specPath, "utf8").replace(/^version: 1$/m, "version: 2"));
    const approvalBefore = readFileSync(join(projectRoot, approval.filePath), "utf8");

    assert.throws(
      () => recordApprovalDecision(projectRoot, { approvalId: approval.id, decision: "approved", approver: "Alex Rivera" }),
      /asks for a decision on SPEC-0002 version 1, but SPEC-0002 is now version 2/
    );
    assert.equal(readFileSync(join(projectRoot, approval.filePath), "utf8"), approvalBefore);
    assert.equal(frontmatter(projectRoot, spec.filePath).status, "draft");
  });
});

test("recorded decisions are never changed", () => {
  withSampleCopy((projectRoot) => {
    assert.throws(
      () => recordApprovalDecision(projectRoot, { approvalId: "APPROVAL-0001", decision: "rejected", approver: "Someone" }),
      /APPROVAL-0001 is already approved/
    );
    assert.throws(
      () => recordApprovalDecision(projectRoot, { approvalId: "SPEC-0001", decision: "approved", approver: "Someone" }),
      /not an approval record/
    );
  });
});

test("the CLI refuses to record a decision outside an interactive terminal", () => {
  withSampleCopy((projectRoot) => {
    const { approval } = draftSpecWithApproval(projectRoot);
    const before = readFileSync(join(projectRoot, approval.filePath), "utf8");
    const result = spawnSync(process.execPath, [cliPath, "record-approval", approval.id, "--decision", "approved", "--directory", projectRoot], {
      encoding: "utf8",
      input: "Alex Rivera\nyes\n"
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /only runs in an interactive terminal/);
    assert.equal(readFileSync(join(projectRoot, approval.filePath), "utf8"), before);
  });
});

test("a decision on an earlier version is history, but a pending request for it is stale", () => {
  withSampleCopy((projectRoot) => {
    const { spec, approval } = draftSpecWithApproval(projectRoot);
    const specPath = join(projectRoot, spec.filePath);
    recordApprovalDecision(projectRoot, { approvalId: approval.id, decision: "changes_requested", approver: "Alex Rivera", ...decisionTime });
    writeFileSync(specPath, readFileSync(specPath, "utf8").replace(/^version: 1$/m, "version: 2"));
    assert.equal(validate(projectRoot).valid, true, JSON.stringify(validate(projectRoot).issues));

    const stale = createArtifact(projectRoot, { type: "APPROVAL", title: "Approve v2", references: [`artifact_id=${spec.id}`] });
    writeFileSync(specPath, readFileSync(specPath, "utf8").replace(/^version: 2$/m, "version: 3"));
    const messages = validate(projectRoot).issues.map((issue) => issue.message).join("\n");
    assert.match(messages, new RegExp(`Pending approval request for version 2 of ${spec.id} is stale`));
    assert.doesNotMatch(messages, new RegExp(`${approval.id}`));
    assert.ok(stale.id);
  });
});

test("an artifact ID finds its pending approval, or creates one for the version shown", () => {
  withSampleCopy((projectRoot) => {
    const { spec, approval } = draftSpecWithApproval(projectRoot);
    assert.equal(findApprovalRequest(projectRoot, spec.id).approval.id, approval.id);
    assert.equal(findApprovalRequest(projectRoot, approval.id).target.id, spec.id);

    const other = createArtifact(projectRoot, { type: "SPEC", title: "XML export", references: ["change_request=CR-0001"] }, createdOn);
    const request = findApprovalRequest(projectRoot, other.id);
    assert.equal(request.approval, undefined);
    assert.ok(!validate(projectRoot).issues.length, "looking writes nothing");

    const otherPath = join(projectRoot, other.filePath);
    const original = readFileSync(otherPath, "utf8");
    writeFileSync(otherPath, original.replace(/^version: 1$/m, "version: 2"));
    assert.throws(() => ensureApprovalRecord(projectRoot, request), /changed from version 1 to 2/);
    writeFileSync(otherPath, original);

    const approvalId = ensureApprovalRecord(projectRoot, request, createdOn);
    assert.notEqual(approvalId, approval.id);
    recordApprovalDecision(projectRoot, { approvalId, decision: "approved", approver: "Alex Rivera", ...decisionTime });
    assert.equal(frontmatter(projectRoot, other.filePath).status, "approved");
    assert.equal(validate(projectRoot).valid, true, JSON.stringify(validate(projectRoot).issues));
    assert.throws(() => findApprovalRequest(projectRoot, other.id), /already approved for specification by/);

    createArtifact(projectRoot, { type: "APPROVAL", title: "Again", references: [`artifact_id=${spec.id}`] }, createdOn);
    assert.throws(() => findApprovalRequest(projectRoot, spec.id), /more than one pending approval/);
  });
});

test("deciding on a change request needs a stage, and some artifacts cannot be approved", () => {
  withSampleCopy((projectRoot) => {
    const { id } = createChangeRequest(projectRoot, { title: "JSON export", createdBy: "Sam", type: "feature", requestText: "Offer a JSON export." });
    assert.throws(() => findApprovalRequest(projectRoot, id), /Add --stage.*workflow_profile or human_validation/);
    assert.equal(findApprovalRequest(projectRoot, id, "human_validation").stage, "human_validation");
    assert.throws(() => findApprovalRequest(projectRoot, id, "specification"), /cannot approve/);
    assert.throws(() => findApprovalRequest(projectRoot, "TASK-0001"), /no approval stage/);
  });
});

test("status reports on one change request", () => {
  withSampleCopy((projectRoot) => {
    const status = (...args) => spawnSync(process.execPath, [cliPath, "status", ...args, "--directory", projectRoot], { encoding: "utf8" });
    const closed = status("CR-0001");
    assert.equal(closed.status, 0, closed.stderr);
    assert.match(closed.stdout, /Specification +done +SPEC-0001 \(approved\)/);
    assert.match(closed.stdout, /Complete\./);

    const { id } = createChangeRequest(projectRoot, { title: "JSON export", createdBy: "Sam", type: "feature", requestText: "Offer a JSON export." });
    const open = status(id);
    assert.equal(open.status, 0, "unfinished work is not a failure");
    assert.match(open.stdout, /Specification +not started\n  - Needs an approved specification\./);
    assert.match(open.stdout, /7 things left[\s\S]*Next step: Create the specification[\s\S]*codesdlc create-artifact --type SPEC/);

    for (const [args, message] of [[["SPEC-0001"], /status takes a change request/], [["CR-9999"], /was not found/], [["CR-0001", "--type", "TASK"], /--type applies to the project summary/]]) {
      const result = status(...args);
      assert.equal(result.status, 1);
      assert.match(result.stderr, message);
    }
  });
});
