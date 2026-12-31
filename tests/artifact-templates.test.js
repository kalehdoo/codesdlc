import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createArtifact } from "../dist/core/artifacts/create.js";
import { createChangeRequest } from "../dist/core/change-requests/create.js";
import { validateProjectConfigPaths } from "../dist/core/config.js";
import { createDecisionRecord } from "../dist/core/decisions/create.js";
import { initializeProject } from "../dist/core/init/initialize.js";

const CUSTOM_TEMPLATES = "governance/templates";

function withCustomTemplateProject(run) {
  const projectRoot = mkdtempSync(join(tmpdir(), "codesdlc-templates-"));
  try {
    mkdirSync(join(projectRoot, "sdlc/config"), { recursive: true });
    writeFileSync(
      join(projectRoot, "sdlc/config/codesdlc.yml"),
      `version: 1\nartifacts:\n  root: sdlc\n  templates: ${CUSTOM_TEMPLATES}\n  directories:\n    change_requests: registry/change-requests\n`
    );
    initializeProject(projectRoot, { template: "brownfield", agents: [] });
    run(projectRoot);
  } finally {
    rmSync(projectRoot, { recursive: true, force: true });
  }
}

function markTemplate(projectRoot, name, marker) {
  appendFileSync(join(projectRoot, CUSTOM_TEMPLATES, name), `\n${marker}\n`);
}

test("initialization installs artifact templates into the configured directory", () => {
  withCustomTemplateProject((projectRoot) => {
    for (const name of ["change-request.md", "specification.md", "project-decision-record.md", "approval.md"]) {
      assert.ok(existsSync(join(projectRoot, CUSTOM_TEMPLATES, name)), name);
    }
    assert.ok(!existsSync(join(projectRoot, "sdlc/templates/artifacts")));
  });
});

test("creation commands read templates from the configured directory", () => {
  withCustomTemplateProject((projectRoot) => {
    markTemplate(projectRoot, "change-request.md", "Custom CR template marker.");
    markTemplate(projectRoot, "specification.md", "Custom SPEC template marker.");
    markTemplate(projectRoot, "project-decision-record.md", "Custom PDR template marker.");

    const changeRequest = createChangeRequest(projectRoot, {
      title: "Export customers",
      createdBy: "Project owner",
      type: "feature",
      requestText: "Export customers as CSV."
    });
    assert.match(readFileSync(changeRequest.filePath, "utf8"), /Custom CR template marker/);

    const specification = createArtifact(projectRoot, {
      type: "SPEC",
      title: "Customer export",
      references: [`change_request=${changeRequest.id}`]
    });
    assert.match(readFileSync(join(projectRoot, specification.filePath), "utf8"), /Custom SPEC template marker/);

    const decision = createDecisionRecord(projectRoot, "pdr", {
      title: "Use CSV",
      createdBy: "Project owner",
      context: "Exports need a format.",
      decision: "Use CSV.",
      consequences: "Spreadsheets can open exports."
    });
    assert.match(readFileSync(join(projectRoot, decision.filePath), "utf8"), /Custom PDR template marker/);
  });
});

test("configured template directories must stay inside the project", () => {
  const projectRoot = mkdtempSync(join(tmpdir(), "codesdlc-template-path-"));
  try {
    const issues = validateProjectConfigPaths(projectRoot, { artifacts: { root: "sdlc", templates: "../shared-templates" } });
    assert.equal(issues.length, 1);
    assert.equal(issues[0].path, "/artifacts/templates");
  } finally {
    rmSync(projectRoot, { recursive: true, force: true });
  }
});
