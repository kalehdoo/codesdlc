import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { getFrameworkRoot } from "../utils/paths.js";

/** Profiles from weakest to strictest. */
export const WORKFLOW_PROFILES = ["trivial", "standard", "high_impact"] as const;
export type WorkflowProfileName = (typeof WORKFLOW_PROFILES)[number];

export const DEFAULT_WORKFLOW_PROFILE: WorkflowProfileName = "standard";

/** Stage name -> requirement name -> enabled. Only boolean requirements are kept. */
export type WorkflowStages = Record<string, Record<string, boolean>>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isWorkflowProfileName(value: unknown): value is WorkflowProfileName {
  return typeof value === "string" && (WORKFLOW_PROFILES as readonly string[]).includes(value);
}

/** Negative when `a` is weaker than `b`, zero when equal, positive when stricter. */
export function compareWorkflowProfiles(a: WorkflowProfileName, b: WorkflowProfileName): number {
  return WORKFLOW_PROFILES.indexOf(a) - WORKFLOW_PROFILES.indexOf(b);
}

function booleanStages(value: unknown): WorkflowStages {
  const stages: WorkflowStages = {};
  if (!isRecord(value)) return stages;
  for (const [stage, settings] of Object.entries(value)) {
    if (!isRecord(settings)) continue;
    const requirements: Record<string, boolean> = {};
    for (const [key, enabled] of Object.entries(settings)) {
      if (typeof enabled === "boolean") requirements[key] = enabled;
    }
    stages[stage] = requirements;
  }
  return stages;
}

let cachedProfiles: Record<WorkflowProfileName, WorkflowStages> | undefined;

/**
 * Profile definitions always come from the installed codesdlc package so a
 * project cannot weaken them by editing a local copy.
 */
export function loadWorkflowProfiles(): Record<WorkflowProfileName, WorkflowStages> {
  if (cachedProfiles) return cachedProfiles;

  const policyPath = join(getFrameworkRoot(), "policies", "workflow-profiles.yml");
  const policy = parse(readFileSync(policyPath, "utf8")) as unknown;
  if (!isRecord(policy) || !isRecord(policy.profiles)) {
    throw new Error(`Invalid workflow profile policy at ${policyPath}: expected a profiles map.`);
  }

  const profiles = {} as Record<WorkflowProfileName, WorkflowStages>;
  for (const name of WORKFLOW_PROFILES) {
    const profile = policy.profiles[name];
    if (!isRecord(profile) || !isRecord(profile.stages)) {
      throw new Error(`Invalid workflow profile policy at ${policyPath}: profile ${name} has no stages.`);
    }
    profiles[name] = booleanStages(profile.stages);
  }

  cachedProfiles = profiles;
  return profiles;
}

/**
 * Combine a profile with the project's own `workflow` stage settings. A
 * requirement applies when either the profile or the project enables it, so
 * project settings can make a profile stricter but never weaker.
 */
export function effectiveWorkflowStages(
  profile: WorkflowProfileName,
  projectWorkflow: unknown
): WorkflowStages {
  const merged: WorkflowStages = {};
  const sources = [loadWorkflowProfiles()[profile], booleanStages(projectWorkflow)];
  for (const source of sources) {
    for (const [stage, requirements] of Object.entries(source)) {
      const target = (merged[stage] ??= {});
      for (const [key, enabled] of Object.entries(requirements)) {
        target[key] = target[key] === true || enabled;
      }
    }
  }
  return merged;
}

export function stageRequires(stages: WorkflowStages, stage: string, requirement: string): boolean {
  return stages[stage]?.[requirement] === true;
}
