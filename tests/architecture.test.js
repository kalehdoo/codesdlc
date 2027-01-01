import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const repositoryRoot = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const source = join(repositoryRoot, "src");

function typeScriptFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return typeScriptFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function importsOf(file) {
  return [...readFileSync(file, "utf8").matchAll(/^import[\s\S]*?from\s+"([^"]+)";/gm)].map((match) => match[1]);
}

test("CLI commands leave file and YAML handling to core services", () => {
  for (const file of typeScriptFiles(join(source, "commands"))) {
    for (const specifier of importsOf(file)) {
      assert.ok(!["node:fs", "fs", "yaml", "ajv"].includes(specifier), `${relative(repositoryRoot, file)} imports ${specifier}; move that logic into src/core`);
      if (specifier.startsWith(".")) {
        const allowed = specifier.startsWith("../core/") || (file.endsWith("serve.ts") && ["../server/app.js", "./describe.js"].includes(specifier));
        assert.ok(allowed, `${relative(repositoryRoot, file)} imports ${specifier}; commands depend only on core`);
      }
    }
  }
});

test("the web application shares only types and the ID pattern with the rest of the code", () => {
  for (const file of typeScriptFiles(join(repositoryRoot, "web/src"))) {
    for (const [statement, specifier] of readFileSync(file, "utf8").matchAll(/^import[\s\S]*?from\s+"([^"]+)";/gm)) {
      if (specifier.includes("/src/") && !specifier.endsWith("/src/core/id-pattern.js")) assert.match(statement, /^import type /, `${relative(repositoryRoot, file)} imports ${specifier}`);
    }
  }
  assert.deepEqual(importsOf(join(source, "core/id-pattern.ts")), [], "the ID pattern also runs in the browser");
});

test("the server reaches project files only through the core API", () => {
  for (const file of typeScriptFiles(join(source, "server"))) {
    // Reads only the web application bundled in the package.
    if (file.endsWith("web-files.ts")) continue;
    for (const specifier of importsOf(file)) {
      assert.ok(["../core/index.js", "fastify", "node:path"].includes(specifier) || specifier.startsWith("./"), `${relative(repositoryRoot, file)} imports ${specifier}`);
    }
  }
});

test("core services never prompt, print, exit, or depend on the CLI", () => {
  for (const file of typeScriptFiles(join(source, "core"))) {
    const name = relative(repositoryRoot, file);
    for (const specifier of importsOf(file)) {
      assert.ok(!["commander", "node:readline", "node:readline/promises", "node:child_process"].includes(specifier), `${name} imports ${specifier}`);
      assert.ok(!specifier.includes("/commands/") && !specifier.includes("/server/") && !specifier.endsWith("cli.js"), `${name} imports CLI code (${specifier})`);
    }
    const content = readFileSync(file, "utf8");
    assert.doesNotMatch(content, /\bconsole\.(log|error|warn)\(|process\.(stdout|stdin|exit|exitCode)\b/, `${name} prints or exits; return results instead`);
  }
});

test("the package exposes the core API by name and keeps approval recording CLI-only", async () => {
  const core = await import("codesdlc");
  for (const name of [
    "loadProjectCatalog",
    "buildArtifactCatalog",
    "rebuildCatalogFile",
    "filterArtifacts",
    "findArtifact",
    "getArtifactRelationships",
    "searchArtifacts",
    "summarizeStatus",
    "readArtifactFile",
    "createChangeRequest",
    "createDecisionRecord",
    "createArtifact",
    "setArtifactStatus",
    "bumpArtifactVersion",
    "findPendingApproval",
    "validateProject",
    "validateWorkflowGates",
    "initializeProject",
    "detectProject",
    "resolveArtifactDirectory"
  ]) {
    assert.equal(typeof core[name], "function", `codesdlc exports ${name}`);
  }
  assert.equal(core.recordApprovalDecision, undefined, "recording an approval decision stays in the interactive CLI");
});

test("core queries read the sample project", async () => {
  const { loadProjectCatalog, findArtifact, getArtifactRelationships, searchArtifacts, summarizeStatus, validateProject } = await import("codesdlc");
  const sample = join(repositoryRoot, "examples/sample-project");
  const { project, catalog } = loadProjectCatalog(sample, { validate: true });

  const spec = findArtifact(catalog, "SPEC-4M8T2X");
  const { outgoing, incoming } = getArtifactRelationships(catalog, spec);
  assert.ok(outgoing.some(({ reference, target }) => reference.id === "CR-7K3F9Q" && target?.id === "CR-7K3F9Q"));
  assert.ok(incoming.some((item) => item.id === "PLAN-9QH3ZB"));
  assert.throws(() => findArtifact(catalog, "SPEC-9999"), /SPEC-9999 was not found/);

  assert.ok(searchArtifacts(sample, catalog, "csv", { type: "SPEC" }).some((item) => item.id === "SPEC-4M8T2X"));
  const summary = summarizeStatus(catalog, project.config);
  assert.equal(summary.total, catalog.length);
  assert.deepEqual(summary.gateIssues, []);
  assert.equal(validateProject(sample).artifacts.valid, true);
});
