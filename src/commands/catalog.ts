import { Command } from "commander";
import { resolve } from "node:path";
import { rebuildCatalogFile } from "../core/catalog-file.js";

export function registerCatalogCommand(program: Command): void {
  const catalog = program.command("catalog").description("Manage the generated artifact catalog");
  catalog
    .command("rebuild")
    .description("Rebuild the YAML artifact catalog from project artifacts")
    .option("-d, --directory <path>", "Project directory", process.cwd())
    .action((options: { directory: string }) => {
      const projectDirectory = resolve(options.directory);
      try {
        const result = rebuildCatalogFile(projectDirectory);
        console.log(`Rebuilt catalog with ${result.artifactCount} artifacts: ${resolve(projectDirectory, result.path)}`);
      } catch (error) {
        console.error(`\nCatalog rebuild failed: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
      }
    });
}
