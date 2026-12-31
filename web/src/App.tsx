import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { RefreshContext, useProject, type ProjectResponse } from "./api.js";
import { Loading, PageTitle } from "./components.js";
import { Icon } from "./icons.js";
import { ArtifactDetail } from "./pages/ArtifactDetail.js";
import { Artifacts } from "./pages/Artifacts.js";
import { Configuration } from "./pages/Configuration.js";
import { Dashboard } from "./pages/Dashboard.js";
import { Help } from "./pages/Help.js";
import { Validation } from "./pages/Validation.js";
import { breadcrumbs, hrefTo, NAVIGATION, parseRoute, type Route } from "./routes.js";

const COLLAPSED_KEY = "codesdlc.sidebar-collapsed";

function useRoute(): Route {
  const hash = useSyncExternalStore(
    (changed) => { window.addEventListener("hashchange", changed); return () => window.removeEventListener("hashchange", changed); },
    () => window.location.hash
  );
  return parseRoute(hash);
}

function Page({ route, project }: { route: Route; project: ProjectResponse }) {
  const [section = "", id, ...extra] = route.path;
  if (extra.length === 0) {
    if (id && ["changes", "artifacts", "decisions"].includes(section)) return <ArtifactDetail key={id} id={id} directory={project.directory} />;
    if (!id) {
      switch (section) {
        case "": return <Dashboard project={project} />;
        case "changes": return <Artifacts key={section} route={route} section={section} title="Change requests" prefixes={["CR"]} />;
        case "artifacts": return <Artifacts key={section} route={route} section={section} title="Artifacts" />;
        case "decisions": return <Artifacts key={section} route={route} section={section} title="Decisions" prefixes={["PDR", "CDR"]} />;
        case "validation": return <Validation />;
        case "configuration": return <Configuration />;
        case "help": return <Help />;
      }
    }
  }
  return <PageTitle title="Page not found">Go to the <a href={hrefTo("")}>dashboard</a>.</PageTitle>;
}

export function App() {
  const route = useRoute();
  const { project, error, refreshKey } = useProject();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === "true");
  /** Narrow screens only, where the sidebar covers the page. */
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const crumbs = breadcrumbs(route);
  const page = route.path.join("/");
  const pageTitle = crumbs[crumbs.length - 1].label;

  useEffect(() => localStorage.setItem(COLLAPSED_KEY, String(collapsed)), [collapsed]);
  useEffect(() => { document.title = `${pageTitle} · ${project?.name || "codesdlc"}`; }, [pageTitle, project?.name]);
  useEffect(() => { setDrawerOpen(false); main.current?.scrollTo(0, 0); }, [page]);
  useEffect(() => {
    if (!drawerOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setDrawerOpen(false);
      menuButton.current?.focus();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [drawerOpen]);

  return (
    <div className={`app${collapsed ? " collapsed" : ""}${drawerOpen ? " drawer-open" : ""}`}>
      <aside className="sidebar" id="sidebar">
        <div className="brand"><img src="/icon.svg" alt="" width="24" height="24" /><span className="label">codesdlc</span></div>
        <nav aria-label="Main">
          {NAVIGATION.map(({ path, label, icon }) => (
            <a key={path} href={hrefTo(path)} title={collapsed ? label : undefined} aria-current={(route.path[0] ?? "") === path ? "page" : undefined} onClick={() => setDrawerOpen(false)}>
              <Icon name={icon} /><span className="label">{label}</span>
            </a>
          ))}
        </nav>
        <button type="button" className="collapse" aria-expanded={!collapsed} aria-controls="sidebar" title={collapsed ? "Expand sidebar" : undefined} onClick={() => setCollapsed(!collapsed)}>
          <Icon name="sidebar" /><span className="label">{collapsed ? "Expand sidebar" : "Collapse sidebar"}</span>
        </button>
      </aside>
      <div className="scrim" onClick={() => setDrawerOpen(false)} />
      <main ref={main}>
        <div className="topbar">
          <button ref={menuButton} type="button" className="menu" aria-label="Menu" aria-expanded={drawerOpen} aria-controls="sidebar" onClick={() => setDrawerOpen(!drawerOpen)}><Icon name="menu" /></button>
          <nav aria-label="Breadcrumb">
            <ol>
              {crumbs.map(({ label, href }) => <li key={label}>{href ? <a href={href}>{label}</a> : <span aria-current="page">{label}</span>}</li>)}
            </ol>
          </nav>
        </div>
        <div className="content">
          {error && project && <p className="notice bad" role="alert">{error} Showing the last information received.</p>}
          <RefreshContext value={refreshKey}>
            {project ? <Page route={route} project={project} /> : <Loading error={error} />}
          </RefreshContext>
        </div>
      </main>
    </div>
  );
}
