import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { appendVersionHistoryRow, bumpArtifactVersion } from "../dist/core/artifacts/version.js";

const testDirectory = fileURLToPath(new URL(".", import.meta.url));
const sampleProject = resolve(testDirectory, "../examples/sample-project");
const cli = resolve(testDirectory, "../dist/cli.js");
const now = new Date(2026, 11, 30, 10, 0, 0);

function copySample() {
  const directory = join(mkdtempSync(join(tmpdir(), "codesdlc-bump-")), "project");
  cpSync(sampleProject, directory, { recursive: true });
  return directory;
}

function runCli(directory, args) {
  return spawnSync(process.execPath, [cli, ...args, "-d", directory], { encoding: "utf8" });
}

test("bump-version increments the version, resets status, and keeps earlier approvals as history", () => {
  const directory = copySample();
  const specPath = join(directory, "sdlc/specifications/SPEC-4M8T2X-customer-csv-export.md");

  const bump = bumpArtifactVersion(directory, { id: "SPEC-4M8T2X", reason: "Add a region column", author: "Dev Agent", now });

  assert.equal(bump.fromVersion, 1);
  assert.equal(bump.toVersion, 2);
  assert.equal(bump.fromStatus, "approved");
  assert.equal(bump.toStatus, "draft");
  assert.deepEqual(bump.previousApprovals, [{ id: "APPROVAL-2D8VKC", version: 1, decision: "approved" }]);
  const content = readFileSync(specPath, "utf8");
  assert.match(content, /^version: 2$/m);
  assert.match(content, /^status: draft$/m);
  assert.match(content, /^updated_at: 2026-12-30T[\d:.]+[+-]\d{2}:\d{2}$/m);
  assert.match(content, /\| 2 \| 2026-12-30 \| Dev Agent \| Add a region column \|/);

  // Version 1's approval does not cover version 2.
  const validation = runCli(directory, ["validate"]);
  assert.equal(validation.status, 1);
  assert.match(validation.stdout + validation.stderr, /requires an approved specification/);
});

test("bump-version appends to an existing version history table", () => {
  const content = [
    "## 16. Version history",
    "",
    "| Version | Date | Author | Description |",
    "|---|---|---|---|",
    "| 1 | 2026-12-01 | Ana | Initial draft |",
    "",
    "## Next"
  ].join("\n");
  const updated = appendVersionHistoryRow(content, "| 2 | 2026-12-30 | Ben | Revised |");
  assert.equal(updated.split("\n")[5], "| 2 | 2026-12-30 | Ben | Revised |");
  assert.match(updated, /Revised \|\n\n## Next/);
  assert.equal(appendVersionHistoryRow("# No history here\n", "| 2 | | | x |"), undefined);
});

test("bump-version escapes table characters and can start the new version in review", () => {
  const directory = copySample();
  const bump = bumpArtifactVersion(directory, { id: "SPEC-4M8T2X", reason: "Split a | b\ninto two", status: "in_review", now });
  assert.equal(bump.toStatus, "in_review");
  assert.match(readFileSync(join(directory, "sdlc/specifications/SPEC-4M8T2X-customer-csv-export.md"), "utf8"), /\| 2 \| 2026-12-30 \|  \| Split a \\\| b into two \|/);
});

test("bump-version refuses unsupported types, statuses, missing reasons, and pending approval requests", () => {
  const directory = copySample();
  assert.throws(() => bumpArtifactVersion(directory, { id: "CR-7K3F9Q", reason: "x" }), /applies to SPEC, PLAN, TEST-PLAN/);
  assert.throws(() => bumpArtifactVersion(directory, { id: "SPEC-4M8T2X", reason: "  " }), /--reason/);
  assert.throws(() => bumpArtifactVersion(directory, { id: "SPEC-4M8T2X", reason: "x", status: "approved" }), /draft or in_review/);
  assert.throws(() => bumpArtifactVersion(directory, { id: "SPEC-9999", reason: "x" }), /was not found/);

  const approvalPath = join(directory, "sdlc/approvals/APPROVAL-2D8VKC-specification-approval-for-customer-csv-export.md");
  writeFileSync(approvalPath, readFileSync(approvalPath, "utf8").replace(/^status: approved$/m, "status: pending"));
  assert.throws(() => bumpArtifactVersion(directory, { id: "SPEC-4M8T2X", reason: "x" }), /is a pending approval request for version 1 of SPEC-4M8T2X/);

  const specPath = join(directory, "sdlc/specifications/SPEC-4M8T2X-customer-csv-export.md");
  writeFileSync(specPath, readFileSync(specPath, "utf8").replace(/^status: approved$/m, "status: superseded"));
  assert.throws(() => bumpArtifactVersion(directory, { id: "SPEC-4M8T2X", reason: "x" }), /superseded and cannot be revised/);
});

test("bump-version CLI requires a reason and reports the next step", () => {
  const directory = copySample();
  const missing = runCli(directory, ["bump-version", "SPEC-4M8T2X"]);
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /--reason/);

  const result = runCli(directory, ["bump-version", "SPEC-4M8T2X", "--reason", "Add a region column"]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /SPEC-4M8T2X: version 1 -> 2, status approved -> draft/);
  assert.match(result.stdout, /Kept as history: APPROVAL-2D8VKC/);
  assert.match(result.stdout, /create-artifact --type APPROVAL/);
});
