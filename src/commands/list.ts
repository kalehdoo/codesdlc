import { Command } from "commander";
import { resolve } from "node:path";
import { loadProjectCatalog } from "../core/project.js";
import { filterArtifacts } from "../core/queries.js";

export function registerListCommand(program: Command): void {
  program
    .command("list")
    .description("List project artifacts")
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
        console.log("ID             STATUS             VERSION  TITLE");
        for (const item of items) {
          console.log(`${item.id.padEnd(14)} ${item.status.padEnd(18)} ${String(item.version).padEnd(8)} ${item.title}`);
          console.log(`  ${item.path}`);
        }
      } catch (error) {
        console.error(`\nUnable to list artifacts: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
      }
    });
}
