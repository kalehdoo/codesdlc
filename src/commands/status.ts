import { Command } from "commander";
import { resolve } from "node:path";
import { loadProjectCatalog } from "../core/project.js";
import { summarizeStatus } from "../core/queries.js";

export function registerStatusCommand(program: Command): void {
  program
    .command("status")
    .description("Summarize artifact workflow status")
    .option("-d, --directory <path>", "Project directory", process.cwd())
    .option("-t, --type <type>", "Limit the summary to an artifact type or ID prefix")
    .action((options: { directory: string; type?: string }) => {
      try {
        const { project, catalog } = loadProjectCatalog(resolve(options.directory), { validate: true });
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
