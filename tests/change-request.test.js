import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import test from "node:test";

const currentDir = fileURLToPath(new URL(".", import.meta.url));
const repositoryRoot = resolve(currentDir, "..");
const cliPath = resolve(repositoryRoot, "dist/cli.js");

function createProject() {
  const projectRoot = mkdtempSync(
    join(tmpdir(), "codesdlc-change-request-")
  );
  const registryDirectory = join(
    projectRoot,
    "sdlc/registry/change-requests"
  );

  mkdirSync(registryDirectory, { recursive: true });
  mkdirSync(join(projectRoot, "sdlc/config"), { recursive: true });
  mkdirSync(
    join(projectRoot, "sdlc/templates/artifacts"),
    { recursive: true }
  );

  writeFileSync(
    join(projectRoot, "sdlc/config/codesdlc.yml"),
    `version: 1
artifacts:
  root: sdlc
  directories:
    change_requests: registry/change-requests
numbering:
  change_request: CR
`
  );
  writeFileSync(
    join(projectRoot, "sdlc/templates/artifacts/change-request.md"),
    readFileSync(join(repositoryRoot, "templates/change-request.md"), "utf8")
  );
  return projectRoot;
}

function promptInput(options = {}) {
  const {
    title = "Add a customer export",
    createdBy = "Project owner",
    type = "feature",
    requestText = ["Export customer data", "as a CSV file."],
    confirmation = "yes"
  } = options;

  return [
    title,
    createdBy,
    type,
    ...requestText,
    "",
    confirmation,
    ""
  ].join("\n");
}

function runCreate(projectRoot, input = promptInput()) {
  const result = spawnSync(
    process.execPath,
    [cliPath, "create-change-request", "--directory", projectRoot],
    {
      cwd: projectRoot,
      encoding: "utf8",
      input
    }
  );

  return {
    ...result,
    output: `${result.stdout ?? ""}\n${result.stderr ?? ""}`
  };
}

function cleanup(projectRoot) {
  rmSync(projectRoot, { recursive: true, force: true });
}

test("creates change requests in the configured non-default directory", () => {
  const projectRoot = createProject();
  try {
    const customDirectory = join(projectRoot, "sdlc/requests");
    mkdirSync(customDirectory, { recursive: true });
    writeFileSync(
      join(projectRoot, "sdlc/config/codesdlc.yml"),
      `version: 1\nartifacts:\n  root: sdlc\n  directories:\n    change_requests: requests\nnumbering:\n  change_request: CR\n`
    );

    const result = runCreate(projectRoot);
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /sdlc\/requests\//);
    assert.ok(existsSync(join(customDirectory, String(new Date().getFullYear()))));
  } finally {
    cleanup(projectRoot);
  }
});

test("creates a request from the template, named after its ID and title", () => {
  const projectRoot = createProject();

  try {
    const result = runCreate(
      projectRoot,
      promptInput({
        title: "Add Café Export API",
        createdBy: "Morgan",
        type: "enhancement",
        requestText: ["Add a stable export endpoint."]
      })
    );

    assert.equal(result.status, 0, result.output);
    assert.doesNotMatch(
      result.output,
      /Background and motivation|Expected outcome|Business or user impact|In scope|Open questions/
    );
    const [, id, path] = result.output.match(/Created (CR-[0-9A-Z]{6}): (\S+)/);
    assert.ok(path.endsWith(join("sdlc/registry/change-requests", String(new Date().getFullYear()), `${id}-add-cafe-export-api.md`)), path);

    const request = readFileSync(path, "utf8");
    const metadata = parse(request.split(/^---$/m)[1]);
    assert.equal(metadata.id, id);
    assert.equal(metadata.title, "Add Café Export API");
    assert.equal(metadata.status, "open");
    assert.equal(metadata.version, 1);
    assert.equal(metadata.created_by, "Morgan");
    assert.equal(metadata.type, "enhancement");
    assert.deepEqual(metadata.related_artifacts, []);
    assert.match(request, /Add a stable export endpoint\./);
    assert.doesNotMatch(request, /Customers currently export records manually/);
    assert.doesNotMatch(request, /\{\{[a-z_]+\}\}/);
  } finally {
    cleanup(projectRoot);
  }
});
