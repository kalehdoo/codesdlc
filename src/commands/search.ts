import { Command } from "commander";
import { resolve } from "node:path";
import { artifactName } from "../core/catalog.js";
import { loadProjectCatalog } from "../core/project.js";
import { searchArtifacts } from "../core/queries.js";

export function registerSearchCommand(program: Command): void {
  program
    .command("search <query>")
    .description("Search artifact metadata and contents, newest first")
    .option("-d, --directory <path>", "Project directory", process.cwd())
    .option("-t, --type <type>", "Limit results to an artifact type or ID prefix")
    .option("-s, --status <status>", "Limit results to an exact artifact status")
    .action((query: string, options: { directory: string; type?: string; status?: string }) => {
      const projectDirectory = resolve(options.directory);
      try {
        const { catalog } = loadProjectCatalog(projectDirectory, { validate: true });
        const matches = searchArtifacts(projectDirectory, catalog, query, { type: options.type, status: options.status });

        console.log(`\nSearch results (${matches.length})\n`);
        if (matches.length === 0) {
          console.log("No matching artifacts found.");
          return;
        }
        for (const item of matches.reverse()) {
          console.log(artifactName(item));
          console.log(`  ${item.id} | ${item.status} | v${item.version} | ${item.path}`);
        }
      } catch (error) {
        console.error(`\nUnable to search artifacts: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
      }
    });
}
