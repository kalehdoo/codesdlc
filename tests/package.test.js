import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { initializeProject } from "../dist/core/init/initialize.js";

const repositoryRoot = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const packageJson = JSON.parse(readFileSync(join(repositoryRoot, "package.json"), "utf8"));
const canonicalSkills = readdirSync(join(repositoryRoot, "skills"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(repositoryRoot, "skills", entry.name, "SKILL.md")))
  .map((entry) => entry.name)
  .sort();

test("init installs every canonical skill for each selected agent", () => {
  const projectRoot = mkdtempSync(join(tmpdir(), "codesdlc-skills-install-"));
  try {
    initializeProject(projectRoot, { template: "greenfield", agents: ["codex", "claude"] });
    for (const directory of [".codesdlc/skills", ".agents/skills", ".claude/skills"]) {
      const installed = readdirSync(join(projectRoot, directory)).sort();
      assert.deepEqual(installed, canonicalSkills, `${directory} holds every canonical skill`);
    }
  } finally {
    rmSync(projectRoot, { recursive: true, force: true });
  }
});

test("package.json lists only paths that exist and points at the CLI", () => {
  for (const entry of packageJson.files.filter((item) => !item.startsWith("!"))) {
    assert.ok(existsSync(join(repositoryRoot, entry)), `package.json files entry ${entry} exists`);
  }
  assert.equal(packageJson.bin.codesdlc, "dist/cli.js");
  assert.ok(packageJson.repository?.url, "repository is set");
  assert.match(readFileSync(join(repositoryRoot, "CHANGELOG.md"), "utf8"), new RegExp(`## \\[${packageJson.version.replace(/\./g, "\\.")}\\]`));
});

test("the npm package contains what the CLI needs at runtime and nothing it should not", () => {
  const result = spawnSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: repositoryRoot, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const files = new Set(JSON.parse(result.stdout)[0].files.map((file) => file.path));

  for (const required of [
    "dist/cli.js",
    "dist/core/index.js",
    "dist/web/index.html",
    "dist/core/index.d.ts",
    "policies/workflow-profiles.yml",
    "schemas/codesdlc.schema.json",
    "templates/codesdlc.yml",
    "templates/AGENTS.md",
    "templates/sdlc-agent-rules.md",
    "examples/demo/run-demo.mjs",
    "examples/sample-project/sdlc/config/codesdlc.yml",
    "README.md",
    "LICENSE",
    "CHANGELOG.md",
    ...canonicalSkills.map((skill) => `skills/${skill}/SKILL.md`)
  ]) {
    assert.ok(files.has(required), `package includes ${required}`);
  }
  for (const file of files) {
    assert.doesNotMatch(file, /^(src|web|tests|docs|sdlc|node_modules)\/|\.map$|\.DS_Store$/, `package excludes ${file}`);
  }
});
