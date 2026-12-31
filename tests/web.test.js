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
  assert.equal(markdownBody("---\nid: CR-0001\n---\n# Title\n\n---\n"), "# Title\n\n---\n");
});

test("addresses, breadcrumbs, and artifact links agree", async () => {
  const { artifactHref, breadcrumbs, hrefTo, parseRoute } = await load("routes.ts");
  const labels = (hash) => breadcrumbs(parseRoute(hash)).map(({ label }) => label);

  assert.deepEqual(breadcrumbs(parseRoute("")), [{ label: "Dashboard" }]);
  assert.deepEqual(breadcrumbs(parseRoute("#/changes/CR-0001")), [
    { label: "Dashboard", href: "#/" }, { label: "Change requests", href: "#/changes" }, { label: "CR-0001" }
  ]);
  assert.deepEqual(labels(artifactHref("PDR-0001")), ["Dashboard", "Decisions", "PDR-0001"]);
  assert.deepEqual(labels(artifactHref("TEST-PLAN-0001")), ["Dashboard", "Artifacts", "TEST-PLAN-0001"]);
  assert.deepEqual(labels("#/nowhere"), ["Dashboard", "Page not found"]);
  assert.doesNotThrow(() => parseRoute("#/artifacts/%E0%A4%A"));

  const query = parseRoute(hrefTo("artifacts", { type: "SPEC", status: "", q: "a & b?" })).query;
  assert.deepEqual([...query], [["type", "SPEC"], ["q", "a & b?"]]);
});
