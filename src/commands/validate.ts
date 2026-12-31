import { Command } from "commander";
import { resolve } from "node:path";
import { findProjectConfigPath } from "../core/config.js";
import { validateProject } from "../core/validation/project.js";

interface ValidateOptions {
  config: string;
  directory: string;
}

export function registerValidateCommand(program: Command): void {
  program
    .command("validate")
    .description("Validate codesdlc configuration and artifacts")
    .option("-c, --config <path>", "Path to codesdlc YAML configuration", "sdlc/config/codesdlc.yml")
    .option("-d, --directory <path>", "Project directory", process.cwd())
    .action((options: ValidateOptions) => {
      const projectDirectory = resolve(options.directory);
      const configPath = options.config === "sdlc/config/codesdlc.yml"
        ? findProjectConfigPath(projectDirectory)
        : resolve(projectDirectory, options.config);

      console.log("\ncodesdlc validation\n");
      console.log(`Project: ${projectDirectory}`);

      const result = validateProject(projectDirectory, configPath);
      let failed = false;

      console.log("\n1. Configuration validation");
      if (!result.configFound) {
        console.error(`Configuration file not found: ${configPath}`);
        failed = true;
      } else if (result.configIssues.length === 0) {
        console.log("Configuration is valid.");
      } else {
        failed = true;
        for (const issue of result.configIssues) console.error(`- ${issue.path}: ${issue.message}`);
      }

      console.log("\n2. Artifact validation");
      console.log(`Artifacts checked: ${result.artifacts.checked}`);
      if (result.artifacts.valid) {
        console.log("Artifacts and registry indexes are valid.");
      } else {
        failed = true;
        for (const issue of result.artifacts.issues) console.error(`- ${issue.file}: ${issue.message}`);
      }

      if (failed) {
        console.error("\ncodesdlc validation failed.");
        process.exitCode = 1;
      } else {
        console.log("\ncodesdlc validation passed.");
      }
    });
}
