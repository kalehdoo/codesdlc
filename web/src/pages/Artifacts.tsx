import { useEffect, useState } from "react";
import { useApi, type ArtifactsResponse, type ChangesResponse, type ChangeSummary, type ValidationResponse } from "../api.js";
import { ArtifactTable, Loading, PageTitle, STAGE_NAMES, things, TYPE_ORDER, typeName, words, type Column } from "../components.js";
import { hrefTo, type Route } from "../routes.js";

interface Props {
  route: Route;
  section: string;
  title: string;
  /** ID prefixes this page is limited to; all types when absent. */
  prefixes?: string[];
}

const NONE = <span className="muted">None</span>;
const TASK_COLUMNS: Column[] = [
  { label: "Priority", cell: (item) => item.priority ? <span className="capital">{words(item.priority)}</span> : NONE },
  { label: "Assigned to", cell: (item) => item.assignedTo ?? NONE }
];

function changeColumns(changes: ChangeSummary[]): Column[] {
  const byPath = new Map(changes.map((change) => [change.path, change]));
  return [
    {
      label: "Current stage",
      cell: (item) => {
        const change = byPath.get(item.path);
        if (!change) return null;
        if (!change.applies) return <span className="muted">{item.status === "closed" ? `Closed as ${words(String(item.resolution))}` : "Unknown"}</span>;
        if (change.remaining === 0) return item.status === "closed" ? "Complete" : "Ready to close";
        if (!change.started) return "Not started";
        return change.stage ? STAGE_NAMES[change.stage] : "Change request";
      }
    },
    {
      label: "Left to do",
      cell: (item) => {
        const change = byPath.get(item.path);
        return change?.applies && change.remaining > 0 ? things(change.remaining) : <span className="muted">Nothing</span>;
      }
    }
  ];
}

/** A filterable list. The filters are in the address, so Back and bookmarks keep them. */
export function Artifacts({ route, section, title, prefixes = TYPE_ORDER }: Props) {
  const filters = { type: route.query.get("type") ?? "", status: route.query.get("status") ?? "", q: route.query.get("q") ?? "" };
  const [search, setSearch] = useState(filters.q);
  const change = (next: Partial<typeof filters>) => window.location.replace(hrefTo(section, { ...filters, q: search.trim(), ...next }));

  useEffect(() => setSearch((current) => current.trim() === filters.q ? current : filters.q), [filters.q]);
  useEffect(() => {
    if (search.trim() === filters.q) return;
    const timer = setTimeout(() => change({}), 250);
    return () => clearTimeout(timer);
    // Only typing starts a search; the other filters apply themselves.
  }, [search]);

  const all = useApi<ArtifactsResponse>("/api/artifacts");
  const found = useApi<ArtifactsResponse>(`/api/artifacts?${new URLSearchParams({ q: filters.q })}`);
  const changes = useApi<ChangesResponse>(section === "changes" ? "/api/changes" : undefined);
  const validation = useApi<ValidationResponse>("/api/validation");
  const inSection = all.data?.artifacts.filter((item) => prefixes.includes(item.prefix));
  const shown = found.data?.artifacts.filter((item) =>
    prefixes.includes(item.prefix) && (!filters.type || item.prefix === filters.type) && (!filters.status || item.status === filters.status));
  const statuses = [...new Set([...(inSection ?? []).map((item) => item.status), ...(filters.status ? [filters.status] : [])])].sort();
  const columns = changes.data ? changeColumns(changes.data.changes) : filters.type === "TASK" ? TASK_COLUMNS : [];
  const unreadable = all.data && validation.data ? validation.data.checked - all.data.artifacts.length : 0;

  return (
    <>
      <PageTitle title={title} />
      <search className="filters">
        <label>Search <input type="search" value={search} maxLength={500} placeholder="Title, ID, or text" onChange={(event) => setSearch(event.target.value)} /></label>
        {prefixes.length > 1 && (
          <label>Type <select value={filters.type} onChange={(event) => change({ type: event.target.value })}>
            <option value="">All types</option>
            {prefixes.map((prefix) => <option key={prefix} value={prefix}>{typeName(prefix)}</option>)}
          </select></label>
        )}
        <label>Status <select value={filters.status} onChange={(event) => change({ status: event.target.value })}>
          <option value="">Any status</option>
          {statuses.map((status) => <option key={status} value={status}>{words(status)}</option>)}
        </select></label>
      </search>
      {unreadable > 0 && <p className="notice bad">{unreadable} artifact {unreadable === 1 ? "file" : "files"} could not be read and cannot be listed. See <a href={hrefTo("validation")}>validation</a> for the reasons.</p>}
      {shown && inSection
        ? <>
          <p className="muted" role="status">{shown.length === inSection.length ? `${shown.length} in total` : `${shown.length} of ${inSection.length}`}</p>
          <ArtifactTable artifacts={[...shown].reverse()} columns={columns} empty={inSection.length === 0 ? "There are none in this project yet." : "Nothing matches these filters."} />
        </>
        : <Loading error={all.error ?? found.error} />}
    </>
  );
}
