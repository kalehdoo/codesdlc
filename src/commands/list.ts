import { Command } from "commander";
import { resolve } from "node:path";
import { artifactName } from "../core/catalog.js";
import { loadProjectCatalog } from "../core/project.js";
import { filterArtifacts } from "../core/queries.js";

export function registerListCommand(program: Command): void {
  program
    .command("list")
    .description("List project artifacts, newest first")
    .option("-d, --directory <path>", "Project directory", process.cwd())
    .option("-t, --type <type>", "Filter by artifact type or ID prefix")
    .option("-s, --status <status>", "Filter by exact artifact status")
    .action((options: { directory: string; type?: string; status?: string }) => {
      try {
        const { catalog } = loadProjectCatalog(resolve(options.directory), { validate: true });
        const items = filterArtifacts(catalog, { type: options.type, status: options.status });

        console.log(`\nArtifacts (${items.length})\n`);
        if (items.length === 0) {
          console.log("No artifacts found.");
          return;
        }
        for (const item of items.reverse()) {
          console.log(artifactName(item));
          console.log(`  ${item.id} | ${item.status} | v${item.version} | ${item.path}`);
        }
      } catch (error) {
        console.error(`\nUnable to list artifacts: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
      }
    });
}
