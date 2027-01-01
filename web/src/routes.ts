import { ANY_PREFIX, idsInText } from "../../src/core/id-pattern.js";

/** Addresses live after `#`, so reloading or bookmarking a page needs no server support. */
export interface Route {
  path: string[];
  query: URLSearchParams;
}

export interface Crumb {
  label: string;
  /** Absent for the current page. */
  href?: string;
}

export const NAVIGATION = [
  { path: "", label: "Dashboard", icon: "dashboard" },
  { path: "changes", label: "Change requests", icon: "changes" },
  { path: "artifacts", label: "Artifacts", icon: "artifacts" },
  { path: "decisions", label: "Decisions", icon: "decisions" },
  { path: "validation", label: "Validation", icon: "validation" },
  { path: "configuration", label: "Configuration", icon: "configuration" },
  { path: "help", label: "Help", icon: "help" }
] as const;

function decode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function parseRoute(hash: string): Route {
  const [path, query = ""] = hash.replace(/^#/, "").split(/\?(.*)/s);
  return { path: path.split("/").filter(Boolean).map(decode), query: new URLSearchParams(query) };
}

export function hrefTo(path: string, query: Record<string, string> = {}): string {
  const entries = Object.entries(query).filter(([, value]) => value);
  return `#/${path}${entries.length > 0 ? `?${new URLSearchParams(entries)}` : ""}`;
}

/** The section an artifact's page belongs to, from its ID. */
export function sectionOf(id: string): "changes" | "decisions" | "artifacts" {
  if (/^CR-/.test(id)) return "changes";
  return /^(PDR|CDR)-/.test(id) ? "decisions" : "artifacts";
}

export function artifactHref(id: string): string {
  return hrefTo(`${sectionOf(id)}/${encodeURIComponent(id)}`);
}

const ARTIFACT_ID = new RegExp(`(${idsInText(ANY_PREFIX).source})`);

/** Splits text around the artifact IDs in it that exist, so they can be linked. */
export function splitArtifactIds(text: string, exists: (id: string) => boolean): { text: string; id?: string }[] {
  return text.split(ARTIFACT_ID)
    .map((part, index) => index % 2 === 1 && exists(part) ? { text: part, id: part } : { text: part })
    .filter((part) => part.text);
}

/** Opens a project file in VS Code, for people who have it installed. */
export function editorHref(directory: string, path: string): string {
  const absolute = `${directory}/${path}`.replace(/\\/g, "/").replace(/^\/*/, "/");
  return `vscode://file${absolute.split("/").map(encodeURIComponent).join("/")}`;
}

export function breadcrumbs({ path }: Route): Crumb[] {
  const [section = "", ...rest] = path;
  if (!section) return [{ label: "Dashboard" }];
  const label = NAVIGATION.find((item) => item.path === section)?.label ?? "Page not found";
  const trail = [{ label, path: section }, ...rest.map((segment, index) => ({
    label: segment,
    path: [section, ...rest.slice(0, index + 1)].map(encodeURIComponent).join("/")
  }))];
  return [
    { label: "Dashboard", href: hrefTo("") },
    ...trail.map((crumb, index) => index === trail.length - 1 ? { label: crumb.label } : { label: crumb.label, href: hrefTo(crumb.path) })
  ];
}
