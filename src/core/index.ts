/**
 * The codesdlc core API: the project services the CLI is built on, for other
 * interfaces such as the planned local web application. Every function takes
 * the project directory and works on the project's files, which remain the
 * source of truth. Nothing here prompts, prints, or exits.
 *
 * Recording a human approval decision is deliberately not exported: it is
 * available only through the interactive `codesdlc record-approval` command.
 */

// Project and configuration
export { loadProject, loadProjectCatalog, type LoadedProject, type LoadProjectOptions } from "./project.js";
export {
  DEFAULT_CONFIG_PATH,
  LEGACY_CONFIG_PATH,
  DEFAULT_ARTIFACT_TEMPLATE_DIRECTORY,
  findProjectConfigPath,
  readProjectConfig,
  legacyConfigWarning
} from "./config.js";

export { describeProjectFiles, type ProjectFileMapping } from "./project-files.js";
export { ProjectStore, type ProjectSnapshot } from "./project-store.js";

// Artifact types and locations
export { ARTIFACT_DEFINITIONS, ARTIFACT_TYPE_PREFIXES, type ArtifactDefinition } from "./artifact-definitions.js";
export { ARTIFACT_DIRECTORY_KEYS, resolveArtifactDirectory, resolveArtifactLocations, type ArtifactLocation } from "./artifact-locations.js";
export type { ArtifactReference } from "./relationships.js";

// Catalog and queries
export { artifactName, buildArtifactCatalog, type ArtifactCatalogItem } from "./catalog.js";
export { DEFAULT_CATALOG_PATH, rebuildCatalogFile } from "./catalog-file.js";
export {
  describeChange,
  describeChanges,
  filterArtifacts,
  findArtifact,
  getArtifactRelationships,
  recentArtifacts,
  searchArtifacts,
  summarizeStatus,
  summarizeWork,
  toWorkflowArtifacts,
  type ArtifactFilter,
  type ArtifactRelationships,
  type ChangeOverview,
  type ChangeStage,
  type StatusSummary,
  type WorkSummary
} from "./queries.js";
export type { NextStep, RequiredApproval } from "./next-step.js";
export { readArtifactFile } from "./artifacts/read.js";

// Creating and changing artifacts
export { createChangeRequest, type ChangeRequestInput, type CreatedChangeRequest } from "./change-requests/create.js";
export { createDecisionRecord, type DecisionRecordInput, type DecisionRecordType, type CreatedDecisionRecord } from "./decisions/create.js";
export { createArtifact, APPROVAL_STAGE_TARGETS, type CreateArtifactInput } from "./artifacts/create.js";
export { setArtifactStatus, type SetStatusInput, type StatusChange } from "./artifacts/status.js";
export { bumpArtifactVersion, VERSIONED_TYPES, NEW_VERSION_STATUSES, type BumpVersionInput, type VersionBump } from "./artifacts/version.js";
export { APPROVAL_DECISIONS, findPendingApproval, type ApprovalDecision, type PendingApproval } from "./approvals/record.js";

// Validation and workflow
export { validateProject, type ProjectValidationResult } from "./validation/project.js";
export { validateArtifacts, type ArtifactIssue, type ArtifactValidationResult } from "./validation/artifacts.js";
export { validateConfig, type ValidationIssue, type ConfigValidationResult } from "./validation/config.js";
export {
  evaluateChangeCompletion,
  validateWorkflowGates,
  CHANGE_REQUEST_RESOLUTIONS,
  type ChangeCompletion,
  type CompletionStage,
  type WorkflowArtifact,
  type WorkflowGateIssue
} from "./workflow-gates.js";
export {
  WORKFLOW_PROFILES,
  DEFAULT_WORKFLOW_PROFILE,
  loadWorkflowProfiles,
  effectiveWorkflowStages,
  type WorkflowProfileName,
  type WorkflowStages
} from "./workflow-profiles.js";

// Help
export { listSkills, WORKFLOW_GUIDE, type CommandHelp, type SkillHelp, type WorkflowStep } from "./help.js";

// Initialization
export { initializeProject, type InitOptions, type InitResult } from "./init/initialize.js";
export { detectProject, type ProjectDetection, type ProjectType } from "./init/detect.js";
export { AGENT_ADAPTERS, parseAgentList, type AgentAdapter, type AgentName } from "./init/adapters.js";
