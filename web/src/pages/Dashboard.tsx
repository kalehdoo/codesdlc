import { useApi, type ArtifactsResponse, type ProjectResponse, type StatusResponse, type ValidationResponse } from "../api.js";
import { ArtifactLink, ArtifactLinks, IssueList, Loading, PageTitle, Status, Time, TYPE_ORDER, typeName } from "../components.js";
import { hrefTo } from "../routes.js";

const PREVIEW = 5;

export function Dashboard({ project }: { project: ProjectResponse }) {
  const status = useApi<StatusResponse>("/api/status");
  const all = useApi<ArtifactsResponse>("/api/artifacts");
  const validation = useApi<ValidationResponse>("/api/validation");
  const error = status.error ?? all.error ?? validation.error;
  if (!status.data || !all.data || !validation.data) return <Loading error={error} />;

  const { work, recent } = status.data;
  const { artifacts } = all.data;
  const issues = [
    ...validation.data.configIssues.map(({ path, message }) => ({ place: `${project.configPath} ${path}`, message })),
    ...validation.data.artifactIssues.map(({ file, message }) => ({ place: file, message }))
  ];
  const groups = [
    { title: "Waiting for approval", items: work.pendingApprovals, empty: "No approvals are waiting." },
    { title: "Blocked", items: work.blocked, empty: "No tasks are blocked." },
    { title: "In progress", items: work.active, empty: "Nothing is in progress." },
    { title: "Open", items: work.open, empty: "No change requests are waiting to start." }
  ];
  const types = TYPE_ORDER.map((prefix) => ({ prefix, count: artifacts.filter((item) => item.prefix === prefix).length })).filter(({ count }) => count > 0);

  return (
    <>
      <PageTitle title={project.name || "Project"}>{project.description}</PageTitle>
      {issues.length === 0
        ? <p className="notice good">Validation passes. {validation.data.checked} artifacts checked.</p>
        : (
          <section className="notice bad">
            <h2>{issues.length} validation {issues.length === 1 ? "issue" : "issues"}</h2>
            <IssueList issues={issues.slice(0, PREVIEW)} artifacts={artifacts} />
            {issues.length > PREVIEW && <a href={hrefTo("validation")}>Show all {issues.length} issues</a>}
          </section>
        )}
      <div className="work">
        {groups.map(({ title, items, empty }) => (
          <section key={title}>
            <h2>{title} <span className="count">{items.length}</span></h2>
            {items.length === 0 ? <p className="muted">{empty}</p> : <ArtifactLinks artifacts={items} />}
          </section>
        ))}
      </div>
      {recent.length > 0 && (
        <section>
          <h2>Recently updated</h2>
          <div className="table-scroll">
            <table>
              <thead><tr><th scope="col">Updated</th><th scope="col">Artifact</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {recent.map((item) => (
                  <tr key={item.path}>
                    <td className="date"><Time value={item.updatedAt ?? item.createdAt} /></td>
                    <td className="name"><ArtifactLink artifact={item} /></td>
                    <td><Status value={item.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section>
        <h2>Artifacts <span className="count">{artifacts.length}</span></h2>
        {types.length === 0 ? <p className="muted">This project has no artifacts yet. Create a change request with <code>codesdlc create-change-request</code>.</p> : (
          <ul className="types">
            {types.map(({ prefix, count }) => <li key={prefix}><a href={hrefTo("artifacts", { type: prefix })}>{typeName(prefix)}</a><span>{count}</span></li>)}
          </ul>
        )}
      </section>
    </>
  );
}
