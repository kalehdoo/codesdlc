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
