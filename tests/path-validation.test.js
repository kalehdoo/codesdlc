import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import test from "node:test";
import { resolveArtifactDirectoryPath, resolveProjectRelativePath, validateProjectConfigPaths } from "../dist/core/config.js";
import { validateArtifacts } from "../dist/core/validation/artifacts.js";

function withProject(run) {
  const project = mkdtempSync(join(tmpdir(), "codesdlc-path-test-"));
  try {
    run(project);
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
}

const config = (path) => ({ project_files: { product: path } });

test("accepts safe project-relative config paths", () => {
  withProject((project) => {
    mkdirSync(join(project, "docs"));
    assert.deepEqual(validateProjectConfigPaths(project, config("docs/product.md")), []);
  });
});

test("rejects absolute and traversal paths in config", () => {
  withProject((project) => {
    const absoluteIssues = validateProjectConfigPaths(project, config(join(project, "outside.md")));
    const traversalIssues = validateProjectConfigPaths(project, config("../outside.md"));
    assert.equal(absoluteIssues.length, 1);
    assert.match(absoluteIssues[0].message, /absolute paths are not allowed/);
    assert.equal(traversalIssues.length, 1);
    assert.match(traversalIssues[0].message, /escapes its allowed project directory/);
  });
});

test("artifact validation uses configured artifact directories", () => {
  withProject((project) => {
    for (const directory of ["custom-artifacts/requests", "sdlc/registry/change-requests"]) {
      mkdirSync(join(project, directory), { recursive: true });
      writeFileSync(join(project, directory, "CR-7K3F9Q.md"), "No frontmatter.\n");
    }
    const result = validateArtifacts(project, {
      artifacts: {
        root: "custom-artifacts",
        directories: { change_requests: "requests" }
      }
    });
    assert.deepEqual(result.issues.map((issue) => issue.file), ["custom-artifacts/requests/CR-7K3F9Q.md"]);
  });
});

test("rejects paths that escape through a symlink", () => {
  withProject((project) => {
    const outside = mkdtempSync(join(tmpdir(), "codesdlc-outside-"));
    try {
      symlinkSync(outside, join(project, "linked"), "dir");
      const issues = validateProjectConfigPaths(project, config("linked/product.md"));
      assert.equal(issues.length, 1);
      assert.match(issues[0].message, /including through a symlink/);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});

test("resolved paths stay under a project directory reached through a symlink", () => {
  const realProject = mkdtempSync(join(tmpdir(), "codesdlc-real-project-"));
  const linkParent = mkdtempSync(join(tmpdir(), "codesdlc-link-parent-"));
  try {
    const linkedProject = join(linkParent, "project");
    symlinkSync(realProject, linkedProject, "dir");

    const decisions = resolveProjectRelativePath(linkedProject, "docs/decisions");
    assert.equal(relative(linkedProject, decisions), join("docs", "decisions"));

    const requests = resolveArtifactDirectoryPath(linkedProject, "sdlc", "registry/change-requests");
    assert.equal(relative(linkedProject, requests), join("sdlc", "registry", "change-requests"));

    mkdirSync(join(realProject, "custom-artifacts/requests"), { recursive: true });
    writeFileSync(join(realProject, "custom-artifacts/requests/CR-7K3F9Q.md"), "No frontmatter.\n");
    const result = validateArtifacts(linkedProject, {
      artifacts: { root: "custom-artifacts", directories: { change_requests: "requests" } }
    });
    assert.deepEqual(result.issues.map((issue) => issue.file), ["custom-artifacts/requests/CR-7K3F9Q.md"]);
  } finally {
    rmSync(linkParent, { recursive: true, force: true });
    rmSync(realProject, { recursive: true, force: true });
  }
});
