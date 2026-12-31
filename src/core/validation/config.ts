import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";

import { getFrameworkRoot } from "../paths.js";
import {
  LEGACY_CONFIG_PATH,
  readProjectConfig,
  resolveSelectedProjectPath,
  validateProjectConfigPaths
} from "../config.js";

export interface ValidationIssue {
  path: string;
  message: string;
}

export interface ConfigValidationResult {
  valid: boolean;
  configPath: string;
  issues: ValidationIssue[];
}

/**
 * codesdlc 0.1.0 wrote `skills.source: nodeweave` to the legacy config. Read it
 * as the current name there, so those projects stay valid. The file and the
 * parsed config are left unchanged.
 */
function withCurrentSkillsSource(config: unknown): unknown {
  const skills = (config as { skills?: { source?: unknown } } | null)?.skills;
  if (skills?.source !== "nodeweave") return config;
  return { ...(config as object), skills: { ...skills, source: "codesdlc" } };
}

export function validateConfig(
  configFile: string,
  projectDirectory: string
): ConfigValidationResult {
  const configPath = resolve(configFile);
  const schemaPath = resolve(
    getFrameworkRoot(),
    "schemas/codesdlc.schema.json"
  );

  const issues: ValidationIssue[] = [];

  let config: unknown;
  let schema: object;

  try {
    resolveSelectedProjectPath(projectDirectory, configPath);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      valid: false,
      configPath,
      issues: [{ path: configPath, message }]
    };
  }

  try {
    config = readProjectConfig(configPath);
    if (configPath === resolve(projectDirectory, LEGACY_CONFIG_PATH)) {
      config = withCurrentSkillsSource(config);
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error);

    return {
      valid: false,
      configPath,
      issues: [
        {
          path: configPath,
          message: `Unable to read or parse YAML: ${message}`
        }
      ]
    };
  }

  try {
    schema = JSON.parse(readFileSync(schemaPath, "utf8")) as object;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error);

    return {
      valid: false,
      configPath,
      issues: [
        {
          path: schemaPath,
          message: `Unable to load JSON Schema: ${message}`
        }
      ]
    };
  }

  const ajv = new Ajv2020({
  allErrors: true,
  strict: false
});


  try {
    const validate = ajv.compile(schema);
    const schemaValid = validate(config);

    if (!schemaValid && validate.errors) {
      for (const error of validate.errors) {
        issues.push({
          path: error.instancePath || "/",
          message: `${error.message ?? "Invalid value"}${
            error.params
              ? ` (${JSON.stringify(error.params)})`
              : ""
          }`
        });
      }
    }

    if (schemaValid) {
      issues.push(...validateProjectConfigPaths(projectDirectory, config));
    }

    return {
      valid: Boolean(schemaValid) && issues.length === 0,
      configPath,
      issues
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error);

    return {
      valid: false,
      configPath,
      issues: [
        {
          path: schemaPath,
          message: `Schema validation could not run: ${message}`
        }
      ]
    };
  }
}
