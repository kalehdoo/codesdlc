#!/usr/bin/env node
/**
 * codesdlc end-to-end demo.
 *
 * Copies examples/sample-project/ to a scratch directory and runs the real
 * codesdlc CLI against the copy, narrating each step: exploring a project,
 * adding agent support, taking a change from intake to closure, choosing a
 * lighter or stricter workflow, and watching validation catch mistakes.
 * Every step checks its own result, so the demo fails loudly if codesdlc
 * stops behaving as described. The committed sample project is never changed.
 *
 * Usage (from the repository root, after `npm run build`):
 *   node examples/demo/run-demo.mjs [empty-target-directory]
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const cliPath = join(repositoryRoot, "dist/cli.js");
const sampleProject = join(repositoryRoot, "examples/sample-project");

/** Run the whole demo. Returns the demo project directory and the number of steps run. */
export async function runDemo({ directory, log = console.log } = {}) {
  if (!existsSync(cliPath)) throw new Error("dist/cli.js is missing. Run `npm run build` first.");
  const { recordApprovalDecision } = await import(pathToFileURL(join(repositoryRoot, "dist/core/approvals/record.js")).href);
  const { updateFrontmatter, FRONTMATTER_PATTERN } = await import(pathToFileURL(join(repositoryRoot, "dist/core/frontmatter.js")).href);

  const project = directory ? resolve(directory) : mkdtempSync(join(tmpdir(), "codesdlc-demo-"));
  if (existsSync(project) && readdirSync(project).length > 0) {
    throw new Error(`The demo needs an empty directory; ${project} is not empty.`);
  }
  cpSync(sampleProject, project, { recursive: true });

  let stepNumber = 0;
  const pathOf = (relativePath) => join(project, relativePath);
  // Show paths relative to the demo project; some commands print the symlink-resolved path.
  const projectPaths = [...new Set([realpathSync(project), project])];
  const tidy = (text) => projectPaths.reduce((result, path) => result.split(path).join("."), text).replace(/\r/g, "").trim();
  const print = (text = "") => log(text);
  const indent = (text) => text.split("\n").map((line) => `    ${line}`).join("\n");

  function part(title, intro) {
    print(`\n${"=".repeat(78)}\n${title}\n${"=".repeat(78)}`);
    if (intro) print(intro);
  }

  function step(title, explanation) {
    stepNumber += 1;
    print(`\n--- Step ${stepNumber}: ${title}`);
    if (explanation) print(explanation);
  }

  /** Run a codesdlc command in the demo project and check the outcome. */
  function codesdlc(args, { input, fails = false, shows = [], hides = [], withDirectory = true, label } = {}) {
    const displayed = label ?? `codesdlc ${args.map((arg) => (/\s/.test(arg) ? JSON.stringify(arg) : arg)).join(" ")}`;
    print(`\n  $ ${displayed}`);
    const result = spawnSync(process.execPath, [cliPath, ...args, ...(withDirectory ? ["--directory", project] : [])], {
      cwd: project,
      encoding: "utf8",
      input
    });
    const output = tidy(`${result.stdout ?? ""}\n${result.stderr ?? ""}`);
    if (output) print(indent(output));
    const context = `\`${displayed}\` output:\n${output}`;
    if (fails) assert.notEqual(result.status, 0, `Expected this command to fail. ${context}`);
    else assert.equal(result.status, 0, `Expected this command to succeed. ${context}`);
    for (const pattern of [shows].flat()) assert.match(output, pattern, context);
    for (const pattern of [hides].flat()) assert.doesNotMatch(output, pattern, context);
    return output;
  }

  const createdId = (output) => {
    const match = output.match(/Created ([A-Z][A-Z-]*-[0-9A-Z]+):/);
    assert.ok(match, `No created ID in output:\n${output}`);
    return match[1];
  };

  /** Create an artifact from its template with create-artifact; returns its ID and path. */
  function createArtifact(type, title, references = [], extra = []) {
    const args = ["create-artifact", "--type", type, "--title", title, ...references.flatMap((reference) => ["--reference", reference]), ...extra];
    const output = codesdlc(args, { shows: /Created /});
    return { id: createdId(output), path: output.match(/Created [A-Z-]+-[0-9A-Z]+: (\S+)/)[1] };
  }

  /** Someone edits a file by hand, as an agent or developer would. */
  function edit(who, relativePath, description, change) {
    print(`\n  [${who} edits ${relativePath}] ${description}`);
    const path = pathOf(relativePath);
    writeFileSync(path, change(readFileSync(path, "utf8")));
  }

  const setFields = (fields) => (content) => updateFrontmatter(content, fields);
  const replaceBody = (body) => (content) => `${content.match(FRONTMATTER_PATTERN)[0]}\n${body.trim()}\n`;

  /** The approver records a decision. The CLI only runs interactively, so the demo calls the same core function. */
  function humanDecides(approver, approvalId, decision, comments) {
    print(`\n  [${approver} runs in their own terminal, reviews the artifact, and types their name and "yes"]`);
    print(`  $ codesdlc record-approval ${approvalId} --decision ${decision} --comments ${JSON.stringify(comments)}`);
    const recorded = recordApprovalDecision(project, { approvalId, decision, approver, comments });
    print(indent(`Recorded ${recorded.decision} for ${recorded.approvalId} at ${recorded.recordedAt}: ${recorded.approvalPath}`));
    if (recorded.targetStatusUpdated) {
      const update = recorded.targetStatusUpdated;
      print(indent(`Updated ${update.id} status from ${update.from} to ${update.to}: ${update.path}`));
    }
    return recorded;
  }

  function newChangeRequest(title, createdBy, type, requestText) {
    const output = codesdlc(["create-change-request"], {
      input: [title, createdBy, type, ...requestText.split("\n"), "", "yes", ""].join("\n"),
      shows: /Created CR-/
    });
    const id = createdId(output);
    const path = tidy(output.match(/Created [A-Z-]+-[0-9A-Z]+: (\S+)/)[1]);
    return { id, path };
  }

  print("codesdlc demo");
  print(`Demo project: ${project}`);
  print("A copy of examples/sample-project/: a small app that already shipped one change (a customer CSV export).");
  print("Commands run inside the demo project. Lines in [brackets] are things a person or agent does by hand.");

  // ---------------------------------------------------------------------------
  part("Part 1. Explore an existing project", "Everything codesdlc knows lives in plain Markdown and YAML files in the repository.");

  step("Validate the project", "Checks configuration, artifact metadata, relationships, and approval gates.");
  codesdlc(["validate"], { shows: /codesdlc validation passed/ });

  step("See where work stands", "Counts artifacts by status and reports anything blocking the workflow.");
  codesdlc(["status"], { shows: /Workflow readiness: no blocking gate issues/ });

  step("List artifacts", "Artifacts are listed by name, newest first. Each has a stable ID. Filter by type or status.");
  codesdlc(["list"], { shows: [/CR-7K3F9Q/, /APPROVAL-Z5G1WT/] });
  codesdlc(["list", "--type", "APPROVAL", "--status", "approved"], { shows: /APPROVAL-J9S3QH/ });

  step("Trace a change", "Follow links from a change request to everything connected to it, and back. The start of an ID is enough.");
  codesdlc(["show", "CR-7K3", "--related"], { shows: [/SPEC-4M8T2X/, /REPORT-X3P9FS/] });

  step("Search across artifacts", "Full-text search over metadata and content.");
  codesdlc(["search", "CSV", "--type", "SPEC"], { shows: /SPEC-4M8T2X/ });

  // ---------------------------------------------------------------------------
  part("Part 2. Add agent support to an existing (brownfield) project", "codesdlc installs instructions and skills for coding agents without touching your existing files.");

  step("Initialize codesdlc for Codex and Claude Code", "Adds AGENTS.md, CLAUDE.md, agent rules, skills, and artifact templates. Existing configuration is preserved.");
  codesdlc(["init", "--template", "brownfield", "--agents", "codex,claude", "--interface", "cli", "--yes"], {
    withDirectory: false,
    shows: [/Initialization complete/, /Existing files were preserved/]
  });

  step("Re-run init after customizing an installed file", "Files you have edited are never overwritten; codesdlc reports them instead.");
  edit("Developer", "AGENTS.md", "adds a team convention", (content) => `${content}\n## Team conventions\n\n- Run the test suite before asking for review.\n`);
  const agentsBefore = readFileSync(pathOf("AGENTS.md"), "utf8");
  codesdlc(["init", "--template", "brownfield", "--agents", "codex,claude", "--interface", "cli", "--yes"], { withDirectory: false });
  assert.equal(readFileSync(pathOf("AGENTS.md"), "utf8"), agentsBefore, "init must preserve the edited AGENTS.md");
  print("\n  AGENTS.md still contains the team convention.");
  codesdlc(["validate"], { shows: /codesdlc validation passed/ });

  // ---------------------------------------------------------------------------
  part(
    "Part 3. A standard change, from request to delivery",
    "The product owner asks for a JSON export. The project's default `standard` workflow profile requires an approved\nspecification, plan, and test plan before coding, plus review, human validation, and a report before closing."
  );

  step("Capture the request", "A change request records the human's words exactly. Agents never rewrite it.");
  const jsonExport = newChangeRequest(
    "Add JSON export",
    "Priya Shah (product owner)",
    "feature",
    "Customers want to download their customer list as JSON as well as CSV,\nso their own tools can import it without parsing CSV."
  );
  codesdlc(["set-status", jsonExport.id, "in_progress"], { shows: /open -> in_progress/ });

  step("Record decisions", "A project decision record (PDR) applies project-wide; a change decision record (CDR) belongs to one change.");
  const pdrOutput = codesdlc(["create-decision-record", "--type", "pdr"], {
    input: [
      "Stream large exports",
      "Sam Okafor (tech lead)",
      "Exports of large customer lists can exhaust server memory.",
      "",
      "Every export format streams rows to the client instead of building the file in memory.",
      "",
      "Export endpoints scale with data size; formats must support incremental writing.",
      "",
      "yes",
      ""
    ].join("\n"),
    shows: /Created PDR-/
  });
  const pdrId = createdId(pdrOutput);
  const cdrOutput = codesdlc(["create-decision-record", "--type", "cdr"], {
    input: [
      "Serialize JSON as an array of objects",
      "Sam Okafor (tech lead)",
      jsonExport.id,
      "JSON exports could be newline-delimited or a single array.",
      "",
      "Use a single JSON array of customer objects, written incrementally.",
      "",
      "Standard JSON parsers can read the file; streaming still applies.",
      "",
      "yes",
      ""
    ].join("\n"),
    shows: /Created CDR-/
  });
  const cdrId = createdId(cdrOutput);

  step("Write the specification", "The agent drafts a specification from the template and links it to the change request.");
  const spec = createArtifact("SPEC", "JSON customer export", [`change_request=${jsonExport.id}`]);
  edit("Agent", spec.path, "fills in requirements and acceptance criteria", replaceBody(`
# ${spec.id}: JSON customer export

## Requirements

- FR-001: The customer list offers a "Download JSON" action next to "Download CSV".
- FR-002: The file is a JSON array of customer objects with the same fields as the CSV export.
- FR-003: Exports stream rows, following ${pdrId} and ${cdrId}.

## Acceptance criteria

- AC-001: A user with export permission downloads a valid JSON file.
- AC-002: Users without export permission cannot download it.
`));
  codesdlc(["set-status", spec.id, "in_review"]);

  step("Governance: an agent cannot approve its own work", "Here the agent tries to skip review by marking its spec approved.");
  codesdlc(["set-status", spec.id, "approved"], { fails: true, shows: /only through a recorded human approval/ });
  edit("Agent", spec.path, "sets status: approved directly in the file instead", setFields({ status: "approved" }));
  codesdlc(["validate"], { fails: true, shows: new RegExp(`requires an approved specification approval for ${spec.id} version 1`) });
  edit("Agent", spec.path, "puts the status back", setFields({ status: "in_review" }));

  step("Request approval and get changes requested", "Approvals are tied to an exact artifact version. The product owner asks for a change.");
  const specApprovalV1 = createArtifact("APPROVAL", "Approve JSON export specification", [`artifact_id=${spec.id}`]);
  humanDecides("Priya Shah", specApprovalV1.id, "changes_requested", "Say what happens when the customer list is empty.");
  codesdlc(["set-status", spec.id, "changes_requested"]);

  step("Revise the specification as version 2", "A material change increments the version. The decision on version 1 stays as history.");
  edit("Agent", spec.path, "adds an empty-list requirement", (content) =>
    content.replace("## Acceptance criteria", "- FR-004: An empty customer list exports as an empty array `[]`.\n\n## Acceptance criteria")
  );
  codesdlc(["bump-version", spec.id, "--reason", "Add the empty-list requirement (FR-004)", "--author", "Dev Agent", "--status", "in_review"], {
    shows: new RegExp(`version 1 -> 2[\\s\\S]*Kept as history: ${specApprovalV1.id}`)
  });
  const specApprovalV2 = createArtifact("APPROVAL", "Approve JSON export specification v2", [`artifact_id=${spec.id}`]);
  humanDecides("Priya Shah", specApprovalV2.id, "approved", "Empty-list behaviour covered. Approved.");
  codesdlc(["validate"], { shows: /codesdlc validation passed/ });

  step("Plan the implementation", "The plan belongs to the specification and needs its own approval.");
  const plan = createArtifact("PLAN", "Implement JSON customer export", [`change_request=${jsonExport.id}`, `specification=${spec.id}`]);
  edit("Agent", plan.path, "describes the approach", replaceBody(`
# ${plan.id}: Implement JSON customer export

## Approach

Add a JSON writer beside the CSV writer in the export module and reuse the existing streaming endpoint and permission check.

## Risks

Large lists: covered by streaming (${pdrId}).
`));
  const planApproval = createArtifact("APPROVAL", "Approve JSON export plan", [`artifact_id=${plan.id}`]);
  humanDecides("Sam Okafor", planApproval.id, "approved", "Approach approved.");

  step("Write the test plan", "Tests are planned before coding and map back to requirements.");
  const testPlan = createArtifact("TEST-PLAN", "Verify JSON customer export", [`specification=${spec.id}`, `change_request=${jsonExport.id}`, `plan=${plan.id}`]);
  edit("Agent", testPlan.path, "maps requirements to test cases", replaceBody(`
# ${testPlan.id}: Verify JSON customer export

| Requirement | Test case | Type |
|---|---|---|
| FR-001, AC-001 | TC-001 | Integration |
| FR-002 | TC-002 | Unit |
| FR-004 | TC-003 | Unit |
| AC-002 | TC-004 | Security |
`));
  codesdlc(["set-status", testPlan.id, "in_review"]);

  step("Governance: readiness blocks coding", "The agent breaks the plan into a task and starts it before the test plan is approved.");
  const task = createArtifact("TASK", "Add JSON writer and download action", [`specification=${spec.id}`, `plan=${plan.id}`, `change_request=${jsonExport.id}`]);
  codesdlc(["set-status", task.id, "in_progress"]);
  codesdlc(["status"], { fails: true, shows: new RegExp(`requires an approved test plan for ${spec.id} before TASK ${task.id} starts`) });
  const testPlanApproval = createArtifact("APPROVAL", "Approve JSON export test plan", [`artifact_id=${testPlan.id}`]);
  humanDecides("Sam Okafor", testPlanApproval.id, "approved", "Coverage approved.");
  codesdlc(["status"], { shows: /no blocking gate issues/ });

  step("Record out-of-scope ideas in the agent backlog", "While coding, the agent notices customers might want XML too. It records the idea instead of building it.");
  const backlog = createArtifact("AB", "Offer an XML export", [`source_change_request=${jsonExport.id}`]);
  codesdlc(["list", "--type", "AB"], { shows: new RegExp(backlog.id) });

  step("Finish the work and review it", "A review is an assessment, separate from approval. Ideally a different agent session does it.");
  codesdlc(["set-status", task.id, "completed"]);
  const review = createArtifact("REVIEW", "Review of JSON customer export", [`change_request=${jsonExport.id}`, `specification=${spec.id}`, `plan=${plan.id}`], ["--review-type", "code"]);
  edit("Review agent", review.path, "records findings from a separate session", (content) =>
    replaceBody(`
# ${review.id}: Review of JSON customer export

Reviewed ${task.id} against ${spec.id} version 2. No blocking findings; streaming and permission checks are reused.
`)(setFields({ reviewer: "Review agent (separate session)" })(content))
  );
  codesdlc(["set-status", review.id, "completed"]);

  step("Governance: a change cannot close early", "The agent tries to close the change request now. Validation lists what is still missing.");
  codesdlc(["set-status", jsonExport.id, "closed", "--resolution", "completed"]);
  codesdlc(["validate"], {
    fails: true,
    shows: [/requires an approved human_validation approval/, /requires a final implementation report/]
  });
  codesdlc(["set-status", jsonExport.id, "in_progress"]);

  step("Report and human validation", "The report summarizes what shipped. The product owner validates the result against the acceptance criteria.");
  const report = createArtifact("REPORT", "JSON customer export delivery report", [`related_artifacts=${jsonExport.id}`, `change_request=${jsonExport.id}`, `specification=${spec.id}`]);
  edit("Agent", report.path, "summarizes delivery with test evidence", replaceBody(`
# ${report.id}: JSON customer export

Delivered ${spec.id} version 2 through ${task.id}. Tests TC-001 to TC-004 passed. Review ${review.id} found no blocking issues.
Deferred: ${backlog.id} (XML export).
`));
  codesdlc(["set-status", report.id, "final"]);
  const validation = createArtifact("APPROVAL", "Validate JSON customer export", [`artifact_id=${jsonExport.id}`], ["--stage", "human_validation"]);
  humanDecides("Priya Shah", validation.id, "approved", "Downloaded a JSON export; matches the acceptance criteria.");
  codesdlc(["set-status", jsonExport.id, "closed", "--resolution", "completed"]);
  codesdlc(["validate"], { shows: /codesdlc validation passed/ });

  step("See the whole change", "Everything is linked: request, decisions, spec, plan, test plan, task, review, approvals, report, and backlog.");
  codesdlc(["show", jsonExport.id, "--related"], { shows: [new RegExp(spec.id), new RegExp(report.id), new RegExp(validation.id)] });

  // ---------------------------------------------------------------------------
  part("Part 4. Right-size the process", "Not every change needs the full process, and some need more.");

  step("A typo fix on the lighter `trivial` profile", "The agent may recommend a weaker profile, but only a recorded human approval makes it count.");
  const typo = newChangeRequest("Fix typo on export button", "Priya Shah (product owner)", "bug", "The export button says \"Downlaod\".");
  edit("Agent", typo.path, "recommends the trivial profile", setFields({ workflow_profile: "trivial" }));
  codesdlc(["validate"], { fails: true, shows: new RegExp(`${typo.id} requests the weaker trivial profile`) });
  const profileApproval = createArtifact("APPROVAL", "Use the trivial profile for the typo fix", [`artifact_id=${typo.id}`], ["--stage", "workflow_profile"]);
  humanDecides("Sam Okafor", profileApproval.id, "approved", "A one-word UI text fix; trivial is fine.");
  codesdlc(["validate"], { shows: /codesdlc validation passed/ });

  step("Close the trivial change with just a report", "The trivial profile needs no spec, plan, test plan, or review: only the final report.");
  const typoReport = createArtifact("REPORT", "Typo fix report", [`related_artifacts=${typo.id}`, `change_request=${typo.id}`]);
  codesdlc(["set-status", typoReport.id, "final"]);
  codesdlc(["set-status", typo.id, "closed", "--resolution", "completed"]);
  codesdlc(["validate"], { shows: /codesdlc validation passed/ });

  step("Reject a request", "Closing with resolution `rejected` records that nothing was delivered, so no delivery evidence is required.");
  const pdf = newChangeRequest("Export customers as PDF", "Sales team", "feature", "Add a PDF export of the customer list.");
  codesdlc(["set-status", pdf.id, "closed", "--resolution", "rejected"], { shows: /resolution: rejected/ });
  codesdlc(["validate"], { shows: /codesdlc validation passed/ });

  step("A stricter `high_impact` profile needs no approval", "Choosing more rigor is always allowed.");
  const timeout = newChangeRequest("Shorten login session timeout", "Security team", "security", "Reduce the idle session timeout from 8 hours to 30 minutes.");
  edit("Agent", timeout.path, "selects the high_impact profile", setFields({ workflow_profile: "high_impact" }));
  codesdlc(["validate"], { shows: /codesdlc validation passed/, hides: /requests the weaker/ });

  // ---------------------------------------------------------------------------
  part("Part 5. Validation catches mistakes", "Each mistake below is made on purpose, caught, and then undone.");

  step("A broken link", "A task points at a plan that does not exist.");
  const taskContent = readFileSync(pathOf(task.path), "utf8");
  edit("Agent", task.path, `changes plan to PLAN-9999`, (content) => content.replace(`plan: ${plan.id}`, "plan: PLAN-9999"));
  codesdlc(["validate"], { fails: true, shows: /PLAN-9999 does not match an existing artifact/ });
  writeFileSync(pathOf(task.path), taskContent);

  step("An approved spec changed without new approval", "Approval covers version 2 only. Editing it into version 3 needs a new approval.");
  const specContent = readFileSync(pathOf(spec.path), "utf8");
  edit("Agent", spec.path, "makes a material change and bumps the version to 3", (content) => content.replace(/^version: 2$/m, "version: 3"));
  codesdlc(["validate"], { fails: true, shows: new RegExp(`requires an approved specification approval for ${spec.id} version 3`) });
  writeFileSync(pathOf(spec.path), specContent);

  step("An agent tries to record an approval", "record-approval only runs in an interactive terminal, so scripts and agents are refused.");
  const loginSpec = createArtifact("SPEC", "Shorter login sessions", [`change_request=${timeout.id}`]);
  codesdlc(["set-status", loginSpec.id, "in_review"]);
  const pendingDraft = createArtifact("APPROVAL", "Approve shorter login sessions", [`artifact_id=${loginSpec.id}`]);
  codesdlc(["record-approval", pendingDraft.id, "--decision", "approved"], { fails: true, shows: /only runs in an interactive terminal/ });

  step("An approval is requested only once", "Asking again for a version that is already approved, or already has a request waiting, is refused.");
  for (const [target, reason] of [[spec, /is already approved for specification/], [loginSpec, new RegExp(`${pendingDraft.id} already asks for the specification approval`)]]) {
    codesdlc(["create-artifact", "--type", "APPROVAL", "--title", "Ask again", "--reference", `artifact_id=${target.id}`], { fails: true, shows: reason });
  }

  step("A stale approval request", "The pending request names version 1. bump-version refuses to move past it; a hand edit makes the request stale.");
  codesdlc(["bump-version", loginSpec.id, "--reason", "Another change"], { fails: true, shows: new RegExp(`${pendingDraft.id} is a pending approval request for version 1`) });
  const loginSpecContent = readFileSync(pathOf(loginSpec.path), "utf8");
  edit("Agent", loginSpec.path, "bumps the version to 2 by hand anyway", (content) => content.replace(/^version: 1$/m, "version: 2"));
  codesdlc(["validate"], { fails: true, shows: new RegExp(`Pending approval request for version 1 of ${loginSpec.id} is stale`) });
  writeFileSync(pathOf(loginSpec.path), loginSpecContent);

  // ---------------------------------------------------------------------------
  part("Part 6. Wrap up");

  step("Rebuild the catalog", "A generated index of every artifact and link, for tools and the future web UI. Always rebuildable from the files.");
  codesdlc(["catalog", "rebuild"], { shows: /Rebuilt catalog with \d+ artifacts/ });

  step("Final check", "The project is valid and nothing is blocked.");
  codesdlc(["validate"], { shows: /codesdlc validation passed/ });
  codesdlc(["status"], { shows: /no blocking gate issues/ });

  print(`\n${"=".repeat(78)}`);
  print(`Demo complete: ${stepNumber} steps.`);
  print(`Explore the result: cd ${project}`);
  print(`Try \`codesdlc list --type CR\`, browse sdlc/, or open the files in your editor.`);
  return { directory: project, steps: stepNumber };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runDemo({ directory: process.argv[2] }).catch((error) => {
    console.error(`\nDemo failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
