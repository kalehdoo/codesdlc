import { useEffect, useState } from "react";
import { useApi, type ArtifactsResponse, type ValidationResponse } from "../api.js";
import { ArtifactTable, Loading, PageTitle, TYPE_ORDER, typeName, words } from "../components.js";
import { hrefTo, type Route } from "../routes.js";

interface Props {
  route: Route;
  section: string;
  title: string;
  /** ID prefixes this page is limited to; all types when absent. */
  prefixes?: string[];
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
  const validation = useApi<ValidationResponse>("/api/validation");
  const inSection = all.data?.artifacts.filter((item) => prefixes.includes(item.prefix));
  const shown = found.data?.artifacts.filter((item) =>
    prefixes.includes(item.prefix) && (!filters.type || item.prefix === filters.type) && (!filters.status || item.status === filters.status));
  const statuses = [...new Set([...(inSection ?? []).map((item) => item.status), ...(filters.status ? [filters.status] : [])])].sort();
  const unreadable = all.data && validation.data ? validation.data.checked - all.data.artifacts.length : 0;

  return (
    <>
      <PageTitle title={title} />
      <search className="filters">
        <label>Search <input type="search" value={search} maxLength={500} placeholder="ID, title, or text" onChange={(event) => setSearch(event.target.value)} /></label>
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
          <ArtifactTable artifacts={shown} empty={inSection.length === 0 ? "There are none in this project yet." : "Nothing matches these filters."} />
        </>
        : <Loading error={all.error ?? found.error} />}
    </>
  );
}
