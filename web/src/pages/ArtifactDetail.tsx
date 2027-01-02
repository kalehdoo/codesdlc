import { useState, type ReactNode } from "react";
import { useApi, type Artifact, type ArtifactResponse } from "../api.js";
import { ArtifactLinks, CopyButton, Loading, PageTitle, Status, Time, words } from "../components.js";
import { ChangeProgress } from "../ChangeProgress.js";
import { Markdown, markdownBody } from "../Markdown.js";
import { editorHref } from "../routes.js";

type View = "progress" | "document" | "source";

export function ArtifactDetail({ id, directory }: { id: string; directory: string }) {
  const { data, error } = useApi<ArtifactResponse>(`/api/artifacts/${encodeURIComponent(id)}`);
  const [chosen, setChosen] = useState<View>();
  if (!data) return error ? <><PageTitle title={id} /><Loading error={error} /></> : <Loading />;

  const { artifact, outgoing, incoming, content, change } = data;
  const views: View[] = change ? ["progress", "document", "source"] : ["document", "source"];
  const view = chosen ?? views[0];
  const targets = new Map<string, Artifact>();
  const missing = new Set<string>();
  for (const { reference, target } of outgoing) {
    if (target) targets.set(target.path, target);
    else missing.add(reference.id);
  }
  const facts: [string, ReactNode][] = [
    ["Type", words(artifact.type)],
    ["Priority", artifact.priority],
    ["Assigned to", artifact.assignedTo],
    ["Version", String(artifact.version)],
    ["Created", artifact.createdAt && <Time value={artifact.createdAt} />],
    ["Updated", artifact.updatedAt && <Time value={artifact.updatedAt} />],
    ["Approval stage", artifact.approvalStage && words(artifact.approvalStage)],
    ["Reviews", artifact.reviewType && words(artifact.reviewType)],
    ["Approves version", artifact.artifactVersion === undefined ? undefined : String(artifact.artifactVersion)],
    ["Workflow profile", artifact.workflowProfile === undefined ? undefined : words(String(artifact.workflowProfile))],
    ["Resolution", artifact.resolution === undefined ? undefined : words(String(artifact.resolution))]
  ];

  return (
    <>
      <header className="page-title">
        <h1><span className="type">{artifact.prefix}:</span> {artifact.title}</h1>
        <p><span className="id">{artifact.id}</span> <Status value={artifact.status} /></p>
      </header>
      <div className="detail">
        <article>
          <div className="views" role="group" aria-label="View">
            {views.map((name) => (
              <button key={name} type="button" className="capital" aria-pressed={view === name} onClick={() => setChosen(name)}>{name}</button>
            ))}
          </div>
          {view === "progress" && change && <ChangeProgress changeRequest={artifact} change={change} />}
          {view === "document" && <Markdown text={markdownBody(content)} artifactIds={[...targets.values()].map((target) => target.id)} />}
          {view === "source" && <pre className="source">{content}</pre>}
        </article>
        <aside aria-label="Artifact details">
          <dl>
            {facts.map(([label, value]) => value && <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            <div><dt>File</dt><dd className="path">{artifact.path}</dd></div>
          </dl>
          <p className="file-actions">
            <CopyButton text={artifact.path} label="Copy path" />
            <a className="button" href={editorHref(directory, artifact.path)}>Open in VS Code</a>
          </p>
          <h2>Refers to</h2>
          {outgoing.length === 0 ? <p className="muted">Nothing.</p> : <ArtifactLinks artifacts={[...targets.values()]} />}
          {missing.size > 0 && <p className="notice bad">Not found: {[...missing].join(", ")}</p>}
          <h2>Referred to by</h2>
          {incoming.length === 0 ? <p className="muted">Nothing.</p> : <ArtifactLinks artifacts={incoming} />}
        </aside>
      </div>
    </>
  );
}
