import { existsSync } from "node:fs";
import { findProjectConfigPath, readProjectConfig } from "../config.js";
import { validateArtifacts, type ArtifactValidationResult } from "./artifacts.js";
import { validateConfig, type ValidationIssue } from "./config.js";

export interface ProjectValidationResult {
  configPath: string;
  configFound: boolean;
  /** Schema and path problems in the configuration. */
  configIssues: ValidationIssue[];
  /** The configuration, read only when it is valid; artifacts are otherwise checked with defaults. */
  config: unknown;
  artifacts: ArtifactValidationResult;
}

/**
 * Validate a project's configuration and then its artifacts, registry
 * indexes, relationships, approvals, and workflow gates. Artifacts are
 * checked with the configuration only when it is valid.
 */
export function validateProject(projectDirectory: string, configPath = findProjectConfigPath(projectDirectory)): ProjectValidationResult {
  const configFound = existsSync(configPath);
  const configIssues = configFound ? validateConfig(configPath, projectDirectory).issues : [];
  const config = configFound && configIssues.length === 0 ? readProjectConfig(configPath) : undefined;
  return { configPath, configFound, configIssues, config, artifacts: validateArtifacts(projectDirectory, config) };
}
