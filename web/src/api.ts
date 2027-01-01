import { createContext, useContext, useEffect, useState } from "react";
import type {
  ArtifactCatalogItem,
  ArtifactIssue,
  ArtifactRelationships,
  ChangeOverview,
  ChangeStage,
  CommandHelp,
  ProjectFileMapping,
  SkillHelp,
  WorkflowStep,
  StatusSummary,
  ValidationIssue,
  WorkSummary
} from "../../src/core/index.js";

export type Artifact = ArtifactCatalogItem;

export interface ProjectResponse {
  /** Identifies the web application the server has. */
  build: string;
  revision: number;
  directory: string;
  name?: string;
  type?: string;
  description?: string;
  configPath: string;
  configFound: boolean;
  valid: boolean;
}
export interface StatusResponse extends StatusSummary { work: WorkSummary; recent: Artifact[] }
export interface ArtifactsResponse { artifacts: Artifact[] }
/** Where a change stands, matched to its change request by file path. */
export interface ChangeSummary { path: string; applies: boolean; remaining: number; started: boolean; stage?: ChangeStage["stage"] }
export interface ChangesResponse { changes: ChangeSummary[] }
export interface ArtifactResponse extends ArtifactRelationships {
  artifact: Artifact;
  content: string;
  /** Change requests only. */
  change?: ChangeOverview;
}
export interface ValidationResponse {
  configFound: boolean;
  configIssues: ValidationIssue[];
  checked: number;
  artifactIssues: ArtifactIssue[];
}
export interface ConfigResponse { path: string; found: boolean; issues: ValidationIssue[]; config?: Record<string, unknown>; projectFiles: ProjectFileMapping[] }

export interface HelpResponse { workflow: WorkflowStep[]; commands: CommandHelp[]; skills: SkillHelp[] }

const POLL_INTERVAL = 2000;

async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal });
  const body = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? `The server answered with status ${response.status}.`);
  return body;
}

/** Changes whenever pages should load their data again. */
export const RefreshContext = createContext("");

/** Follows the project, so pages can reload when its files change. */
export function useProject(): { project?: ProjectResponse; error?: string; refreshKey: string } {
  const [state, setState] = useState<{ project?: ProjectResponse; error?: string; connection: number }>({ connection: 0 });

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let build: string | undefined;
    const poll = async () => {
      if (!document.hidden) {
        try {
          const project = await get<ProjectResponse>("/api/project", controller.signal);
          // Moving between pages never reloads the application, so a tab left open would keep running an old one.
          if (build !== undefined && build !== project.build) return window.location.reload();
          build = project.build;
          setState((previous) => {
            // A restarted server counts revisions from 1 again, so reload after any interruption.
            if (previous.error) return { project, connection: previous.connection + 1 };
            return previous.project?.revision === project.revision ? previous : { ...previous, project };
          });
        } catch (error) {
          if (controller.signal.aborted) return;
          const message = error instanceof TypeError
            ? "The codesdlc server is not responding. Check that codesdlc serve is still running."
            : (error as Error).message;
          setState((previous) => previous.error === message ? previous : { ...previous, error: message });
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, POLL_INTERVAL);
    };
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, []);

  return { project: state.project, error: state.error, refreshKey: `${state.connection}:${state.project?.revision ?? 0}` };
}

/** Load an API path (nothing when undefined), and again when the project changes. Keeps showing the last data while reloading. */
export function useApi<T>(path: string | undefined): { data?: T; error?: string } {
  const refreshKey = useContext(RefreshContext);
  const [state, setState] = useState<{ path?: string; data?: T; error?: string }>({ path });

  useEffect(() => {
    if (path === undefined) return;
    const controller = new AbortController();
    get<T>(path, controller.signal).then(
      (data) => setState({ path, data }),
      (error: Error) => { if (!controller.signal.aborted) setState({ path, error: error.message }); }
    );
    return () => controller.abort();
  }, [path, refreshKey]);

  return state.path === path ? state : {};
}
