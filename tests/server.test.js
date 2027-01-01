import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createServer } from "../dist/server/app.js";

const repositoryRoot = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const cliPath = join(repositoryRoot, "dist/cli.js");
const specPath = "sdlc/specifications/SPEC-4M8T2X-customer-csv-export.md";

async function withServer(run) {
  const root = mkdtempSync(join(tmpdir(), "codesdlc-server-"));
  const project = join(root, "project");
  cpSync(join(repositoryRoot, "examples/sample-project"), project, { recursive: true });
  const app = createServer(project);
  try {
    await app.listen({ host: "127.0.0.1", port: 0 });
    const { port, address } = app.server.address();
    const send = (path, { method = "GET", headers = {} } = {}) => new Promise((done, fail) => {
      const outgoing = request({ host: "127.0.0.1", port, path, method, headers }, (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => { text += chunk; });
        response.on("end", () => done({ status: response.statusCode, headers: response.headers, body: text ? JSON.parse(text) : undefined }));
      });
      outgoing.on("error", fail);
      outgoing.end();
    });
    await run({ root, project, port, address, send });
  } finally {
    await app.close();
    rmSync(root, { recursive: true, force: true });
  }
}

test("the API describes the project, its status, validation, and configuration", () => withServer(async ({ address, send }) => {
  assert.equal(address, "127.0.0.1");
  const project = await send("/api/project");
  assert.equal(project.status, 200);
  assert.equal(project.body.valid, true);
  assert.match(project.body.build, /^[0-9a-f]{16}$/);
  assert.equal(project.body.configPath, "sdlc/config/codesdlc.yml");

  const status = (await send("/api/status")).body;
  assert.deepEqual(status.gateIssues, []);
  assert.deepEqual(Object.keys(status.work), ["open", "active", "blocked", "pendingApprovals"]);
  assert.deepEqual((await send("/api/validation")).body.artifactIssues, []);
  assert.equal((await send("/api/config")).body.config.version, 1);
}));

test("artifacts can be filtered, searched, and read with their relationships", () => withServer(async ({ project, send }) => {
  const specs = (await send("/api/artifacts?type=SPEC")).body.artifacts;
  assert.deepEqual(specs.map((item) => item.id), ["SPEC-4M8T2X"]);
  assert.deepEqual((await send("/api/artifacts?type=SPEC&q=csv")).body.artifacts.map((item) => item.id), ["SPEC-4M8T2X"]);
  assert.deepEqual((await send("/api/artifacts?q=no-such-text")).body.artifacts, []);
  assert.equal((await send("/api/artifacts?q=a&q=b")).status, 400);

  const detail = (await send("/api/artifacts/SPEC-4M8T2X")).body;
  assert.equal(detail.content, readFileSync(join(project, specPath), "utf8"));
  assert.ok(detail.outgoing.some(({ target }) => target?.id === "CR-7K3F9Q"));
  assert.ok(detail.incoming.some((item) => item.id === "PLAN-9QH3ZB"));

  assert.equal((await send("/api/artifacts/SPEC-9999")).status, 404);
  assert.equal((await send("/api/artifacts/..%2F..%2Fpackage.json")).status, 404);
  assert.equal((await send("/nowhere")).status, 404);
}));

test("recent activity follows the dates recorded in artifacts", () => withServer(async ({ project, send }) => {
  const recent = async () => (await send("/api/status")).body.recent;
  const dates = (await recent()).map((item) => item.updatedAt ?? item.createdAt);
  assert.ok(dates.length > 0 && dates.length <= 8);
  assert.deepEqual(dates, [...dates].sort().reverse());

  const file = join(project, "sdlc/approvals/APPROVAL-2D8VKC-specification-approval-for-customer-csv-export.md");
  writeFileSync(file, readFileSync(file, "utf8").replace(/^updated: .*$/m, "updated: 2027-01-05"));
  const [latest] = await recent();
  assert.deepEqual([latest.id, latest.updatedAt], ["APPROVAL-2D8VKC", "2027-01-05"]);
}));

test("configured, absent, and unmapped project files are listed and followed", () => withServer(async ({ root, project, send }) => {
  const files = async () => {
    const { revision, projectFiles } = (await send("/api/config")).body;
    return { revision, state: (setting) => projectFiles.find((item) => item.setting === setting)?.state };
  };
  const before = await files();
  assert.equal(before.state("project_files.readme"), "found");
  assert.equal(before.state("project_files.contributing"), "absent");

  writeFileSync(join(project, "CONTRIBUTING.md"), "Welcome.\n");
  const added = await files();
  assert.equal(added.state("project_files.contributing"), "found");
  assert.ok(added.revision > before.revision, "open pages learn about the new file");

  const config = join(project, "sdlc/config/codesdlc.yml");
  writeFileSync(config, readFileSync(config, "utf8").replace(/^  contributing: .*\n/m, ""));
  assert.equal((await files()).state("project_files.contributing"), "unmapped");

  rmSync(join(project, "CONTRIBUTING.md"));
  writeFileSync(join(root, "outside.md"), "Outside.\n");
  symlinkSync(join(root, "outside.md"), join(project, "CONTRIBUTING.md"));
  assert.equal((await files()).state("project_files.contributing"), undefined, "a link out of the project is not offered");
}));

test("a change request lists its artifacts by stage and what is missing", () => withServer(async ({ project, send }) => {
  const change = async () => (await send("/api/artifacts/CR-7K3F9Q")).body.change;
  const stage = (overview, name) => overview.stages.find((item) => item.stage === name);
  const edit = (path, from, to) => {
    const file = join(project, path);
    const text = readFileSync(file, "utf8");
    assert.match(text, from);
    writeFileSync(file, text.replace(from, to));
  };

  const complete = await change();
  assert.equal(complete.profile, "standard");
  assert.ok(complete.stages.every((item) => item.state === "done"));
  assert.deepEqual(stage(complete, "human_validation").artifacts.map((item) => item.artifactId), ["CR-7K3F9Q"]);
  assert.ok(complete.approvals.some((item) => item.artifactId === "SPEC-4M8T2X"));
  assert.ok(complete.other.some((item) => item.id === "CDR-M1T6YB"));
  assert.equal((await send("/api/artifacts/SPEC-4M8T2X")).body.change, undefined);
  assert.equal(complete.nextStep, undefined);
  assert.deepEqual((await send("/api/changes")).body.changes, [{ path: "sdlc/registry/change-requests/2026/CR-7K3F9Q-customer-csv-export.md", applies: true, remaining: 0, started: true }]);

  rmSync(join(project, "sdlc/reports/REPORT-X3P9FS-customer-csv-export-delivery-report.md"));
  edit("sdlc/tasks/TASK-C6R1VE-implement-safe-csv-serialization.md", /^status: .*$/m, "status: blocked");
  edit(specPath, /^version: 1$/m, "version: 2");
  const broken = await change();
  assert.equal(stage(broken, "implementation_report").state, "missing");
  assert.equal(stage(broken, "task_generation").state, "unfinished");
  assert.match(stage(broken, "specification").issues[0].message, /SPEC-4M8T2X version 2/);
  assert.equal(stage(broken, "specification").state, "unfinished");
}));

test("changes made outside the server appear in the next response", () => withServer(async ({ project, send }) => {
  const revision = async () => (await send("/api/project")).body.revision;
  assert.equal(await revision(), 1);
  assert.equal(await revision(), 1, "an unchanged project is not rescanned");

  const file = join(project, specPath);
  const original = readFileSync(file, "utf8");
  writeFileSync(file, original.replace(/^title: .*$/m, "title: Changed elsewhere"));
  assert.equal(await revision(), 2);
  assert.equal((await send("/api/artifacts/SPEC-4M8T2X")).body.artifact.title, "Changed elsewhere");

  writeFileSync(join(project, "sdlc/specifications/SPEC-0002.md"), original);
  const duplicate = await send("/api/artifacts/SPEC-4M8T2X");
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.paths.length, 2);
  rmSync(join(project, "sdlc/specifications/SPEC-0002.md"));

  rmSync(file);
  assert.equal((await send("/api/artifacts/SPEC-4M8T2X")).status, 404);
  assert.equal((await send("/api/project")).body.valid, false);
}));

test("changing or breaking the configuration is picked up and explained", () => withServer(async ({ project, send }) => {
  await send("/api/project");
  const config = join(project, "sdlc/config/codesdlc.yml");
  const original = readFileSync(config, "utf8");

  renameSync(join(project, "sdlc/tasks"), join(project, "sdlc/work"));
  writeFileSync(config, original.replace("tasks: tasks", "tasks: work"));
  assert.equal((await send("/api/artifacts/TASK-C6R1VE")).body.artifact.path, "sdlc/work/TASK-C6R1VE-implement-safe-csv-serialization.md");

  writeFileSync(config, original.replace("version: 1", "version: 99"));
  const broken = (await send("/api/config")).body;
  assert.ok(broken.issues.some((issue) => issue.path === "/version"));
  assert.equal(broken.config, undefined);
  assert.equal((await send("/api/project")).body.valid, false);
}));

test("requests from other sites are refused, including reads through DNS rebinding", () => withServer(async ({ port, send }) => {
  assert.equal((await send("/api/project", { headers: { host: `localhost:${port}` } })).status, 200);
  assert.equal((await send("/api/project", { headers: { origin: `http://127.0.0.1:${port}` } })).status, 200);

  for (const headers of [
    { host: `attacker.example:${port}` },
    { host: "127.0.0.1:1" },
    { origin: "https://attacker.example" },
    { origin: `http://127.0.0.1:${port}.attacker.example` },
    { origin: "null" }
  ]) {
    const response = await send("/api/project", { headers });
    assert.equal(response.status, 403, JSON.stringify(headers));
    assert.equal(response.body.directory, undefined);
    assert.equal((await send("/nowhere", { headers })).status, 403);
  }

  const allowed = await send("/api/project");
  assert.equal(allowed.headers["access-control-allow-origin"], undefined);
  assert.equal(allowed.headers["x-content-type-options"], "nosniff");
  assert.match(allowed.headers["content-security-policy"], /default-src 'self'/);
}));

test("the server is read-only", () => withServer(async ({ send }) => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
    for (const path of ["/api/project", "/api/artifacts/SPEC-4M8T2X", "/nowhere"]) {
      assert.equal((await send(path, { method })).status, 405, `${method} ${path}`);
    }
  }
}));

test("files outside the project are never served through symlinks", () => withServer(async ({ root, project, send }) => {
  await send("/api/project");
  const outside = join(root, "outside");
  mkdirSync(outside);
  const secret = readFileSync(join(project, specPath), "utf8").replace(/^title: .*$/m, "title: Outside secret");
  writeFileSync(join(outside, "SPEC-4M8T2X-customer-csv-export.md"), secret);

  rmSync(join(project, specPath));
  symlinkSync(join(outside, "SPEC-4M8T2X-customer-csv-export.md"), join(project, specPath));
  assert.equal((await send("/api/artifacts/SPEC-4M8T2X")).status, 404, "a linked file is not an artifact");

  rmSync(join(project, "sdlc/specifications"), { recursive: true });
  symlinkSync(outside, join(project, "sdlc/specifications"));
  for (const path of ["/api/artifacts/SPEC-4M8T2X", "/api/artifacts?q=secret", "/api/validation"]) {
    assert.doesNotMatch(JSON.stringify((await send(path)).body), /Outside secret/, path);
  }
}));

test("serve starts, reports a port conflict, and stops cleanly", { skip: process.platform === "win32" }, async () => {
  const sample = join(repositoryRoot, "examples/sample-project");
  const child = spawn(process.execPath, [cliPath, "serve", "--directory", sample, "--port", "0"]);
  try {
    const url = await new Promise((done, fail) => {
      let output = "";
      child.stdout.on("data", (chunk) => {
        output += chunk;
        const match = output.match(/Open (http:\S+)[\s\S]*Ctrl\+C/);
        if (match) done(match[1]);
      });
      child.on("exit", () => fail(new Error(`serve exited early: ${output}`)));
    });
    const page = await fetch(url);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type"), /^text\/html/);
    assert.match(page.headers.get("content-security-policy"), /default-src 'self'/);
    const html = await page.text();
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)|<style|(?:src|href)="(?:https?:)?\/\//, "the page uses only its own files");
    const files = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
    assert.ok(files.some((file) => file.endsWith(".js")) && files.some((file) => file.endsWith(".css")));
    for (const file of files) assert.equal((await fetch(new URL(file, url))).status, 200, file);

    const help = await (await fetch(new URL("/api/help", url))).json();
    const commandHelp = (...args) => spawnSync(process.execPath, [cliPath, ...args, "--help"], { encoding: "utf8" }).stdout;
    const topLevel = [...commandHelp().split("Commands:")[1].matchAll(/^  ([a-z-]+)/gm)].map((match) => match[1]).filter((name) => name !== "help");
    assert.deepEqual(help.commands.map(({ name }) => name.split(" ")[0]), topLevel, "every command is listed");
    for (const { name, group, description, example, options } of help.commands) {
      assert.ok(description && example?.startsWith(`codesdlc ${name}`) && group !== "Other", `${name} is explained`);
      for (const [flag] of example.matchAll(/--[a-z-]+/g)) assert.ok(options.some((option) => option.name.includes(flag)), `${name} has ${flag}`);
    }
    assert.deepEqual(help.skills.map(({ name }) => name).sort(), readdirSync(join(repositoryRoot, "skills"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort());
    assert.ok(help.skills.every(({ summary }) => summary));
    for (const { title, skills = [], commands = [] } of help.workflow) {
      for (const skill of skills) assert.ok(help.skills.some(({ name }) => name === skill), `${title}: ${skill} exists`);
      for (const command of commands) assert.ok(help.commands.some(({ name }) => command.startsWith(`codesdlc ${name}`)), `${title}: ${command} exists`);
    }

    const conflict = spawnSync(process.execPath, [cliPath, "serve", "--directory", sample, "--port", new URL(url).port], { encoding: "utf8" });
    assert.equal(conflict.status, 1);
    assert.match(conflict.stderr, /already in use/);

    child.removeAllListeners("exit");
    const exited = new Promise((done) => child.on("exit", (code, signal) => done({ code, signal })));
    child.kill("SIGTERM");
    assert.deepEqual(await exited, { code: 0, signal: null });
  } finally {
    child.kill("SIGKILL");
  }
});

test("serve refuses an uninitialized project and an invalid port", () => {
  const empty = mkdtempSync(join(tmpdir(), "codesdlc-serve-empty-"));
  try {
    const uninitialized = spawnSync(process.execPath, [cliPath, "serve", "--directory", empty, "--port", "0"], { encoding: "utf8" });
    assert.equal(uninitialized.status, 1);
    assert.match(uninitialized.stderr, /Initialize codesdlc before starting the server/);
    for (const port of ["70000", "abc", "-1"]) {
      assert.equal(spawnSync(process.execPath, [cliPath, "serve", `--port=${port}`], { encoding: "utf8" }).status, 1, port);
    }
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});
