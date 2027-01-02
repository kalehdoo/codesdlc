import { Command } from "commander";
import { resolve } from "node:path";
import { loadProjectCatalog } from "../core/project.js";
import { describeChange, findArtifact, summarizeStatus, type ChangeStage } from "../core/queries.js";
import { artifactName, type ArtifactCatalogItem } from "../core/catalog.js";

const STAGE_LABELS: Record<ChangeStage["stage"], string> = {
  specification: "Specification",
  implementation_plan: "Implementation plan",
  task_generation: "Tasks",
  test_plan: "Test plan",
  code_review: "Review",
  human_validation: "Human validation",
  implementation_report: "Report"
};
const STATE_LABELS: Record<ChangeStage["state"], string> = {
  done: "done",
  unfinished: "unfinished",
  missing: "not started",
  optional: "not required"
};

function printChangeStatus(catalog: ArtifactCatalogItem[], config: unknown, id: string): void {
  const changeRequest = findArtifact(catalog, id);
  if (changeRequest.prefix !== "CR") {
    throw new Error(`${id} is a ${changeRequest.type}; status takes a change request. Use codesdlc show ${id} --related instead.`);
  }
  const change = describeChange(catalog, config, changeRequest);
  console.log(`\n${artifactName(changeRequest)} (${changeRequest.id})`);
  console.log(`Status: ${changeRequest.status}${changeRequest.resolution ? ` (${changeRequest.resolution})` : ""}${change.profile ? `, ${change.profile} workflow` : ""}\n`);
  for (const { stage, state, artifacts, missing, issues } of change.stages) {
    const lines = artifacts.map((item) => `${item.title}  ${item.id} (${item.status})`);
    console.log(`${STAGE_LABELS[stage].padEnd(21)}${STATE_LABELS[state].padEnd(14)}${lines[0] ?? ""}`.trimEnd());
    for (const line of lines.slice(1)) console.log(`${"".padEnd(35)}${line}`);
    for (const requirement of missing) console.log(`  - Needs ${requirement}.`);
    for (const issue of issues) console.log(`  - ${issue.message}`);
  }
  for (const issue of change.issues) console.log(`\nProblem: ${issue.message}`);

  if (!change.applies) {
    console.log(change.profile ? "\nNothing more is required." : "\nThe project has no workflow configuration, so nothing is required.");
  } else if (change.remaining > 0) {
    console.log(`\n${change.remaining} ${change.remaining === 1 ? "thing" : "things"} left before this change can be closed as completed.`);
  } else {
    console.log(changeRequest.status === "closed" ? "\nComplete." : "\nEvery workflow check is met.");
  }
  if (change.requiredApprovals.length > 0) {
    console.log("\nNeeds your approval:");
    for (const { target, command } of change.requiredApprovals) {
      console.log(`  ${artifactName(target)} (${target.id}, version ${target.version})\n    ${command}`);
    }
  }
  if (change.nextStep) {
    console.log(`\nNext step: ${change.nextStep.text}`);
    const { skill, command, commandLabel, commandNote } = change.nextStep;
    if (skill) console.log(`\nAsk your agent:\n  ${skill.prompt}`);
    if (command) console.log(`\n${commandLabel}:\n  ${command}\n  ${commandNote}`);
  }
  // Unfinished work is normal; only broken workflow rules count as a failure.
  if (change.issues.length > 0 || change.stages.some(({ issues }) => issues.length > 0)) process.exitCode = 1;
}

export function registerStatusCommand(program: Command): void {
  program
    .command("status")
    .description("Show where a change request stands and its next step, or summarize the whole project")
    .argument("[change-request]", "Change request to report on, for example CR-7K3F9Q")
    .option("-d, --directory <path>", "Project directory", process.cwd())
    .option("-t, --type <type>", "Limit the summary to an artifact type or ID prefix")
    .action((id: string | undefined, options: { directory: string; type?: string }) => {
      try {
        if (id && options.type) throw new Error("--type applies to the project summary; leave it out when naming a change request.");
        const { project, catalog } = loadProjectCatalog(resolve(options.directory), { validate: true });
        if (id) {
          printChangeStatus(catalog, project.config, id);
          return;
        }
        const summary = summarizeStatus(catalog, project.config, { type: options.type });

        console.log(`\nArtifact status (${summary.total} total)\n`);
        if (summary.counts.length === 0) {
          console.log("No artifacts found.");
          return;
        }
        for (const { status, count } of summary.counts) console.log(`${status.padEnd(20)} ${count}`);
        if (summary.gateIssues.length === 0) {
          console.log("\nWorkflow readiness: no blocking gate issues.");
        } else {
          console.log(`\nWorkflow readiness: blocked (${summary.gateIssues.length} issue(s)).`);
          for (const issue of summary.gateIssues) console.log(`- ${issue.file}: ${issue.message}`);
          process.exitCode = 1;
        }
      } catch (error) {
        console.error(`\nUnable to summarize artifact status: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
      }
    });
}
