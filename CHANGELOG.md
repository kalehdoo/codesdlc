# Changelog

All notable changes to codesdlc are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/). Until 1.0, minor versions may include breaking changes; they are called out under **Changed** or **Removed**.

## [Unreleased]

## [0.8.0] - 2027-01-01

Shows the approvals waiting for you, and makes sure a change gets its code review.

### Added

- The Progress tab and `codesdlc status <change request>` list every approval you can record now, with its command, above the next step. Before, an approval was shown only when it was the next step itself.
- `create-artifact --review-type code|specification`, required for reviews. It is recorded as `review_type`.

### Changed

- `create-artifact` refuses to request an approval when that version is already approved for the stage, or already has a pending request, and names the existing approval. This keeps an agent from asking again for something you have approved.

### Fixed

- Tables in documents keep IDs and dates on one line, and columns are no longer squeezed to a few characters.
- Unfinished tasks are no longer shown twice on the Progress tab and in `status`. They count as one thing left, such as "every task to be completed or cancelled (6 of 6 left)", above the list of tasks.
- `record-approval` with the start of an artifact ID, such as `record-approval SPEC-4M8`, uses the pending approval. Before, it overlooked existing approvals and created another.
- A specification review no longer counts as the code review of a change. Before, the code review step was skipped, and the change could be closed without one. Reviews without a `review_type` still count as code reviews, so existing projects stay valid. A change closed with only a review of another type now fails validation.

Run `codesdlc init` in existing projects to update the review skills.

## [0.7.0] - 2027-01-01

Lets several developers work on separate branches without clashing artifacts.

**Everyone on a project should upgrade at the same time.** Earlier versions reject the new IDs.

### Added

- `numbering.id_length` sets the length of the code in new IDs: 6 to 16 characters, 6 by default.
- Commands accept the start of an ID, in any case, such as `codesdlc status cr-7k3`. An ambiguous start is refused, with the matching IDs listed.
- A [team guide](https://github.com/kalehdoo/codesdlc/blob/main/docs/team-guide.md) for working with branches and pull requests.

### Changed

- **New artifacts get a random ID, such as `CR-7K3F9Q`, instead of the next number.** Existing artifacts with numbered IDs stay valid and keep their IDs.
- The file name of every new artifact includes its title, such as `SPEC-4M8T2X-customer-csv-export.md`.
- The web application and the CLI show names first, such as "CR: Customer CSV export", with the ID beside them, and list the newest first.
- Artifacts record the time they were created and updated, not only the date. Dates in existing artifacts stay valid.

### Removed

- The ID ledger and the registry indexes. `.codesdlc/internal/id-ledger.yml` and the `index.yml` files under `sdlc/registry/` are no longer written or read. codesdlc does not delete existing ones; you can.

## [0.6.0] - 2027-01-01

Shows which agent skill to use for the next step of a change.

### Added

- The next step of a change also names the agent skill that does it, with a prompt to copy, in the web application and in `status CR-0001`. Steps show the skill, the command, or both, whichever apply.

## [0.5.0] - 2026-12-31

Approve an artifact by its ID, check one change request from the terminal, and follow a workflow guide.

### Added

- `record-approval` accepts the ID of the artifact to decide on, such as `record-approval SPEC-0005 --decision approved`. It uses the pending approval for the current version, or creates the approval record when the approver confirms. `--stage` says what is being decided about a change request.
- `status CR-0001` shows where one change request stands: its stages, what is missing, and the next step.
- Web application: the Help page explains the suggested workflow step by step.
- Core API: `WORKFLOW_GUIDE`.

### Changed

- The `implementation` skill and agent rules require one pull request per change request, titled `<CR-ID>: <title>`, opened with the human's authorization. Run `codesdlc init` again to update skills you have not edited; `sdlc/AGENT_RULES.md` is never overwritten.
- Suggested next steps ask for an approval with one command instead of two.

## [0.4.0] - 2026-12-31

Makes the web application answer "what is next?", and adds a Help page.

### Added

- Web application: the change request list shows each change's current stage and how much is left, and a change's progress suggests the next step with the command to run.
- Web application: artifact IDs in documents are links, every artifact offers "Copy path" and "Open in VS Code", and priority and assignee are shown.
- Web application: a Help page lists every command, with an example and its options, and every agent skill.
- Core API: `describeChanges`, `listSkills`, and `remaining` and `nextStep` in change overviews. Catalog entries include `priority` and `assignedTo`.

### Fixed

- `create-artifact` no longer drops a title that mentions an artifact ID, such as "Approve SPEC-0002".

## [0.3.0] - 2026-12-30

Adds a read-only web application for browsing a project.

### Added

- `codesdlc serve` starts a read-only web application for the project on `127.0.0.1:4317`, with a dashboard, change requests, artifacts with search and links, decisions, validation, and configuration. Change requests show their progress by lifecycle stage and what is missing before they can be closed. It follows file changes and refuses requests from other websites.
- The web application's dashboard lists recently updated artifacts, and its configuration page shows which project and documentation files exist or are missing from the configuration.
- `codesdlc init --interface web` is now accepted. It installs the same files as `cli` and points to `codesdlc serve`.
- Catalog entries include `createdAt` and `updatedAt`.
- Core API: `ProjectStore`, an in-memory project view that follows file changes, `summarizeWork`, `recentArtifacts`, `describeProjectFiles`, and `describeChange` and `evaluateChangeCompletion`, which report what a change still needs.

## [0.2.0] - 2026-12-30

First release under the codesdlc name throughout. The CLI, configuration, and documentation in 0.1.0 still used the earlier name, NodeWeave.

### Changed

- `skills.source` is now `codesdlc`. The `nodeweave` value written by 0.1.0 is still accepted in `sdlc/config/nodeweave.yml`; change it when moving the settings to `sdlc/config/codesdlc.yml`.
- `init` now writes `sdlc/config/codesdlc.yml` instead of `sdlc/config/nodeweave.yml`, and keeps canonical skills in `.codesdlc/` instead of `.nodeweave/`. Re-running it on a 0.1.0 project adds the new skills and templates but keeps the existing agent instructions and skills, which need a manual review.
- The CLI commands now call shared core services; artifact folders are resolved in one place, so the catalog, validation, and creation always agree.

### Added

- **Project setup:** `codesdlc init` for greenfield and brownfield projects, with interactive and `--yes` modes. Re-running it preserves existing configuration, artifacts, and user-modified files. Installs agent instructions and skills for Codex and Claude Code.
- **Configuration:** `sdlc/config/codesdlc.yml`, validated against `schemas/codesdlc.schema.json`, with configurable artifact directories, template folder, workflow profile, and Git branching policy.
- **Artifacts:** templates and validation for change requests (CR), agent backlog items (AB), project and change decision records (PDR, CDR), specifications (SPEC), implementation plans (PLAN), tasks (TASK), test plans (TEST-PLAN), reviews (REVIEW), approvals (APPROVAL), and implementation reports (REPORT).
- **Creation commands:** `create-change-request`, `create-decision-record`, and `create-artifact`, which allocate project-wide IDs through a shared, locked ledger so IDs are never reused, apply the project's templates, check required links, and keep registry indexes in step.
- **Human approvals:** pending APPROVAL drafts tied to an exact artifact version, and `record-approval`, which records the approver's decision from an interactive terminal only.
- **Workflow:** `set-status` for status changes and closing change requests with a resolution; workflow profiles (`trivial`, `standard`, `high_impact`) with per-change overrides, approval gates, implementation readiness, and completion checks.
- **Navigation:** `list`, `show --related`, `search`, `status`, and `catalog rebuild`.
- **Validation:** `validate` and `validate-artifacts` check configuration, paths (including symlinks), metadata, IDs, statuses, relationships, registry indexes, and workflow gates.
- `codesdlc bump-version <ID> --reason` starts a new version of a specification, plan, or test plan after a material change, records a version history row, and keeps earlier approvals as history.
- A core API as the package's main export (`import { loadProjectCatalog, validateProject } from "codesdlc"`), with TypeScript types. It exposes the services the CLI uses: loading a project, catalog queries, creation, status, versions, validation, and initialization. Recording an approval decision stays CLI-only.
- **Skills:** 14 agent skills covering project and change discovery, request and specification review, requirements clarification, decision proposals, planning, ticket generation, test planning, implementation, code review, human validation preparation, and implementation reports. Each names the CLI commands for its activity.
- **Examples:** `examples/sample-project/`, a complete reference change, and `npm run demo`, an end-to-end walkthrough on a copy of it.

### Deprecated

- The legacy `sdlc/config/nodeweave.yml` configuration path. It is still read when `codesdlc.yml` is absent, with a warning; it will be removed only in a later breaking release announced in advance.

## [0.1.0] - 2026-12-23

First npm release, published from an early version of the project then named NodeWeave.

### Added

- `init` for greenfield and brownfield projects, with agent instructions and 10 skills for Codex and Claude Code.
- `create-change-request`, which assigns the next `CR-NNNN` ID and updates the registry indexes.
- `validate` and `validate-artifacts` for the project configuration, artifacts, and registry indexes.
