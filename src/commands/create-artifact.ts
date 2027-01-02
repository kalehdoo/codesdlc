import { Command } from "commander";
import { resolve } from "node:path";
import { createArtifact } from "../core/artifacts/create.js";

export function registerCreateArtifactCommand(program: Command): void {
  program
    .command("create-artifact")
    .description("Create an artifact draft from its project template")
    .requiredOption("--type <type>", "Artifact type or prefix (for example specification or SPEC)")
    .requiredOption("--title <title>", "Artifact title")
    .option("--reference <field=ID>", "Required parent reference; repeat for multiple fields", (value: string, previous: string[]) => [...previous, value], [])
    .option("--stage <stage>", "APPROVAL only: approval stage (required for a change request: workflow_profile or human_validation)")
    .option("--review-type <type>", "REVIEW only, and required for it: code or specification")
    .option("-d, --directory <path>", "Project directory", process.cwd())
    .action((options: { type: string; title: string; reference: string[]; stage?: string; reviewType?: string; directory: string }) => {
      try {
        const created = createArtifact(resolve(options.directory), {
          type: options.type,
          title: options.title,
          references: options.reference,
          stage: options.stage,
          reviewType: options.reviewType
        });
        console.log(`\nCreated ${created.id}: ${created.filePath}`);
        console.log("This is a draft scaffold. Complete its template sections and run codesdlc validate before relying on it.");
      } catch (error) {
        console.error(`\nArtifact creation failed: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
      }
    });
}
