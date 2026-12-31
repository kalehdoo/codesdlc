import { useApi, type ConfigResponse } from "../api.js";
import { IssueList, Loading, PageTitle, words } from "../components.js";

/** Every setting as a flat list, such as `directories › specifications`. */
function settings(value: unknown, trail: string[] = []): { name: string; value: string }[] {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return Object.entries(value).flatMap(([key, child]) => settings(child, [...trail, words(key)]));
  }
  const text = Array.isArray(value) ? value.map(String).join(", ") : String(value ?? "");
  return [{ name: trail.join(" › "), value: text }];
}

const FILE_STATES = {
  found: { label: "found", tone: "good" },
  absent: { label: "not in the project", tone: "neutral" },
  unmapped: { label: "not in the configuration", tone: "wait" }
};

export function Configuration() {
  const { data, error } = useApi<ConfigResponse>("/api/config");
  if (!data) return <Loading error={error} />;
  const groups = Object.entries(data.config ?? {});
  return (
    <>
      <PageTitle title="Configuration">Read from <span className="path">{data.path}</span></PageTitle>
      {!data.found && <p className="notice bad">The configuration file was not found.</p>}
      {data.issues.length > 0 && (
        <section className="notice bad">
          <h2>The configuration is invalid, so its settings are not in use</h2>
          <IssueList issues={data.issues.map(({ path, message }) => ({ place: path, message }))} />
        </section>
      )}
      <section>
        <h2>Project files and documentation</h2>
        <p className="muted">Paths named in the configuration, and common files found in the project that it does not name.</p>
        {data.projectFiles.length === 0 ? <p className="empty">None configured or found.</p> : (
          <div className="table-scroll">
            <table>
              <thead><tr><th scope="col">Path</th><th scope="col">Setting</th><th scope="col">State</th></tr></thead>
              <tbody>
                {data.projectFiles.map(({ setting, path, state }) => (
                  <tr key={`${setting}:${path}`}>
                    <td className="path">{path}</td>
                    <td className="path">{setting}</td>
                    <td><span className={`status ${FILE_STATES[state].tone}`}>{FILE_STATES[state].label}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {groups.map(([key, value]) => {
        const nested = typeof value === "object" && value !== null;
        return (
          <section key={key}>
            <h2 className="capital">{words(key)}</h2>
            <dl className="settings">
              {settings(value).map(({ name, value: text }) => (
                <div key={name}><dt>{nested ? name : words(key)}</dt><dd>{text || <span className="muted">Not set</span>}</dd></div>
              ))}
            </dl>
          </section>
        );
      })}
    </>
  );
}
