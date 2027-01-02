import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createArtifact, createChangeRequest, createDecisionRecord, describeChange, findArtifact, initializeProject, loadProjectCatalog, setArtifactStatus, validateProject } from "codesdlc";
import { ensureApprovalRecord, findApprovalRequest, recordApprovalDecision } from "../dist/core/approvals/record.js";
import { bumpArtifactVersion } from "../dist/core/artifacts/version.js";
import { configuredIdLength, createArtifactId } from "../dist/core/artifact-ids.js";
import { ARTIFACT_REFERENCE_PATTERN } from "../dist/core/artifact-definitions.js";
import { isBefore, isRecordedTime, timeOrder, timestamp } from "../dist/core/dates.js";
import { idPattern } from "../dist/core/id-pattern.js";

const repositoryRoot = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

function withDirectory(run) {
  const directory = mkdtempSync(join(tmpdir(), "codesdlc-team-"));
  try {
    run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const withSample = (run) => withDirectory((directory) => {
  const project = join(directory, "project");
  cpSync(join(repositoryRoot, "examples/sample-project"), project, { recursive: true });
  run(project);
});

const assertValid = (project) => {
  const { configIssues, artifacts } = validateProject(project);
  assert.deepEqual([configIssues, artifacts.issues], [[], []]);
};

test("IDs are random codes of the configured length that cannot be mistaken for words or numbers", () => {
  const ids = Array.from({ length: 2000 }, () => createArtifactId("SPEC", undefined, []));
  assert.ok(new Set(ids).size > 1990);
  for (const id of ids) {
    assert.match(id, /^SPEC-(?=.*\d)(?=.*[A-Z])[0-9A-HJKMNP-TV-Z]{6}$/);
    assert.match(id, idPattern("SPEC"));
  }
  assert.match(createArtifactId("CR", { numbering: { id_length: 16 } }, []), /^CR-\w{16}$/);
  for (const length of [5, 17, 6.5, "8"]) assert.throws(() => configuredIdLength({ numbering: { id_length: length } }), /from 6 to 16/);

  const text = "SPEC-4M8T2X, TEST-PLAN-H5W0KD, CR-0005, PLAN-9QH3ZB7T. Not SPEC-REVIEW, CR-123, SPEC-4M8T2, TASK-C6R1VI, or CR-7K3F9Q7K3F9Q7K3F9.";
  assert.deepEqual(text.match(ARTIFACT_REFERENCE_PATTERN), ["SPEC-4M8T2X", "TEST-PLAN-H5W0KD", "CR-0005", "PLAN-9QH3ZB7T"]);
});

test("the ID length setting is validated, and changing it keeps existing IDs valid", () => withSample((project) => {
  const config = join(project, "sdlc/config/codesdlc.yml");
  const original = readFileSync(config, "utf8");
  const setLength = (length) => writeFileSync(config, original.replace(/^numbering:\n(?:  id_length:.*\n)?/m, `numbering:\n  id_length: ${length}\n`));
  setLength(10);
  const { id } = createChangeRequest(project, { title: "Longer", createdBy: "Sam", type: "feature", requestText: "x" });
  assert.match(id, /^CR-\w{10}$/);
  assertValid(project);
  setLength(6);
  assertValid(project);
  setLength(3);
  assert.ok(validateProject(project).configIssues.some(({ path }) => path.includes("id_length")));
}));

test("the start of an ID is enough, in any case, unless several match; files hold full IDs", () => withSample((project) => {
  const { catalog } = loadProjectCatalog(project);
  assert.equal(findArtifact(catalog, "cr-7k3").id, "CR-7K3F9Q");
  assert.throws(() => findArtifact(catalog, "CR"), /CR was not found/);
  assert.throws(() => findArtifact(catalog, "CR-"), /CR- was not found/);
  const similar = [...catalog, { ...findArtifact(catalog, "CR-7K3F9Q"), id: "CR-7K3ZZZ9", path: "other.md" }];
  assert.throws(() => findArtifact(similar, "CR-7K3"), /CR-7K3 could be CR-7K3F9Q, CR-7K3ZZZ9/);
  assert.equal(findArtifact(similar, "CR-7K3F9Q").id, "CR-7K3F9Q");

  const spec = createArtifact(project, { type: "SPEC", title: "Short reference", references: ["change_request=cr-7k"] });
  assert.match(readFileSync(join(project, spec.filePath), "utf8"), /^change_request: CR-7K3F9Q$/m);
  const cdr = createDecisionRecord(project, "cdr", { title: "Short", createdBy: "Sam", context: "a", decision: "b", consequences: "c", changeRequest: "CR-7K" });
  assert.match(readFileSync(join(project, cdr.filePath), "utf8"), /^change_request: CR-7K3F9Q$/m);
  assert.equal(setArtifactStatus(project, { id: spec.id.slice(0, -1), status: "in_review" }).id, spec.id);
  assertValid(project);
}));

test("deciding by the start of an ID uses the existing approval", () => withSample((project) => {
  const spec = createArtifact(project, { type: "SPEC", title: "New", references: ["change_request=CR-7K3F9Q"] }).id;
  const request = createArtifact(project, { type: "APPROVAL", title: "Approve", references: [`artifact_id=${spec}`] }).id;
  const start = spec.slice(0, -1).toLowerCase();
  const found = findApprovalRequest(project, start);
  assert.equal(found.approval?.id, request);
  recordApprovalDecision(project, { approvalId: ensureApprovalRecord(project, found), decision: "approved", approver: "Alex" });
  assert.throws(() => findApprovalRequest(project, start), new RegExp(`${spec} version 1 is already approved .* by ${request}`));
  assert.throws(() => findApprovalRequest(project, request.slice(0, -1)), /already|not pending|decided/i);
}));

test("an approval is requested only once for a version, until it is refused", () => withSample((project) => {
  const spec = createArtifact(project, { type: "SPEC", title: "New", references: ["change_request=CR-7K3F9Q"] }).id;
  const ask = () => createArtifact(project, { type: "APPROVAL", title: "Approve", references: [`artifact_id=${spec}`] }).id;
  const decide = (decision) => recordApprovalDecision(project, { approvalId: ensureApprovalRecord(project, findApprovalRequest(project, spec)), decision, approver: "Alex" }).approvalId;
  const count = () => loadProjectCatalog(project).catalog.filter((item) => item.artifactId === spec).length;
  const first = ask();
  assert.throws(ask, new RegExp(`${first} already asks for the specification approval of ${spec} version 1`));
  assert.equal(decide("rejected"), first);
  const second = ask();
  assert.equal(decide("approved"), second);
  assert.throws(ask, new RegExp(`${spec} version 1 is already approved for specification by ${second}`));
  assert.equal(count(), 2, "a refused request creates no file");
  bumpArtifactVersion(project, { id: spec, reason: "More" });
  ask();
  assert.equal(count(), 3, "a new version needs its own approval");
  // The same change request can still be approved for another stage.
  const { id } = createChangeRequest(project, { title: "Stages", createdBy: "Sam", type: "feature", requestText: "x" });
  for (const stage of ["workflow_profile", "human_validation"]) createArtifact(project, { type: "APPROVAL", title: stage, references: [`artifact_id=${id}`], stage });
}));

test("recorded times order artifacts, and older dates still count", () => {
  const now = new Date(2027, 0, 1, 10, 42, 5, 7);
  assert.match(timestamp(now), /^2027-01-01T10:42:05\.007[+-]\d{2}:\d{2}$/);
  assert.equal(Date.parse(timestamp(now)), now.getTime());
  for (const value of ["2027-01-01", "2027-01-01T10:42:05Z", timestamp(now)]) assert.ok(isRecordedTime(value), value);
  for (const value of ["2027-02-30", "2027-02-30T10:00:00Z", "2027-01-01T10:42", "2027-01-01T25:00:00Z", "yesterday", undefined]) assert.ok(!isRecordedTime(value), String(value));
  assert.ok(timeOrder("2026-12-31") < timeOrder("2027-01-01T00:00:00+14:00") && timeOrder("2027-01-01") <= timeOrder("2027-01-01T00:00:00+14:00"));
  assert.ok(isBefore("2026-12-31", timestamp(now)) && !isBefore("2027-01-01", timestamp(now)));
  // A later moment can carry an earlier local date in another time zone.
  assert.ok(!isBefore("2027-01-01T18:00:00-05:00", "2027-01-02T01:00:00+09:00"));
});

test("tasks are worked on in the order they were created", () => withSample((project) => {
  const { id } = createChangeRequest(project, { title: "Ordered", createdBy: "Sam", type: "feature", requestText: "x" });
  const create = (type, title, references) => createArtifact(project, { type, title, references: [`change_request=${id}`, ...references] }, new Date(Date.now() + sequence++));
  let sequence = 0;
  const approve = (target) => recordApprovalDecision(project, { approvalId: ensureApprovalRecord(project, findApprovalRequest(project, target)), decision: "approved", approver: "Alex" });
  const spec = create("SPEC", "Spec", []).id;
  approve(spec);
  const plan = create("PLAN", "Plan", [`specification=${spec}`]).id;
  approve(plan);
  approve(create("TEST-PLAN", "Tests", [`specification=${spec}`]).id);
  const tasks = Array.from({ length: 8 }, (_, index) => create("TASK", `Task ${index + 1}`, [`specification=${spec}`, `plan=${plan}`]).id);
  const overview = () => {
    const { project: { config }, catalog } = loadProjectCatalog(project);
    return describeChange(catalog, config, findArtifact(catalog, id));
  };
  assert.deepEqual(overview().stages.find(({ stage }) => stage === "task_generation").artifacts.map((item) => item.id), tasks);
  for (const task of tasks) {
    assert.equal(overview().nextStep.skill.id, task);
    setArtifactStatus(project, { id: task, status: "completed" });
  }
}));

test("two developers take changes to approval on separate branches and merge without conflicts", () => withDirectory((directory) => {
  const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", "-c", "init.defaultBranch=main", ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const alice = join(directory, "alice");
  const bob = join(directory, "bob");
  mkdirSync(alice);
  git(alice, "init", "-q");
  initializeProject(alice, { template: "greenfield", agents: ["claude"] });
  git(alice, "checkout", "-q", "-b", "main");
  git(alice, "add", "-A");
  git(alice, "commit", "-q", "-m", "Set up codesdlc");
  git(directory, "clone", "-q", alice, bob);

  const work = (project, name) => {
    git(project, "checkout", "-q", "-b", name);
    // The same titles on both branches: only the codes tell the files apart.
    const cr = createChangeRequest(project, { title: "Export", createdBy: name, type: "feature", requestText: "x" }).id;
    const create = (type, references) => createArtifact(project, { type, title: type, references, ...(type === "REVIEW" && { reviewType: "code" }) }).id;
    const approve = (target, stage) => recordApprovalDecision(project, { approvalId: ensureApprovalRecord(project, findApprovalRequest(project, target, stage)), decision: "approved", approver: name });
    const spec = create("SPEC", [`change_request=${cr}`]);
    approve(spec);
    const plan = create("PLAN", [`change_request=${cr}`, `specification=${spec}`]);
    approve(plan);
    const testPlan = create("TEST-PLAN", [`change_request=${cr}`, `specification=${spec}`]);
    approve(testPlan);
    const task = create("TASK", [`change_request=${cr}`, `specification=${spec}`, `plan=${plan}`]);
    setArtifactStatus(project, { id: task, status: "completed" });
    const review = create("REVIEW", [`change_request=${cr}`, `specification=${spec}`]);
    setArtifactStatus(project, { id: review, status: "completed" });
    create("AB", [`source_change_request=${cr}`]);
    const decision = { title: "Format", createdBy: name, context: "a", decision: "b", consequences: "c" };
    createDecisionRecord(project, "pdr", decision);
    createDecisionRecord(project, "cdr", { ...decision, changeRequest: cr });
    approve(cr, "human_validation");
    setArtifactStatus(project, { id: create("REPORT", [`related_artifacts=${cr}`]), status: "final" });
    setArtifactStatus(project, { id: cr, status: "closed", resolution: "completed" });
    assertValid(project);
    git(project, "add", "-A");
    git(project, "commit", "-q", "-m", name);
    return loadProjectCatalog(project).catalog.length;
  };
  const counts = [work(alice, "alice"), work(bob, "bob")];
  git(bob, "fetch", "-q", "origin", "alice");
  git(bob, "merge", "-q", "--no-edit", "FETCH_HEAD");
  assert.equal(git(bob, "status", "--porcelain"), "");
  assert.equal(loadProjectCatalog(bob).catalog.length, counts[0] + counts[1]);
  assert.equal(new Set(loadProjectCatalog(bob).catalog.map(({ prefix }) => prefix)).size, 11, "covers every artifact type");
  assertValid(bob);
}));

test("a project with numbered IDs, dates, and committed indexes keeps working beside new IDs", () => withSample((project) => {
  // Turn the sample into what codesdlc 0.6.0 wrote.
  const { catalog } = loadProjectCatalog(project);
  const numbers = new Map();
  for (const { id, prefix } of catalog) numbers.set(id, `${prefix}-${String([...numbers.values()].filter((value) => value.replace(/-\d+$/, "") === prefix).length + 1).padStart(4, "0")}`);
  for (const { id, prefix, path } of catalog) {
    const file = join(project, path);
    const text = [...numbers].reduce((content, [from, to]) => content.replaceAll(from, to), readFileSync(file, "utf8"));
    writeFileSync(file, text.replace(/^((?:created|updated)(?:_at)?: \d{4}-\d{2}-\d{2})T.*$/gm, "$1"));
    renameSync(file, join(dirname(file), prefix === "CR" ? basename(file).replace(id, numbers.get(id)) : `${numbers.get(id)}.md`));
  }
  const registry = join(project, "sdlc/registry/change-requests");
  const index = "<<<<<<< a stale index, even one with merge markers, is ignored\n";
  writeFileSync(join(registry, "index.yml"), index);
  mkdirSync(join(project, ".codesdlc/internal"), { recursive: true });
  writeFileSync(join(project, ".codesdlc/internal/id-ledger.yml"), index);
  assertValid(project);

  const added = createChangeRequest(project, { title: "New", createdBy: "Sam", type: "feature", requestText: "x" }).id;
  const spec = createArtifact(project, { type: "SPEC", title: "For an old change", references: ["change_request=CR-0001"] });
  assert.match(added, /^CR-(?=.*[A-Z])\w{6}$/);
  assertValid(project);
  setArtifactStatus(project, { id: "CR-0001", status: "in_progress" });
  assertValid(project);
  assert.deepEqual(loadProjectCatalog(project).catalog.filter(({ prefix }) => prefix === "CR").map(({ id }) => id), ["CR-0001", added], "older first");
  assert.ok(existsSync(join(project, spec.filePath)));
  assert.equal(readFileSync(join(registry, "index.yml"), "utf8"), index, "old indexes are left alone");
  assert.ok(!readdirSync(join(registry, String(new Date().getFullYear()))).includes("index.yml"));

  const result = spawnSync(process.execPath, [join(repositoryRoot, "dist/cli.js"), "status", "CR-0001", "--directory", project], { encoding: "utf8" });
  assert.match(result.stdout, /CR: Customer CSV export \(CR-0001\)/);
}));
