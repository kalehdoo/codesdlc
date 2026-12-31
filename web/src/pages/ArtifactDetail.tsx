import { useState } from "react";
import { useApi, type Artifact, type ArtifactResponse } from "../api.js";
import { ArtifactLinks, Loading, PageTitle, Status, words } from "../components.js";
import { ChangeProgress } from "../ChangeProgress.js";
import { Markdown, markdownBody } from "../Markdown.js";

type View = "progress" | "document" | "source";

export function ArtifactDetail({ id }: { id: string }) {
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
  const facts: [string, string | undefined][] = [
    ["Type", words(artifact.type)],
    ["Version", String(artifact.version)],
    ["Created", artifact.createdAt],
    ["Updated", artifact.updatedAt],
    ["Approval stage", artifact.approvalStage && words(artifact.approvalStage)],
    ["Approves version", artifact.artifactVersion === undefined ? undefined : String(artifact.artifactVersion)],
    ["Workflow profile", artifact.workflowProfile === undefined ? undefined : words(String(artifact.workflowProfile))],
    ["Resolution", artifact.resolution === undefined ? undefined : words(String(artifact.resolution))]
  ];

  return (
    <>
      <header className="page-title">
        <p className="id">{artifact.id}</p>
        <h1>{artifact.title}</h1>
        <Status value={artifact.status} />
      </header>
      <div className="detail">
        <article>
          <div className="views" role="group" aria-label="View">
            {views.map((name) => (
              <button key={name} type="button" className="capital" aria-pressed={view === name} onClick={() => setChosen(name)}>{name}</button>
            ))}
          </div>
          {view === "progress" && change && <ChangeProgress changeRequest={artifact} change={change} />}
          {view === "document" && <Markdown text={markdownBody(content)} />}
          {view === "source" && <pre className="source">{content}</pre>}
        </article>
        <aside aria-label="Artifact details">
          <dl>
            {facts.map(([label, value]) => value && <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            <div><dt>File</dt><dd className="path">{artifact.path}</dd></div>
          </dl>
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
