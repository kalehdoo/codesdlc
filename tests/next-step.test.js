import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createArtifact, createChangeRequest, describeChange, describeChanges, findArtifact, loadProjectCatalog, validateProject } from "codesdlc";
import { ensureApprovalRecord, findApprovalRequest, recordApprovalDecision } from "../dist/core/approvals/record.js";

const repositoryRoot = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

function withProject(run) {
  const project = mkdtempSync(join(tmpdir(), "codesdlc-next-step-"));
  try {
    cpSync(join(repositoryRoot, "examples/sample-project"), project, { recursive: true });
    const { id } = createChangeRequest(project, { title: 'Risky $(touch pwned) `title` "quoted"', createdBy: "Sam", type: "feature", requestText: "Do it." });
    const overview = () => {
      const { project: { config }, catalog } = loadProjectCatalog(project);
      return describeChange(catalog, config, findArtifact(catalog, id));
    };
    const execute = (command, decision = "approved") => {
      const args = [...command.matchAll(/"([^"]*)"|(\S+)/g)].map((match) => match[1] ?? match[2]);
      assert.equal(args.shift(), "codesdlc");
      if (args[0] === "record-approval") {
        // The command itself runs only in an interactive terminal.
        const stage = args.includes("--stage") ? args[args.indexOf("--stage") + 1] : undefined;
        recordApprovalDecision(project, { approvalId: ensureApprovalRecord(project, findApprovalRequest(project, args[1], stage)), decision, approver: "Alex" });
        return;
      }
      const result = spawnSync(process.execPath, [join(repositoryRoot, "dist/cli.js"), ...args, "--directory", project], { encoding: "utf8" });
      assert.equal(result.status, 0, `${command}\n${result.stdout}${result.stderr}`);
    };
    const edit = (artifactId, from, to) => {
      const file = join(project, findArtifact(loadProjectCatalog(project).catalog, artifactId).path);
      const text = readFileSync(file, "utf8");
      assert.match(text, from);
      writeFileSync(file, text.replace(from, to));
    };
    run({ project, id, overview, execute, edit });
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
}

test("following every suggested command takes a new change to a valid close", () => withProject(({ project, id, overview, execute }) => {
  const stages = [];
  const skills = [];
  let refusals = 1;
  for (let count = 0; ; count++) {
    assert.ok(count < 40, `still not closed after: ${stages.join(", ")}`);
    const { nextStep, remaining } = overview();
    if (!nextStep) {
      assert.equal(remaining, 0);
      break;
    }
    assert.ok(nextStep.command && nextStep.commandLabel && nextStep.commandNote, nextStep.text);
    if (nextStep.skill) {
      const { name, id: target, prompt } = nextStep.skill;
      assert.ok(existsSync(join(repositoryRoot, "skills", name, "SKILL.md")), `${name} exists`);
      assert.match(target, /^[A-Z-]+-[0-9A-Z]{6}$/);
      assert.equal(prompt, `Use the ${name} skill for ${target}`);
      if (skills.at(-1) !== name) skills.push(name);
    }
    if (nextStep.command.includes("record-approval")) assert.match(nextStep.commandLabel, nextStep.skill ? /^Then record/ : /^Record/);
    assert.doesNotMatch(nextStep.command, /[$`\\;|&<>]|pwned/, "commands never include project text");
    if (stages.at(-1) !== nextStep.stage) stages.push(nextStep.stage);
    // Refuse the first approval, so that revising is covered as well.
    const refuse = nextStep.command.includes("record-approval") && refusals-- > 0;
    execute(nextStep.command, refuse ? "changes_requested" : "approved");
  }
  assert.deepEqual(stages, ["specification", "implementation_plan", "task_generation", "test_plan", "task_generation", "code_review", "human_validation", "implementation_report", undefined]);
  assert.deepEqual(skills, ["specification", "spec-review", "specification", "spec-review", "implementation-planning", "ticket-generation", "test-planning", "implementation", "code-review", "human-validation-preparation", "implementation-report"]);
  const { catalog } = loadProjectCatalog(project);
  assert.equal(findArtifact(catalog, id).status, "closed");
  assert.equal(catalog.find((item) => item.prefix === "SPEC" && item.references.some((reference) => reference.id === id)).version, 2);
  const validation = validateProject(project);
  assert.deepEqual([validation.configIssues, validation.artifacts.issues], [[], []]);
}));

test("a step shows only the options it has", () => withProject(({ overview, execute }) => {
  while (!overview().nextStep.command.startsWith("codesdlc record-approval PLAN-")) execute(overview().nextStep.command);
  assert.equal(overview().nextStep.skill, undefined, "approving a plan is for a person only");
  while (!overview().nextStep.command.includes("in_progress")) execute(overview().nextStep.command);
  const { command, skill } = overview().nextStep;
  execute(command);
  execute(`codesdlc set-status ${skill.id} blocked`);
  const blocked = overview().nextStep;
  assert.deepEqual([blocked.command, blocked.commandLabel, blocked.skill.name], [undefined, undefined, "implementation"]);
}));

test("a lighter workflow is suggested for approval first, and an unknown one for correction", () => withProject(({ id, overview, execute, edit }) => {
  edit(id, /^version: 1$/m, "version: 1\nworkflow_profile: unknown");
  assert.match(overview().nextStep.text, /Correct workflow_profile/);
  assert.equal(overview().nextStep.command, undefined);

  edit(id, /^workflow_profile: unknown$/m, "workflow_profile: trivial");
  assert.match(overview().nextStep.command, /^codesdlc record-approval CR-\w+ --stage workflow_profile /);
  execute(overview().nextStep.command);
  assert.equal(overview().nextStep.stage, "implementation_report");
}));

test("describing many changes at once stays fast and matches describing one", () => withProject(({ project }) => {
  const { project: { config }, catalog } = loadProjectCatalog(project);
  const template = catalog.filter((item) => item.prefix !== "PDR");
  const many = Array.from({ length: 150 }, (_, index) => JSON.parse(
    JSON.stringify(template).replace(/-(?=[A-Z]*\d)([0-9A-Z]{6})\b/g, (_match, code) => `-${code}${String(index).padStart(3, "0")}`)
  )).flat();
  const start = performance.now();
  const described = describeChanges(many, config);
  assert.ok(performance.now() - start < 5000, "describes 300 changes in seconds");
  assert.equal(described.length, 300);
  const [first] = described;
  assert.deepEqual(first.change, describeChange(many, config, first.changeRequest));
}));

test("approvals a person can record now are listed beside other work", () => withProject(({ project, id, overview, execute }) => {
  const create = (type, references) => createArtifact(project, { type, title: type, references: references.map((reference) => reference.join("=")) }).id;
  const listed = () => overview().requiredApprovals.map(({ target, stage, command }) => [target.id, stage, command]);
  const spec = create("SPEC", [["change_request", id]]);
  assert.deepEqual(listed(), [], "a draft is not ready to approve");
  execute(`codesdlc set-status ${spec} in_review`);
  assert.match(overview().nextStep.command, new RegExp(`record-approval ${spec} `));
  assert.deepEqual(listed(), [], "the next step already asks for it");
  execute(overview().nextStep.command);

  const plan = create("PLAN", [["change_request", id], ["specification", spec]]);
  const testPlan = create("TEST-PLAN", [["change_request", id], ["specification", spec]]);
  execute(`codesdlc set-status ${testPlan} in_review`);
  assert.equal(overview().nextStep.skill.id, plan, "the plan is still a draft");
  assert.deepEqual(listed(), [[testPlan, "test_plan", `codesdlc record-approval ${testPlan} --decision approved`]]);
  const shown = spawnSync(process.execPath, [join(repositoryRoot, "dist/cli.js"), "status", id, "--directory", project], { encoding: "utf8" }).stdout;
  assert.match(shown, new RegExp(`Needs your approval:\\n  TEST-PLAN: TEST-PLAN \\(${testPlan}, version 1\\)\\n    codesdlc record-approval ${testPlan} --decision approved\\n[^]*Next step:`));

  const request = create("APPROVAL", [["artifact_id", testPlan]]);
  assert.deepEqual(listed().map(([, , command]) => command), [`codesdlc record-approval ${request} --decision approved`], "a pending request is used");
  execute(listed()[0][2].replace(request, testPlan), "changes_requested");
  assert.deepEqual(listed(), [], "a refused version needs changes first");
  execute(`codesdlc bump-version ${testPlan} --reason "Fix" --status in_review`);
  assert.equal(listed().length, 1);
  execute(listed()[0][2]);
  assert.deepEqual(listed(), []);
  execute(`codesdlc set-status ${id} closed --resolution deferred`);
  assert.deepEqual(listed(), []);
}));

test("only a code review counts as the review of a change", () => withProject(({ project, id, overview, execute, edit }) => {
  while (overview().nextStep.stage !== "task_generation") execute(overview().nextStep.command);
  const { catalog } = loadProjectCatalog(project);
  const spec = catalog.find((item) => item.prefix === "SPEC" && item.references.some((reference) => reference.id === id)).id;
  const input = { type: "REVIEW", title: "Spec review", references: [`change_request=${id}`, `specification=${spec}`] };
  assert.throws(() => createArtifact(project, input), /Provide --review-type for a review: code or specification/);
  assert.throws(() => createArtifact(project, { ...input, reviewType: "other" }), /Provide --review-type/);
  assert.throws(() => createArtifact(project, { type: "AB", title: "x", reviewType: "code" }), /applies only to REVIEW/);
  const review = createArtifact(project, { ...input, reviewType: "specification" }).id;
  execute(`codesdlc set-status ${review} completed`);

  const reviewStage = () => overview().stages.find(({ stage }) => stage === "code_review");
  assert.deepEqual([reviewStage().state, reviewStage().missing], ["missing", ["a completed code review"]]);
  assert.ok(overview().other.some((item) => item.id === review));
  while (overview().nextStep.stage !== "code_review") execute(overview().nextStep.command);
  assert.match(overview().nextStep.command, / --review-type code$/);

  // Closing without a code review is reported by validation as well.
  execute(`codesdlc set-status ${id} closed --resolution completed`);
  assert.ok(validateProject(project).artifacts.issues.some(({ message }) => /requires a completed code review/.test(message)));
  execute(`codesdlc set-status ${id} in_progress`);

  edit(review, /^review_type: specification\n/m, "");
  assert.equal(reviewStage().state, "done", "a review from before types were recorded still counts");
}));

test("unfinished tasks are one requirement, and validation names them", () => withProject(({ project, id, overview, execute }) => {
  const tasks = () => overview().stages.find(({ stage }) => stage === "task_generation");
  assert.deepEqual(tasks().missing, ["at least one completed task"]);
  while (tasks().artifacts.length === 0) execute(overview().nextStep.command);
  const [first] = tasks().artifacts;
  const references = ["specification", "plan"].map((field) => `${field}=${first.references.find((reference) => reference.field === field).id}`);
  const second = createArtifact(project, { type: "TASK", title: "Second", references }).id;
  assert.deepEqual(tasks().missing, ["every task to be completed or cancelled (2 of 2 left)"]);
  const { remaining } = overview();
  execute(`codesdlc set-status ${second} cancelled`);
  assert.deepEqual(tasks().missing, ["every task to be completed or cancelled (1 of 2 left)"]);
  assert.equal(overview().remaining, remaining);

  execute(`codesdlc set-status ${id} closed --resolution completed`);
  const messages = validateProject(project).artifacts.issues.map(({ message }) => message).filter((message) => message.includes("every task"));
  assert.equal(messages.length, 1);
  assert.ok(messages[0].endsWith(`(${first.id} is todo).`), messages[0]);
  assert.deepEqual(overview().issues, [], "shown with its stage only");

  execute(`codesdlc set-status ${first.id} cancelled`);
  assert.deepEqual(tasks().missing, ["at least one completed task"]);
}));
