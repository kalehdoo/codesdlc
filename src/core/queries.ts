import { readArtifactFile } from "./artifacts/read.js";
import type { ArtifactCatalogItem } from "./catalog.js";
import { timeOrder } from "./dates.js";
import type { ArtifactReference } from "./relationships.js";
import { listRequiredApprovals, suggestNextStep, type NextStep, type RequiredApproval } from "./next-step.js";
import {
  evaluateChangeCompletion,
  evaluateWorkflow,
  isCodeReview,
  validateWorkflowGates,
  type ChangeCompletion,
  type CompletionStage,
  type WorkflowArtifact,
  type WorkflowGateIssue
} from "./workflow-gates.js";

export interface ArtifactFilter {
  /** Artifact type (for example `specification`) or ID prefix (for example `SPEC`), case-insensitive. */
  type?: string;
  /** Exact status. */
  status?: string;
}

function matchesType(item: ArtifactCatalogItem, type: string | undefined): boolean {
  if (!type) return true;
  const normalized = type.toLocaleLowerCase();
  return item.prefix.toLocaleLowerCase() === normalized || item.type.toLocaleLowerCase() === normalized;
}

/** Catalog items matching a type and status filter. */
export function filterArtifacts(catalog: ArtifactCatalogItem[], filter: ArtifactFilter = {}): ArtifactCatalogItem[] {
  return catalog.filter((item) => matchesType(item, filter.type) && (!filter.status || item.status === filter.status));
}

/**
 * The one catalog item with this ID, or whose ID starts with it, ignoring case.
 * Throws when there is none, when the start fits several IDs, or when the ID is
 * used by more than one file. `label` names the artifact in messages.
 */
export function findArtifact(catalog: ArtifactCatalogItem[], id: string, label = "Artifact"): ArtifactCatalogItem {
  const wanted = id.trim().toUpperCase();
  let matches = catalog.filter((item) => item.id === wanted);
  if (matches.length === 0) {
    matches = catalog.filter((item) => item.id.startsWith(wanted) && wanted.length > item.prefix.length + 1);
    const found = [...new Set(matches.map((item) => item.id))];
    if (found.length > 1) throw new Error(`${label} ${id} could be ${found.join(", ")}. Type more of the ID.`);
  }
  if (matches.length === 0) throw new Error(`${label} ${id} was not found in the configured artifact directories.`);
  if (matches.length > 1) throw new Error(`${label} ID ${matches[0].id} is used by more than one file: ${matches.map((item) => item.path).join(", ")}.`);
  return matches[0];
}

export interface ArtifactRelationships {
  /** References this artifact makes, one per field and target, with the target when it exists. */
  outgoing: { reference: ArtifactReference; target?: ArtifactCatalogItem }[];
  /** Artifacts that reference this one. */
  incoming: ArtifactCatalogItem[];
}

/** Artifacts an artifact references, and artifacts that reference it. */
export function getArtifactRelationships(catalog: ArtifactCatalogItem[], artifact: ArtifactCatalogItem): ArtifactRelationships {
  const byId = new Map(catalog.map((item) => [item.id, item]));
  const unique = new Map(
    artifact.references
      .filter((reference) => reference.id !== artifact.id)
      .map((reference) => [`${reference.id}:${reference.field}`, reference])
  );
  return {
    outgoing: [...unique.values()].map((reference) => ({ reference, target: byId.get(reference.id) })),
    incoming: catalog.filter((item) => item.id !== artifact.id && item.references.some((reference) => reference.id === artifact.id))
  };
}

/** Artifacts whose metadata or file contents contain the query, case-insensitive. */
export function searchArtifacts(projectDirectory: string, catalog: ArtifactCatalogItem[], query: string, filter: ArtifactFilter = {}): ArtifactCatalogItem[] {
  const needle = query.toLocaleLowerCase();
  return filterArtifacts(catalog, filter).filter((item) => {
    const searchable = [item.id, item.type, item.title, item.status, item.path, ...item.references.map((reference) => reference.id)].join("\n");
    if (searchable.toLocaleLowerCase().includes(needle)) return true;
    return readArtifactFile(projectDirectory, item).toLocaleLowerCase().includes(needle);
  });
}

/** Catalog items in the shape the workflow gates evaluate. */
export function toWorkflowArtifacts(catalog: ArtifactCatalogItem[]): WorkflowArtifact[] {
  return catalog.map((item) => ({
    id: item.id,
    prefix: item.prefix,
    status: item.status,
    version: item.version,
    file: item.path,
    artifactId: item.artifactId,
    artifactVersion: item.artifactVersion,
    approvalStage: item.approvalStage,
    reviewType: item.reviewType,
    workflowProfile: item.workflowProfile,
    resolution: item.resolution,
    references: item.references
  }));
}

export interface ChangeStage extends CompletionStage {
  /**
   * `done`: required and complete. `unfinished`: something is missing or wrong.
   * `missing`: required, and nothing exists yet. `optional`: not required.
   */
  state: "done" | "unfinished" | "missing" | "optional";
  artifacts: ArtifactCatalogItem[];
  issues: WorkflowGateIssue[];
}

export interface ChangeOverview extends Pick<ChangeCompletion, "profile" | "applies"> {
  stages: ChangeStage[];
  /** Approvals of the stages' artifacts, for any version. `artifactId` names the approved artifact. */
  approvals: ArtifactCatalogItem[];
  /** The change's remaining artifacts, such as decisions, backlog items, and specification reviews. */
  other: ArtifactCatalogItem[];
  /** Gate issues on the change request itself. */
  issues: WorkflowGateIssue[];
  /** How many unmet requirements and gate issues are left. */
  remaining: number;
  /** Approvals a person can record now, other than one that `nextStep` already asks for. */
  requiredApprovals: RequiredApproval[];
  nextStep?: NextStep;
}

const STAGE_PREFIXES: Partial<Record<CompletionStage["stage"], string>> = {
  specification: "SPEC",
  implementation_plan: "PLAN",
  task_generation: "TASK",
  test_plan: "TEST-PLAN",
  implementation_report: "REPORT"
};

/** A change request's artifacts by lifecycle stage, and what it still needs before it can be closed as completed. */
export function describeChange(catalog: ArtifactCatalogItem[], projectConfig: unknown, changeRequest: ArtifactCatalogItem): ChangeOverview {
  return describeWith(catalog, projectConfig, changeRequest, evaluateWorkflow(toWorkflowArtifacts(catalog), projectConfig));
}

/** `describeChange` for every change request in the catalog. */
export function describeChanges(catalog: ArtifactCatalogItem[], projectConfig: unknown): { changeRequest: ArtifactCatalogItem; change: ChangeOverview }[] {
  const evaluation = evaluateWorkflow(toWorkflowArtifacts(catalog), projectConfig);
  return catalog.filter((item) => item.prefix === "CR")
    .map((changeRequest) => ({ changeRequest, change: describeWith(catalog, projectConfig, changeRequest, evaluation) }));
}

function describeWith(
  catalog: ArtifactCatalogItem[],
  projectConfig: unknown,
  changeRequest: ArtifactCatalogItem,
  evaluation: ReturnType<typeof evaluateWorkflow>
): ChangeOverview {
  const { artifacts } = evaluation;
  const target = artifacts[catalog.indexOf(changeRequest)];
  if (!target || changeRequest.prefix !== "CR") throw new Error(`${changeRequest.id} is not a change request in this catalog.`);

  const completion = evaluateChangeCompletion(target, artifacts, projectConfig, evaluation);
  const memberFiles = new Set(completion.members.map(({ file }) => file));
  const members = catalog.filter((item) => memberFiles.has(item.path));
  const placed = new Set<ArtifactCatalogItem>();

  const stages = completion.stages.map((stage): ChangeStage => {
    const own = members.filter((item) => {
      if (stage.stage === "human_validation") return item.approvalStage === stage.stage && item.artifactId === changeRequest.id;
      return stage.stage === "code_review" ? isCodeReview(item) : item.prefix === STAGE_PREFIXES[stage.stage];
    });
    own.forEach((item) => placed.add(item));
    const issues = completion.issues.filter(({ file }) => own.some((item) => item.path === file));
    const incomplete = stage.missing.length > 0 || issues.length > 0;
    const state = incomplete ? (own.length > 0 ? "unfinished" : "missing") : stage.required ? "done" : "optional";
    return { ...stage, state, artifacts: own, issues };
  });
  const stageIds = new Set(stages.flatMap((stage) => stage.artifacts.map(({ id }) => id)));
  const approvals = members.filter((item) => item.prefix === "APPROVAL" && !placed.has(item) && item.artifactId !== undefined && stageIds.has(item.artifactId));
  approvals.forEach((item) => placed.add(item));
  const issues = completion.issues.filter(({ file }) => file === changeRequest.path);
  const overview = {
    profile: completion.profile,
    applies: completion.applies,
    stages,
    approvals,
    other: members.filter((item) => !placed.has(item)),
    issues,
    remaining: stages.reduce((total, stage) => total + stage.missing.length + stage.issues.length, issues.length)
  };
  const nextStep = suggestNextStep(changeRequest, overview);
  const requiredApprovals = listRequiredApprovals(changeRequest, overview).filter(({ command }) => command !== nextStep?.command);
  return { ...overview, requiredApprovals, nextStep };
}

/**
 * The artifacts changed most recently, newest first, by the times recorded in
 * them. Artifacts from before 0.7.0 record whole days.
 */
export function recentArtifacts(catalog: ArtifactCatalogItem[], limit: number): ArtifactCatalogItem[] {
  const order = (item: ArtifactCatalogItem) => timeOrder(item.updatedAt ?? item.createdAt);
  return catalog.filter(order).sort((a, b) => order(b) - order(a) || a.id.localeCompare(b.id)).slice(0, limit);
}

export interface WorkSummary {
  /** Change requests not started yet. */
  open: ArtifactCatalogItem[];
  /** Change requests and tasks in progress, including tasks in review. */
  active: ArtifactCatalogItem[];
  /** Tasks marked blocked. Work held up by a workflow gate is in `StatusSummary.gateIssues`. */
  blocked: ArtifactCatalogItem[];
  /** Approval requests waiting for a human decision. */
  pendingApprovals: ArtifactCatalogItem[];
}

/** The work that needs attention, grouped for a project overview. */
export function summarizeWork(catalog: ArtifactCatalogItem[]): WorkSummary {
  const select = (prefix: string, ...statuses: string[]) =>
    catalog.filter((item) => item.prefix === prefix && statuses.includes(item.status));
  return {
    open: select("CR", "open"),
    active: [...select("CR", "in_progress"), ...select("TASK", "in_progress", "in_review")],
    blocked: select("TASK", "blocked"),
    pendingApprovals: select("APPROVAL", "pending")
  };
}

export interface StatusSummary {
  /** Number of artifacts matching the filter. */
  total: number;
  /** Count per status, sorted by status name. */
  counts: { status: string; count: number }[];
  /** Workflow gate issues across the whole project, whatever the filter. */
  gateIssues: WorkflowGateIssue[];
}

/** Status counts for the filtered artifacts, and the project's blocking workflow gate issues. */
export function summarizeStatus(catalog: ArtifactCatalogItem[], projectConfig: unknown, filter: ArtifactFilter = {}): StatusSummary {
  const items = filterArtifacts(catalog, { type: filter.type });
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
  return {
    total: items.length,
    counts: [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([status, count]) => ({ status, count })),
    gateIssues: validateWorkflowGates(toWorkflowArtifacts(catalog), projectConfig)
  };
}
