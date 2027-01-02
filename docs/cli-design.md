# codesdlc CLI

## 1. Purpose

The `codesdlc` command-line tool installs codesdlc into a project and manages the project's SDLC artifacts: it creates them from templates with unique IDs, records human approvals, and validates configuration, relationships, and workflow gates.

The CLI does not run the methodology for you. People and coding agents do the work; the CLI keeps the record consistent and refuses changes that would break governance.

To see every command in action, run the end-to-end demo from the repository root:

    npm run demo

It copies `examples/sample-project/` to a scratch directory and walks through the commands below; see `examples/sample-project/README.md`.

## 2. Design principles

- Simple commands with predictable behavior.
- Project files are the source of truth; generated indexes and catalogs can always be rebuilt.
- Safe installation into existing projects: existing and customized files are preserved.
- No destructive changes without explicit authorization.
- Human approval is recorded by a human, never by a script or an agent.
- Support for multiple coding agents through adapters.
- Clear validation and diagnostic messages.
- Idempotent operations wherever practical.

## 3. Command reference

Every command that works on a project accepts `-d, --directory <path>` (default: the current directory), except `init`, which always uses the current directory. Run `codesdlc <command> --help` for the full option list.

### Setup

#### `codesdlc init`

Installs codesdlc into the current project.

    codesdlc init
    codesdlc init --template brownfield --agents codex,claude --interface cli --yes

- `--template greenfield|brownfield`: the project type; detected when omitted.
- `--agents codex,claude`: the coding agents to install instructions and skills for.
- `--interface cli|web`: how you plan to use codesdlc (default: `cli`). Both install the same files; `web` also tells you how to start the web application with `codesdlc serve`.
- `-y, --yes`: accept detected defaults without prompting.

`init` creates the `sdlc/` directory layout, the configuration file `sdlc/config/codesdlc.yml`, agent rules, artifact templates (in `artifacts.templates`), and the selected agents' instruction files and skills (see section 6). It detects existing documentation, project rules, and agent instruction files and, when interactive, lets you map them into the configuration.

Running `init` again is safe: existing files are preserved and listed, and installed files you have customized are reported as conflicts rather than overwritten. If the project still uses the legacy `sdlc/config/nodeweave.yml`, `init` preserves and uses it.

### Creating artifacts

Commands that take an ID accept its start, in any case: `codesdlc show cr-7k3`. If several artifacts match, the command stops and lists them.

All creation commands give the artifact a random ID, such as `SPEC-4M8T2X`, and name its file after the ID and title, such as `SPEC-4M8T2X-json-export.md`. `numbering.id_length` sets the length of the code. References may use the start of an ID; the file always gets the full ID. Templates come from the project's `artifacts.templates` directory, or the bundled templates when the project has no copy.

#### `codesdlc create-change-request`

Prompts for a title, creator, type, and the request text, then creates the change request under the current year's change-request directory. The request text is the requester's own words; agents must not rewrite it.

Answers can also be piped in, one per line, with a blank line ending the request text and `yes` confirming.

#### `codesdlc create-decision-record --type pdr|cdr`

Prompts for a title, creator, (for a CDR) the change request ID, context, decision, and consequences. A PDR is a project-wide decision under `docs/decisions/`; a CDR belongs to one change request. Accepts piped answers like `create-change-request`.

#### `codesdlc create-artifact`

Creates any other artifact type from its template.

    codesdlc create-artifact --type SPEC --title "JSON export" --reference change_request=CR-7K3F9Q
    codesdlc create-artifact --type TASK --title "Add JSON writer" --reference specification=SPEC-4M8T2X --reference plan=PLAN-9QH3ZB
    codesdlc create-artifact --type APPROVAL --title "Approve spec" --reference artifact_id=SPEC-4M8T2X
    codesdlc create-artifact --type APPROVAL --title "Validate change" --reference artifact_id=CR-7K3F9Q --stage human_validation

- `--type`: `AB`, `SPEC`, `PLAN`, `TASK`, `TEST-PLAN`, `REVIEW`, `APPROVAL`, or `REPORT` (or the type name, such as `specification`).
- `--reference field=ID`: a link to another artifact; repeat as needed. Required links are enforced: SPEC needs `change_request`; PLAN needs `change_request` and `specification`; TASK needs `specification` and `plan`; TEST-PLAN needs `specification`; REVIEW needs `change_request` and `specification`; REPORT needs at least one `related_artifacts`; APPROVAL needs `artifact_id`. Every referenced artifact must exist and have the right type.
- `--stage`: APPROVAL only. The approval stage defaults from the target (`specification`, `implementation_plan`, `test_plan`); an approval of a change request must name `workflow_profile` or `human_validation`.
- `--review-type`: REVIEW only, and required for it: `code` or `specification`. Only a completed code review satisfies the review stage of a change.

An APPROVAL draft is created as `pending` and tied to the target's current version. The command refuses when that version is already approved for the stage, or already has a pending request.

### Workflow

#### `codesdlc set-status <id> <status>`

Changes an artifact's status.

    codesdlc set-status TASK-C6R1VE in_progress
    codesdlc set-status CR-7K3F9Q closed --resolution completed

- The status must be valid for the artifact type (see `docs/artifact-standards.md`).
- `--resolution completed|rejected|deferred|cancelled` records why a change request was closed. Reopening a change request clears its resolution.
- Refused: setting `approved` on a SPEC, PLAN, or TEST-PLAN, and any change to an APPROVAL. Those come only from a recorded human decision (`record-approval`).

#### `codesdlc bump-version <id> --reason <text>`

Starts a new version of a SPEC, PLAN, or TEST-PLAN after a material change.

    codesdlc bump-version SPEC-4M8T2X --reason "Add the empty-list requirement" --author "Dev Agent" --status in_review

- Increments `version`, sets the status to `draft` (or `in_review` with `--status in_review`), and sets `updated_at`.
- Adds a row (version, date, `--author`, `--reason`) to the artifact's Version history table, adding the section if the artifact has none.
- Lists earlier approvals of the artifact, which stay as history. The new version is not approved; the command prints how to request a new approval.
- Refused: other artifact types, `superseded` or `rejected` artifacts, a missing `--reason`, and a pending approval request for the current version (have the approver decide it, or delete the unneeded draft, first).

The previous content remains in version control; the version history table and approval records trace each version.

#### `codesdlc record-approval <id> --decision approved|rejected|changes_requested`

Records a human decision on an artifact. Name the artifact, or a pending APPROVAL.

    codesdlc record-approval SPEC-4M8T2X --decision approved --comments "Scope approved."
    codesdlc record-approval CR-7K3F9Q --stage human_validation --decision approved
    codesdlc record-approval APPROVAL-2D8VKC --decision approved

Given an artifact, it uses the pending approval of the artifact's current version, or creates the approval record once the approver confirms. A change request without a pending approval needs `--stage human_validation` or `--stage workflow_profile`.

The command:

- refuses to run unless standard input and output are an interactive terminal, so scripts and AI agents cannot record approvals;
- refuses a decision when the target artifact's version no longer matches the version the approval request names, or when the approval is no longer pending;
- shows the approval stage and the exact artifact version, asks for the approver's name (suggesting `git config user.name`), and requires the approver to type `yes`;
- completes the approval record (approver, decision, date and time with time zone, comments) and appends a history row;
- on approval of a SPEC, PLAN, or TEST-PLAN, sets that artifact's status to `approved`.

A recorded decision is never changed; a new decision needs a new approval request.

### Viewing

#### `codesdlc list`

Lists artifacts by name, newest first, with ID, status, version, and file. Filter with `--type <type-or-prefix>` and `--status <status>`.

#### `codesdlc show <id>`

Shows an artifact's type, status, version, file, and its full content. `--related` adds the artifacts it links to and the artifacts that link to it.

#### `codesdlc search <text>`

Searches artifact metadata and full Markdown content. Filter with `--type` and `--status`.

#### `codesdlc status [change-request]`

With a change request ID, such as `codesdlc status CR-7K3F9Q`, shows each lifecycle stage with its artifacts, what is missing before the change can be closed, the approvals you can record now with their commands, and the next step with the agent skill, the command, or both. Exits with status 1 when the change breaks a workflow rule; unfinished work alone does not.

Without an ID, counts artifacts by status (optionally `--type`) and reports workflow-gate blockers for the whole project: missing approvals, tasks started before readiness, closed change requests missing required evidence, and per-change workflow-profile problems. Exits with status 1 when anything is blocked.

#### `codesdlc serve`

Serves a read-only web application for the project at `http://127.0.0.1:4317` until stopped with Ctrl+C. `-p, --port <port>` selects another port; `0` picks a free one. There is no login.

The pages are the dashboard, change requests, artifacts, decisions, validation, configuration, and help (the suggested workflow, and every command and skill). A change request opens on its progress: its artifacts by lifecycle stage, their approvals, what is still missing before it can be closed as completed, the approvals you can record now, and the next step with an agent prompt, a command, or both to copy. The pages never run commands. Pages update within a few seconds when project files change. HTML inside artifacts is shown as text and never run.

The pages use a JSON API, which is not a stable interface yet:

| Endpoint | Returns |
|---|---|
| `/api/project` | Project name, type, configuration path, and whether validation passes |
| `/api/status` | Artifact counts by status, workflow gate issues, and open, active, blocked, and approval-pending work, and recently updated artifacts |
| `/api/validation` | The issues `codesdlc validate` reports |
| `/api/config` | The configuration and its issues, and which project and documentation files exist |
| `/api/help` | Every command and agent skill, with a short explanation |
| `/api/changes` | Each change request's current stage and how much is left |
| `/api/artifacts?type=&status=&q=` | Artifacts, filtered and searched like `list` and `search` |
| `/api/artifacts/<ID>` | One artifact with its metadata, links in both directions, and Markdown source; for a change request, also its progress by stage |

Every response reflects the files as they are at that moment, and its `revision` increases when they change. The server listens only on this computer, has no write operations, and refuses requests from other websites. Because there is no login, other users and programs on the same computer can read the project through it while it runs.

### Validation

#### `codesdlc validate`

Validates the configuration (schema and configured paths) and then all artifacts: metadata, IDs, statuses, relationships, approval evidence, and workflow-profile gates for each change. `-c, --config <path>` selects a different configuration file. Validation never modifies files.

#### `codesdlc validate-artifacts`

Runs only the artifact part of `validate`.

### Maintenance

#### `codesdlc catalog rebuild`

Writes a generated catalog of every artifact and its links to the configured `catalog.path` (default `.codesdlc/internal/artifact-catalog.yml`). The catalog is never the source of truth and can be deleted and rebuilt at any time.

## 4. Interactive and non-interactive use

- `create-change-request` and `create-decision-record` prompt for their fields and also accept the same answers piped in, so agents and scripts can use them.
- `init` prompts unless `--yes` is given; `--yes` accepts detected defaults.
- All other commands take their input as arguments and options.
- `record-approval` is the one command with no non-interactive mode. It records a human decision, and accepting it from a script would let an agent approve its own work. The agent rules also forbid agents from running it, working around its terminal check, or editing approval records by hand.

Non-interactive use never bypasses a safety check.

## 5. Legacy configuration

Projects created before the rename may still use `sdlc/config/nodeweave.yml`. It is read only when `sdlc/config/codesdlc.yml` is absent. While it is in use, every command prints a deprecation warning to standard error; see `docs/configuration.md` §10 for migration.

## 6. Agent installation

Canonical skills and instructions are maintained in the codesdlc repository. `init` copies them into each selected agent's locations:

| Agent | Skills directory | Entrypoint |
|---|---|---|
| Codex | `.agents/skills/` | `AGENTS.md` |
| Claude Code | `.claude/skills/` | `CLAUDE.md` |

Additional agents can be supported through adapters. The methodology itself stays independent of agent-specific instructions.

## 7. File ownership

`init` records the content hash of every file it installs in `.codesdlc/internal/install-manifest.json`. On a later run it updates an installed file only if you have not changed it; customized or untracked files are preserved and reported as conflicts. Project files such as the configuration and your artifacts are never overwritten.

## 8. Exit codes

Commands exit with `0` on success and `1` on any failure, including validation failures, refused operations, and `status` finding blockers. Messages explain the cause.

## 9. Planned commands

These are designed but not implemented yet:

- `codesdlc doctor`: check the installation and environment (configuration, directories, installed skills, agent entrypoints, templates) and report errors, warnings, and information separately.
- `codesdlc update`: update installed framework files to a new version, preserving customizations and showing a summary before applying changes.
- More specific exit codes (for example, separate codes for invalid arguments, configuration errors, validation failures, and conflicts) and machine-readable validation reports for CI.
