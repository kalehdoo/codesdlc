import { Command } from "commander";
import { resolve } from "node:path";
import { setArtifactStatus } from "../core/artifacts/status.js";

export function registerSetStatusCommand(program: Command): void {
  program
    .command("set-status")
    .description("Change an artifact's status")
    .argument("<id>", "Artifact ID, for example TASK-C6R1VE")
    .argument("<status>", "New status, for example in_progress")
    .option("--resolution <resolution>", "When closing a change request: completed, rejected, deferred, or cancelled")
    .option("-d, --directory <path>", "Project directory", process.cwd())
    .action((id: string, status: string, options: { resolution?: string; directory: string }) => {
      try {
        const change = setArtifactStatus(resolve(options.directory), { id, status, resolution: options.resolution });
        const resolution = change.resolution ? ` (resolution: ${change.resolution})` : "";
        console.log(`\n${change.id}: ${change.from} -> ${change.to}${resolution}: ${change.path}`);
      } catch (error) {
        console.error(`\nStatus not changed: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
      }
    });
}
