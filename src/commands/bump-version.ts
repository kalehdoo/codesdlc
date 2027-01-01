import { Command } from "commander";
import { resolve } from "node:path";
import { bumpArtifactVersion } from "../core/artifacts/version.js";

export function registerBumpVersionCommand(program: Command): void {
  program
    .command("bump-version")
    .description("Start a new version of a specification, plan, or test plan after a material change")
    .argument("<id>", "Artifact ID, for example SPEC-4M8T2X")
    .requiredOption("--reason <text>", "What changed and why; recorded in the version history")
    .option("--author <name>", "Who made the change; recorded in the version history")
    .option("--status <status>", "Status of the new version: draft or in_review", "draft")
    .option("-d, --directory <path>", "Project directory", process.cwd())
    .action((id: string, options: { reason: string; author?: string; status: string; directory: string }) => {
      try {
        const bump = bumpArtifactVersion(resolve(options.directory), {
          id,
          reason: options.reason,
          author: options.author,
          status: options.status
        });
        console.log(`\n${bump.id}: version ${bump.fromVersion} -> ${bump.toVersion}, status ${bump.fromStatus} -> ${bump.toStatus}: ${bump.path}`);
        if (bump.historySectionAdded) console.log("Added a Version history section, which the artifact did not have.");
        for (const approval of bump.previousApprovals) {
          console.log(`Kept as history: ${approval.id} (${approval.decision}, version ${approval.version}).`);
        }
        console.log(
          `Version ${bump.toVersion} is not approved. When it is ready, request a decision with ` +
          `codesdlc create-artifact --type APPROVAL --title "Approve ${bump.id} version ${bump.toVersion}" --reference artifact_id=${bump.id}.`
        );
      } catch (error) {
        console.error(`\nVersion not changed: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
      }
    });
}
