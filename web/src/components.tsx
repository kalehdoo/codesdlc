import { useEffect, useState, type ReactNode } from "react";
import type { ChangeStage } from "../../src/core/index.js";
import type { Artifact } from "./api.js";
import { artifactHref } from "./routes.js";

const TYPE_NAMES: Record<string, string> = {
  CR: "Change requests", AB: "Agent backlog", SPEC: "Specifications", PLAN: "Implementation plans", TASK: "Tasks",
  "TEST-PLAN": "Test plans", REVIEW: "Reviews", APPROVAL: "Approvals", REPORT: "Reports", PDR: "Project decisions", CDR: "Change decisions"
};
export const TYPE_ORDER = Object.keys(TYPE_NAMES);
export const typeName = (prefix: string) => TYPE_NAMES[prefix] ?? prefix;
export const words = (value: string) => value.replace(/_/g, " ");

export const STAGE_NAMES: Record<ChangeStage["stage"], string> = {
  specification: "Specification",
  implementation_plan: "Implementation plan",
  task_generation: "Tasks",
  test_plan: "Test plan",
  code_review: "Review",
  human_validation: "Human validation",
  implementation_report: "Implementation report"
};
export const things = (count: number) => `${count} ${count === 1 ? "thing" : "things"}`;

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

export interface Column { label: string; cell: (artifact: Artifact) => ReactNode }

export function ArtifactTable({ artifacts, empty, columns = [] }: { artifacts: Artifact[]; empty: string; columns?: Column[] }) {
  if (artifacts.length === 0) return <p className="empty">{empty}</p>;
  return (
    <div className="table-scroll">
      <table>
        <thead><tr><th scope="col">ID</th><th scope="col">Title</th><th scope="col">Status</th>{columns.map(({ label }) => <th key={label} scope="col">{label}</th>)}<th scope="col" className="number">Version</th></tr></thead>
        <tbody>
          {artifacts.map((item) => (
            <tr key={item.path}>
              <td className="id"><a href={artifactHref(item.id)}>{item.id}</a></td>
              <td>{item.title}</td>
              <td><Status value={item.status} /></td>
              {columns.map(({ label, cell }) => <td key={label}>{cell(item)}</td>)}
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

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [result, setResult] = useState<string>();
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(undefined), 2000);
    return () => clearTimeout(timer);
  }, [result]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setResult("Copied");
    } catch {
      setResult("Could not copy");
    }
  };
  return <button type="button" className="button" onClick={copy}><span aria-live="polite">{result ?? label}</span></button>;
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
