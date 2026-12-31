import { useApi, type ArtifactsResponse, type ValidationResponse } from "../api.js";
import { IssueList, Loading, PageTitle } from "../components.js";

export function Validation() {
  const { data, error } = useApi<ValidationResponse>("/api/validation");
  const all = useApi<ArtifactsResponse>("/api/artifacts");
  if (!data) return <Loading error={error} />;
  return (
    <>
      <PageTitle title="Validation">The same checks as <code>codesdlc validate</code>, updated as files change.</PageTitle>
      <section>
        <h2>Configuration <span className="count">{data.configIssues.length}</span></h2>
        {!data.configFound ? <p className="notice bad">The configuration file was not found.</p>
          : data.configIssues.length === 0 ? <p className="notice good">The configuration is valid.</p>
          : <IssueList issues={data.configIssues.map(({ path, message }) => ({ place: path, message }))} />}
      </section>
      <section>
        <h2>Artifacts <span className="count">{data.artifactIssues.length}</span></h2>
        <p className="muted">{data.checked} checked{data.configIssues.length > 0 && ", using default folders because the configuration is invalid"}.</p>
        {data.artifactIssues.length === 0 ? <p className="notice good">Artifacts and registry indexes are valid.</p>
          : <IssueList issues={data.artifactIssues.map(({ file, message }) => ({ place: file, message }))} artifacts={all.data?.artifacts} />}
      </section>
    </>
  );
}
