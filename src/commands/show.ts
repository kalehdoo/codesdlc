import { Command } from "commander";
import { resolve } from "node:path";
import { readArtifactFile } from "../core/artifacts/read.js";
import { artifactName } from "../core/catalog.js";
import { loadProjectCatalog } from "../core/project.js";
import { findArtifact, getArtifactRelationships } from "../core/queries.js";

export function registerShowCommand(program: Command): void {
  program
    .command("show <id>")
    .description("Display an artifact by its ID, or the start of it")
    .option("-d, --directory <path>", "Project directory", process.cwd())
    .option("--related", "Show artifacts that this artifact references and artifacts that reference it")
    .action((id: string, options: { directory: string; related?: boolean }) => {
      const projectDirectory = resolve(options.directory);
      try {
        const { catalog } = loadProjectCatalog(projectDirectory, { validate: true });
        const artifact = findArtifact(catalog, id);
        console.log(`\n${artifactName(artifact)} (${artifact.id})`);
        console.log(`Type: ${artifact.type} | Status: ${artifact.status} | Version: ${artifact.version}`);
        console.log(`File: ${artifact.path}\n`);
        process.stdout.write(readArtifactFile(projectDirectory, artifact));
        if (options.related) {
          const { outgoing, incoming } = getArtifactRelationships(catalog, artifact);
          console.log("\nRelationships");
          console.log("Outgoing:");
          if (outgoing.length === 0) console.log("  None");
          for (const { reference, target } of outgoing) {
            console.log(`  ${reference.field}: ${target ? `${artifactName(target)} (${target.id})` : `${reference.id} — missing from catalog`}`);
          }
          console.log("Incoming:");
          if (incoming.length === 0) console.log("  None");
          for (const source of incoming) console.log(`  ${artifactName(source)} (${source.id}): ${source.path}`);
        }
      } catch (error) {
        console.error(`\nUnable to show artifact: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
      }
    });
}
