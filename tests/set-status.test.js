import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { parse } from "yaml";
import { createArtifact } from "../dist/core/artifacts/create.js";
import { setArtifactStatus } from "../dist/core/artifacts/status.js";
import { createChangeRequest } from "../dist/core/change-requests/create.js";
import { readProjectConfig } from "../dist/core/config.js";
import { validateArtifacts } from "../dist/core/validation/artifacts.js";

const repositoryRoot = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

function withSampleCopy(run) {
  const projectRoot = mkdtempSync(join(tmpdir(), "codesdlc-status-"));
  try {
    cpSync(join(repositoryRoot, "examples/sample-project"), projectRoot, { recursive: true });
    run(projectRoot);
  } finally {
    rmSync(projectRoot, { recursive: true, force: true });
  }
}

const metadata = (path) => parse(readFileSync(path, "utf8").split(/^---$/m)[1]);
const validate = (projectRoot) => validateArtifacts(projectRoot, readProjectConfig(join(projectRoot, "sdlc/config/codesdlc.yml")));

function newChangeRequest(projectRoot) {
  return createChangeRequest(projectRoot, { title: "JSON export", createdBy: "Product owner", type: "feature", requestText: "Offer JSON." });
}

test("set-status changes a change request", () => {
  withSampleCopy((projectRoot) => {
    const changeRequest = newChangeRequest(projectRoot);
    const change = setArtifactStatus(projectRoot, { id: changeRequest.id, status: "in_progress" });
    assert.equal(change.from, "open");
    assert.equal(metadata(changeRequest.filePath).status, "in_progress");
    assert.equal(validate(projectRoot).valid, true);
  });
});

test("set-status records a resolution when closing and clears it when reopening", () => {
  withSampleCopy((projectRoot) => {
    const changeRequest = newChangeRequest(projectRoot);
    setArtifactStatus(projectRoot, { id: changeRequest.id, status: "closed", resolution: "rejected" });
    assert.equal(metadata(changeRequest.filePath).resolution, "rejected");
    assert.equal(validate(projectRoot).valid, true);

    setArtifactStatus(projectRoot, { id: changeRequest.id, status: "open" });
    assert.equal(metadata(changeRequest.filePath).resolution, undefined);

    assert.throws(() => setArtifactStatus(projectRoot, { id: changeRequest.id, status: "closed", resolution: "abandoned" }), /Unknown resolution abandoned/);
    assert.throws(() => setArtifactStatus(projectRoot, { id: "SPEC-4M8T2X", status: "draft", resolution: "completed" }), /applies only when closing a change request/);
  });
});

test("set-status refuses statuses that need a recorded human approval", () => {
  withSampleCopy((projectRoot) => {
    const spec = createArtifact(projectRoot, { type: "SPEC", title: "JSON export", references: ["change_request=CR-7K3F9Q"] });
    assert.throws(() => setArtifactStatus(projectRoot, { id: spec.id, status: "approved" }), /only through a recorded human approval/);
    assert.throws(() => setArtifactStatus(projectRoot, { id: "APPROVAL-2D8VKC", status: "rejected" }), /record-approval/);
    assert.throws(() => setArtifactStatus(projectRoot, { id: spec.id, status: "done" }), /not a specification status/);
    assert.equal(metadata(join(projectRoot, spec.filePath)).status, "draft");
  });
});
