import type { ReactNode } from "react";
import type { Artifact } from "./api.js";
import { artifactHref } from "./routes.js";

const TYPE_NAMES: Record<string, string> = {
  CR: "Change requests", AB: "Agent backlog", SPEC: "Specifications", PLAN: "Implementation plans", TASK: "Tasks",
  "TEST-PLAN": "Test plans", REVIEW: "Reviews", APPROVAL: "Approvals", REPORT: "Reports", PDR: "Project decisions", CDR: "Change decisions"
};
export const TYPE_ORDER = Object.keys(TYPE_NAMES);
export const typeName = (prefix: string) => TYPE_NAMES[prefix] ?? prefix;
export const words = (value: string) => value.replace(/_/g, " ");

const TONES: Record<string, string> = {
  approved: "good", accepted: "good", completed: "good", final: "good",
  in_progress: "active", in_review: "active", pending: "wait", proposed: "wait", changes_requested: "wait",
  blocked: "bad", rejected: "bad"
};

export function Status({ value }: { value: string }) {
  return <span className={`status ${TONES[value] ?? "neutral"}`}>{words(value)}</span>;
}

export function Loading({ error }: { error?: string }) {
  return error ? <p className="notice bad" role="alert">{error}</p> : <p className="muted">Loading…</p>;
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return <header className="page-title"><h1>{title}</h1>{children && <p className="muted">{children}</p>}</header>;
}

export function ArtifactTable({ artifacts, empty }: { artifacts: Artifact[]; empty: string }) {
  if (artifacts.length === 0) return <p className="empty">{empty}</p>;
  return (
    <div className="table-scroll">
      <table>
        <thead><tr><th scope="col">ID</th><th scope="col">Title</th><th scope="col">Status</th><th scope="col" className="number">Version</th></tr></thead>
        <tbody>
          {artifacts.map((item) => (
            <tr key={item.path}>
              <td className="id"><a href={artifactHref(item.id)}>{item.id}</a></td>
              <td>{item.title}</td>
              <td><Status value={item.status} /></td>
              <td className="number">{item.version}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ArtifactLinks({ artifacts }: { artifacts: Artifact[] }) {
  return (
    <ul className="links">
      {artifacts.map((item) => (
        <li key={item.path}><a className="id" href={artifactHref(item.id)}>{item.id}</a> <span>{item.title}</span> <Status value={item.status} /></li>
      ))}
    </ul>
  );
}

export interface Issue { place: string; message: string }

export function IssueList({ issues, artifacts = [] }: { issues: Issue[]; artifacts?: Artifact[] }) {
  return (
    <ul className="issues">
      {issues.map(({ place, message }, index) => {
        const artifact = artifacts.find((item) => item.path === place);
        return (
          <li key={index}>
            <span>{message}</span>
            {artifact ? <a className="path" href={artifactHref(artifact.id)}>{place}</a> : <span className="path">{place}</span>}
          </li>
        );
      })}
    </ul>
  );
}
