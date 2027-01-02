import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { tsImport } from "tsx/esm/api";

const web = join(resolve(fileURLToPath(new URL(".", import.meta.url)), ".."), "web");
const load = (file) => tsImport(join(web, "src", file), { parentURL: import.meta.url, tsconfig: join(web, "tsconfig.json") });

test("artifact text cannot inject HTML, scripts, or unsafe links", async () => {
  const { Markdown, markdownBody } = await load("Markdown.tsx");
  const render = (text) => renderToStaticMarkup(createElement(Markdown, { text }));

  assert.doesNotMatch(render("<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>"), /<script|<img/);
  assert.doesNotMatch(render("[a](javascript:alert(1)) [b](data:text/html,x) [c](../other.md)"), /<a /);
  assert.doesNotMatch(render("![tracker](https://example.com/p.png)"), /<img/);
  assert.match(render("[site](https://example.com)"), /<a href="https:\/\/example.com" target="_blank" rel="noopener noreferrer">/);
  assert.match(render("| a |\n|---|\n| b |"), /<table>/);
  const linked = renderToStaticMarkup(createElement(Markdown, {
    text: "See SPEC-0001, TEST-PLAN-0001 and SPEC-0009. `SPEC-0001` [SPEC-0001](https://example.com)",
    artifactIds: ["SPEC-0001", "TEST-PLAN-0001", "PLAN-0001"]
  }));
  assert.deepEqual([...linked.matchAll(/href="([^"]+)"/g)].map((match) => match[1]), ["#/artifacts/SPEC-0001", "#/artifacts/TEST-PLAN-0001", "https://example.com"]);
  const mixed = renderToStaticMarkup(createElement(Markdown, {
    text: "See SPEC-4M8T2X, TEST-PLAN-H5W0KD and SPEC-REVIEW.",
    artifactIds: ["SPEC-4M8T2X", "TEST-PLAN-H5W0KD"]
  }));
  assert.deepEqual([...mixed.matchAll(/href="([^"]+)"/g)].map((match) => match[1]), ["#/artifacts/SPEC-4M8T2X", "#/artifacts/TEST-PLAN-H5W0KD"]);
  const table = renderToStaticMarkup(createElement(Markdown, { text: "| ID | Covers |\n|---|---|\n| FR-001 | NFR-002 on 2027-01-01, SPEC-4M8T2X, `AC-003`, well-known UTF-8x |", artifactIds: ["SPEC-4M8T2X"] }));
  assert.deepEqual([...table.matchAll(/<span class="unbroken">([^<]+)<\/span>/g)].map((match) => match[1]), ["FR-001", "NFR-002", "2027-01-01"]);
  assert.match(table, /<a href="#\/artifacts\/SPEC-4M8T2X">SPEC-4M8T2X<\/a>, <code class="unbroken">AC-003<\/code>, well-known UTF-8x/);
  assert.equal(markdownBody("---\nid: CR-0001\n---\n# Title\n\n---\n"), "# Title\n\n---\n");
});

test("addresses, breadcrumbs, and artifact links agree", async () => {
  const { artifactHref, breadcrumbs, editorHref, hrefTo, parseRoute } = await load("routes.ts");
  const labels = (hash) => breadcrumbs(parseRoute(hash)).map(({ label }) => label);

  assert.deepEqual(breadcrumbs(parseRoute("")), [{ label: "Dashboard" }]);
  assert.deepEqual(breadcrumbs(parseRoute("#/changes/CR-0001")), [
    { label: "Dashboard", href: "#/" }, { label: "Change requests", href: "#/changes" }, { label: "CR-0001" }
  ]);
  assert.deepEqual(labels(artifactHref("PDR-0001")), ["Dashboard", "Decisions", "PDR-0001"]);
  assert.deepEqual(labels(artifactHref("TEST-PLAN-0001")), ["Dashboard", "Artifacts", "TEST-PLAN-0001"]);
  assert.deepEqual(labels("#/nowhere"), ["Dashboard", "Page not found"]);
  assert.equal(editorHref("/Users/a b/#1", "sdlc/x?.md"), "vscode://file/Users/a%20b/%231/sdlc/x%3F.md");
  assert.equal(editorHref("C:\\work", "sdlc\\x.md"), "vscode://file/C%3A/work/sdlc/x.md");
  assert.doesNotThrow(() => parseRoute("#/artifacts/%E0%A4%A"));

  const query = parseRoute(hrefTo("artifacts", { type: "SPEC", status: "", q: "a & b?" })).query;
  assert.deepEqual([...query], [["type", "SPEC"], ["q", "a & b?"]]);
});
