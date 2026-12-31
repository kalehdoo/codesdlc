import { Command } from "commander";
import { resolve } from "node:path";
import { validateProject } from "../core/validation/project.js";

export function registerArtifactValidationCommand(program: Command): void {
  program
    .command("validate-artifacts")
    .description("Validate codesdlc artifacts and registry indexes")
    .option("-d, --directory <path>", "Project directory", process.cwd())
    .action((options: { directory: string }) => {
      const projectDirectory = resolve(options.directory);

      console.log("\ncodesdlc artifact validation\n");
      console.log(`Project: ${projectDirectory}`);

      const result = validateProject(projectDirectory);
      const issues = [
        ...result.configIssues.map((issue) => ({ file: issue.path, message: issue.message })),
        ...result.artifacts.issues
      ];

      console.log(`Artifacts checked: ${result.artifacts.checked}`);
      if (issues.length === 0) {
        console.log("\nAll artifacts are valid.");
        return;
      }
      console.error(`\nFound ${issues.length} issue(s):\n`);
      for (const issue of issues) console.error(`- ${issue.file}: ${issue.message}`);
      console.error("\nArtifact validation failed.");
      process.exitCode = 1;
    });
}
