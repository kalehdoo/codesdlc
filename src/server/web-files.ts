import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export interface WebFile {
  contentType: string;
  body: Buffer;
}

const CONTENT_TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml"
};

/** Identifies a build of the web application. The page names its scripts by content, so it changes with them. */
export function webBuildId(files: Map<string, WebFile>): string {
  return createHash("sha256").update(files.get("/index.html")?.body ?? "").digest("hex").slice(0, 16);
}

/**
 * The built web application, keyed by URL path. It ships inside the package
 * and is read once, so a request can never select a file on disk.
 */
export function loadWebFiles(directory = fileURLToPath(new URL("../web", import.meta.url))): Map<string, WebFile> {
  const files = new Map<string, WebFile>();
  const visit = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      const contentType = CONTENT_TYPES[extname(entry.name)];
      if (entry.isDirectory()) visit(path);
      else if (contentType) files.set(`/${relative(directory, path).split(sep).join("/")}`, { contentType, body: readFileSync(path) });
    }
  };
  if (existsSync(directory)) visit(directory);
  const index = files.get("/index.html");
  if (!index) throw new Error("The web application has not been built. Run `npm run build` first.");
  files.set("/", index);
  return files;
}
