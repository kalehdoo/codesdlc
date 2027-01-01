# codesdlc Redesign Implementation Plan

This plan tracks the work to evolve NodeWeave into **codesdlc**, based on [`new-design.md`](new-design.md).

## Status key

- `[x]` Complete and verified in the repository.
- `[ ]` Not complete.
- **In progress** means some work exists, but the task or its exit criteria are not complete.

## Current summary

- **Phase 0 — Baseline and product decisions:** Complete. Decisions are recorded in [`phase-0-decisions.md`](phase-0-decisions.md); implementation of those decisions continues in Phase 1.
- **Phase 1 — Framework foundation:** Complete (exit criteria met; owner decision 2026-12-30). Naming/config alignment, artifact relationships, decision records, sample files, and substantial validation are implemented, and every creation command allocates IDs (through a shared ledger until Phase 7 replaced it). The remaining unchecked Phase 1 items are post-release improvements and do not block publishing. A 2026-12-30 review against `new-design.md` added previously untracked items, since partly completed: workflow-profile enforcement (done except high-impact controls), protected-artifact detection (later dropped), artifact version history, and test-case ID validation.
- **Phase 2 — Initialization:** Core greenfield/brownfield flows and agent selection are implemented; `--interface web` installs the same files and points to `codesdlc serve`.
- **Phase 3 — Agent integration:** Adapters and managed skill installation are implemented; the skills from design §9.3, including a separate `project-discovery`, exist and use the CLI; cross-agent consistency testing remains intentionally deferred.
- **Phase 4 — CLI workflow and artifact management:** In progress. Shared in-memory and persisted/rebuildable catalogs, `list`, `show`, `search`, `status`, and template-backed artifact creation are implemented; lifecycle readiness diagnostics and remaining migration/recovery tasks remain.
- **Phase 5 — Sample-project pilot and release:** In progress. The end-to-end demo runs on a copy of the sample project and in the test suite, and the package has been published to npm since 0.1.0; recording the pilot's remaining limitations is left.
- **Phase 6 — Read-only local web application:** Complete. The read-only server, its JSON API, and `codesdlc serve` are implemented, as is a React application covering every initial screen.
- **Phase 7 — Team support:** Complete. Short random IDs, so that developers working on separate branches do not create clashing artifacts. A test merges two Git branches that each take a change from request to approval.
- **Test suite:** 135/135 passing on macOS as of 2027-01-01 (`npm test`).

---

## Phase 0 — Baseline and product decisions

### Inventory the current application

- [x] Map the package layout, CLI commands, artifact formats, templates, tests, and current agent integrations.
- [x] Compare existing behavior with the product plan and identify reusable functionality.
- [x] Identify package, CLI, config, schema, documentation, and repository references that need renaming.

### Resolve design ambiguities before implementation

- [x] Confirm the canonical artifact directory layout and how the registry relates to artifact directories (see [`phase-0-decisions.md`](phase-0-decisions.md)).
- [x] Define the configuration contract, including the proposed Git branching policy and its validation requirements.
- [x] Specify initial artifact statuses, ID/version rules, required approval evidence, and protected-artifact behavior.
- [x] Decide which workflow-profile requirements are configurable and which are non-bypassable governance rules.

### Define migration and compatibility policy

- [x] Decide how existing NodeWeave configuration and artifacts transition to codesdlc without implicit moves or overwrites.
- [x] Preserve existing project data by default; the current config fallback reads the old config path without moving or rewriting it.
- [x] Define the compatibility window for old config paths and the policy for old package/executable names.
- [x] Record that a GitHub repository rename is an owner-operated external step, with URL/documentation updates afterward.

**Exit criteria — met:** The application inventory, migration/compatibility policy, artifact layout, configuration direction, artifact rules, and workflow governance decisions are recorded in [`phase-0-decisions.md`](phase-0-decisions.md).

---

## Phase 1 — Framework foundation

### Standardize codesdlc naming

- [x] Standardize the package identity and executable name as `codesdlc` (the package metadata was already named `codesdlc`; the CLI program name and related references are now aligned).
- [x] Rename the config and schema files used for new projects to `codesdlc.yml` and `codesdlc.schema.json`.
- [x] Update in-repository documentation, templates, tests, and internal references to use codesdlc naming.
- [x] Complete the GitHub repository rename (owner, 2026-12-30: `kalehdoo/codesdlc`) and update hosted URLs. The repository has no badges.
- [ ] Decide whether any old executable/package aliases are needed during a compatibility period.
- [ ] Fix structural issues in `new-design.md`: the mis-nested §7.2 directory tree (superseded by `phase-0-decisions.md` §1), §20/§21 lacking headings, and §10.2 not listing the implemented `create-decision-record` and `catalog rebuild` commands.

### Establish the shared core boundary

- **In progress** — config, artifact IDs/definitions, registry persistence, relationships, and workflow-gate checks now have shared core implementations; additional CLI operations still need to be moved onto them.
- [x] Centralize artifact types, prefixes, statuses, and ID parsing/sequencing in core.
- [x] Extract metadata relationship-reference collection into core and validate those references alongside body references.
- [x] Centralize root/year registry models, structural validation, empty-index creation, and year registration in `src/core/registry.ts`; use these helpers from creation, initialization, and validation.
- [x] Move atomic registry file writes into core and reuse them for CR creation and initialization.
- [x] Validate known relationship fields against target artifact types; missing references continue to be rejected.
- [x] Add workflow-gate validation using project workflow configuration and exact-version approval evidence, including readiness requirements before active task work.
- [x] Ensure all CLI commands call shared core services rather than duplicating business logic.
  - [x] Move business logic into core services. Validation, change-request and decision creation, artifact creation, status, versions, approvals, initialization, and project detection now live under `src/core/`; `src/commands/` only parses options, prompts, and prints.
  - [x] Replace six separate artifact-folder resolvers with one (`src/core/artifact-locations.ts`), used by the catalog, validation, and creation.
  - [x] Add shared services for what commands did inline: project loading (`project.ts`), catalog queries, relationships, search, and status summaries (`queries.ts`), catalog rebuild (`catalog-file.ts`), validation orchestration (`validation/project.ts`), and agent-list parsing.
  - [x] Split the 1,070-line artifact validator into file, registry, and approval modules.
  - [x] Publish the core as the package's main export (`src/core/index.ts`, `import … from "codesdlc"`) for the web application. Recording a human approval is deliberately excluded and stays CLI-only.
  - [x] Guard the boundary with `tests/architecture.test.js`: commands may not import `fs`, YAML, or non-core modules; core may not import CLI code, prompt, print, or exit.
  - [x] Resolve the project artifact-template directory from configuration: the new optional `artifacts.templates` (project-root-relative, default `sdlc/templates/artifacts`) is used by `init`, CR, PDR/CDR, and `create-artifact` creation through shared helpers in `src/core/config.ts`, and checked by config path validation.

### Finalize and implement configuration

- [x] Set `sdlc/config/codesdlc.yml` as the new-project default.
- [x] Align the schema with the template’s project-file mappings, catalog settings, and decision locations.
- [x] Add the `git.branching` section (design §20: `strategy`, `base_branch`, `branch_name`, `create`) to `templates/codesdlc.yml` and the sample-project config, and document it in `docs/configuration.md` §7. Initialization tests check the generated section.
- [ ] Decide whether brownfield `init` should detect the repository's default branch for `base_branch` instead of defaulting to `main`.
- [ ] Enforce the Git policy in the CLI (for example, branch checks in `status` or a branch-creation helper). Today agents apply it only through the agent rules, as design §20 anticipates.
- [x] Keep legacy v1 configuration shapes accepted where needed for compatibility.
- [x] Treat project paths as project-root-relative by default in the config template.
- [x] Keep existing `sdlc/config/nodeweave.yml` readable as a fallback without silently moving or rewriting it.
- [ ] Complete validation for every config field and all configured paths before artifact operations.
  - [x] Reject absolute paths, traversal outside the project/artifact roots, and symlink-resolved escapes for supported configured paths; guard selected config paths before reading them.
  - [x] Return resolved paths under the caller's project directory when the project itself is reached through a symlink (for example macOS `/var` → `/private/var`); previously, generated config mappings, decision paths, and validation messages became `../../private/...`. Regression-tested with an explicitly symlinked project.
  - [x] Apply validated custom artifact-directory mappings to artifact scanning and registry-index validation, including configured project/change decision locations.
  - [x] Apply custom artifact-directory mappings consistently across existing CLI operations.
    - [x] Change-request creation resolves its configured registry directory; regression-tested with a non-default location.
    - [x] Initialization reads an existing project config and creates artifact directories and CR/AB indexes at its configured locations; default initialization remains unchanged.
    - [x] PDR/CDR creation honors configured decision locations, covered by non-default path tests.
    - [ ] Any future artifact-creation commands must use the shared configured-path resolvers.
- [x] Finalize schema/version migration behavior and document it: version 1 only, reject unsupported versions, canonical config precedence, and read-only legacy fallback with no implicit migration.
- [x] Emit a deprecation warning when the legacy `sdlc/config/nodeweave.yml` fallback is used, as required before 1.0 by `phase-0-decisions.md` §4. Every CLI command prints it to stderr (via a `preAction` hook and `legacyConfigWarning` in `src/core/config.ts`) without changing behavior; documented in `docs/configuration.md` §10 and covered by CLI tests.

### Define artifact schemas and relationships

- [x] Establish metadata and status conventions for CR, AB, SPEC, PLAN, TASK, TEST-PLAN, PDR, CDR, REVIEW, APPROVAL, and REPORT. Common required fields and initial versions are checked across all templates; status tables match centralized definitions.
- [ ] Add and validate explicit parent and related-artifact references.
  - [x] Centralize required TASK `specification` and `plan` metadata references and reject missing or malformed IDs; existing typed-reference checks verify target types and existence.
  - [x] Require CR parents for SPEC and PLAN, a SPEC parent for TEST-PLAN, and existing PLAN/SPEC parents for TASK; verify target types and existence.
  - [x] Require REVIEW links to CR and SPEC and require REPORT to include at least one `related_artifacts` ID; AB references remain optional because source/change context varies.
- [x] Define sequential ID allocation and prevent reuse within each artifact type/prefix.
  - [x] CR allocation checks indexed/filed IDs across years; PDR/CDR allocation scans project Markdown before exclusive creation. Regression coverage includes an archived ID outside the configured decision folder.
  - [x] Add controlled allocators for the remaining artifact types and define deleted-artifact tombstone behavior. CR, PDR/CDR, and `create-artifact` creation all reserve IDs through the shared ledger (`src/core/id-ledger.ts`); reservations persist after deletion or failed creation and act as tombstones, documented in `docs/artifact-standards.md` §4. Regression tests cover CR and PDR/CDR non-reuse after deletion and a held ledger lock.
- [x] Tie approval records to the exact artifact version approved and validate the evidence (target type, ID, current version, human approver, decision, date/time, and timezone).
- [x] Define artifact version bumping and preservation of superseded versions and decision history (design §7.5). `codesdlc bump-version <ID> --reason` starts a new SPEC, PLAN, or TEST-PLAN version: it increments `version`, resets the status to draft or in_review, adds a Version history row, lists earlier approvals (kept as history), and refuses while an approval request for the current version is pending. Superseded content is preserved by Git history, consistent with the protected-artifact decision; accepted PDRs are superseded by new records, not revised.
- [ ] Validate that test cases inside test plans have stable IDs that are unique within each plan (design §7.5; the template uses `TC-001`, but nothing checks it).
- ~~Detect unauthorized changes to protected artifacts~~ — **Dropped (2026-12-30, owner decision):** automated detection is not needed. Protection of the original CR request text and approved artifact versions (design §6.1 and §12; `phase-0-decisions.md` §2) remains a rule that agents follow through the agent rules, with Git history as the record of changes.

### Enforce workflow profiles

- [x] Load `policies/workflow-profiles.yml` from the installed package (`src/core/workflow-profiles.ts`) and apply each change's profile in workflow-gate validation and `status`. Project `workflow` stage settings can only add requirements, never remove them. Artifacts are traced to their CR through metadata links; artifacts with no CR use the project default.
- [x] Support a per-change `workflow_profile` on the CR. A stricter profile applies directly; a weaker one only with an approved `workflow_profile` approval of the exact CR version, otherwise validation reports it and the project default applies (design §6.2; `phase-0-decisions.md` §3).
- [x] Scope readiness to the task's own specification: an approved test plan elsewhere in the project no longer satisfies it.
- [x] Check closed CRs for the artifacts their profile requires (approved SPEC, PLAN, and TEST-PLAN, completed tasks with none unfinished, completed REVIEW, `human_validation` approval of the CR, final REPORT). The new optional CR `resolution` field (`completed | rejected | deferred | cancelled`) exempts CRs closed without delivery.
- [x] Reduce the config template's `workflow` block to the profile, since spelled-out standard stages would apply to every change and block lighter per-change profiles. The sample project gained a human-validation approval (APPROVAL-0004) and `resolution: completed`.
- [ ] For `high_impact`, check risk assessment, independent review, and the policy's `additional_controls` (security review, impact analysis, rollback plan, release authorization). This first needs metadata conventions, for example an `independent` flag on REVIEW and required sections in PLAN.
- [ ] Decide how agent review (`require_agent_review`), ticket tracking, and `require_tests` should be evidenced and checked; they are defined in the profiles but not yet validated.

### Complete templates and decision records

- [x] Keep the CR intake template minimal and align the CLI prompts/rendering with its fields (`title`, `created_at`, `created_by`, `type`, `status`, and original request text).
- [x] Add or revise templates for every planned artifact type and install the complete template set into initialized projects.
  - [x] Add a CDR template and align PDR metadata with shared conventions; install both under the project artifact-template directory.
  - [x] Add the validator-required initial version to all 11 artifact templates and guard against omissions in tests.
- [ ] Implement PDR and CDR creation and relationship rules.
  - [x] Require CDR-to-CR links, validate decision supersession links against the same decision type, and retain optional cross-artifact references.
  - [x] Add a PDR/CDR creation command using configured decision locations, templates, CDR-to-CR existence checks, sequential project-wide IDs, and exclusive file creation.
- [x] Update CR templates to support optional plural `related_artifacts` references without adding an intake prompt; new CRs default to an empty list.

### Harden validation and tests

- [x] Add a regression test that initializes a new project and validates its generated config.
- [x] Add `examples/sample-project/` as user-facing reference data, include it in the npm package, and validate it in the automated test suite.
- [x] Centralize artifact type/prefix/status definitions in core and add CDR recognition; the sample covers CR, CDR, SPEC, PLAN, TASK, TEST-PLAN, REVIEW, APPROVAL, REPORT, and PDR.
- [x] Align artifact-template date keys with validator conventions (`created_at` / `updated_at`; approval records retain their approval-specific fields).
- [ ] Validate all artifact metadata, paths, IDs, statuses, and relationships.
- [ ] Detect missing files, broken references, duplicate IDs, and inconsistent workflow state across artifact types.
  - [x] Closed CRs are checked for missing required artifacts and unfinished tasks, according to their workflow profile.
- [ ] Add comprehensive automated coverage for valid and invalid configurations, artifacts, and relationships.

**Exit criteria — met (2026-12-30, owner decision):** A brownfield project can initialize; users can create CRs and related artifacts; configuration supports alternate layouts; and artifact relationships validate through agent-independent core services.

- Brownfield initialization: `init --template brownfield` is covered by tests that preserve existing files and directories, and was verified from the packed tarball.
- Creating CRs and related artifacts: `create-change-request`, `create-decision-record`, and `create-artifact` cover every artifact type, with IDs from the shared ledger; the demo exercises all of them.
- Alternate layouts: configured artifact directories and template folder are honored by every command and tested with non-default paths.
- Relationship validation: `validate` checks references, required links, registry indexes, approvals, and workflow gates without depending on any agent. The code lives in `src/core` and is exported as the package's core API.

**Post-release follow-up.** The unchecked items above do not block publishing. Open-ended items ("validate all artifact metadata…", "detect missing files…", "comprehensive automated coverage") are ongoing quality work rather than release gates. The concrete follow-ups are: high-impact additional controls; evidence for agent review, ticket tracking, and `require_tests`; test-case ID validation; CLI enforcement of the Git policy and default-branch detection for `base_branch`; the `new-design.md` structural fixes; and the decision on old executable/package aliases.

---

## Phase 2 — Greenfield and brownfield initialization

### Greenfield initialization

- [x] Create the configured directory structure, starter docs, templates, indexes, and default configuration.
- [x] Install selected agent instructions and skills.
- [x] Validate the initialized project.

### Brownfield discovery

- [x] Detect existing documentation paths, common project files, engineering instructions, supported agent instruction files, and project markers; report findings during `init` without modifying them.
- [x] Present detected project and selected-agent files for mapping during interactive `init`; `--yes` uses detected paths as defaults, and mappings are constrained to the project root.
- [x] Preserve existing project files and never overwrite documentation without explicit permission; regression tests cover README, project rules, agent instructions, and legacy config.
- [x] Write confirmed mappings into a newly created config and validate the generated config; existing config and detected business/source files remain untouched.

### Interface selection

- [x] Support `codesdlc init --interface cli`; `--interface web` was reserved until the local UI existed and is now accepted.
- [x] Ensure selecting the web interface includes CLI functionality rather than replacing it.

**Exit criteria:** Both initialization paths are safe and covered by tests, including projects with existing files and non-default layouts.

---

## Phase 3 — Agent integration

- [ ] Maintain canonical methodology and focused skills in the codesdlc repository.
  - [x] Add the skills design §9.3 lists that did not exist: `requirements-clarification`, `human-validation-preparation`, and `decision-proposal` (decision record preparation). Fourteen skills exist, including `project-discovery`; `ticket-generation` covers task generation.
  - [x] Make project discovery its own skill (decided 2026-12-30 by the project owner): `project-discovery` covers anything about the project, not only a change (onboarding, questions, brownfield context). `change-discovery` reuses its findings.
  - [x] Teach the agents the CLI: every skill has a `## CLI commands` section and names the real command at each deterministic step (`create-artifact` with its required links, `set-status`, APPROVAL drafts for human decisions, `validate`). The `AGENTS.md` template has a command quick reference, and both agent-rules files require creating artifacts and changing statuses through the CLI rather than by hand. The skill test requires the section and checks that every `codesdlc <command>` named in skills and agent instructions exists.
- [x] Add the Git branching rules from design §20 to the canonical agent rules (`sdlc/AGENT_RULES.md`) and the installed template (`templates/sdlc-agent-rules.md`, §11). Agents must check the current branch and working tree before changing code, follow the configured branching policy, request approval before creating a branch when required, preserve uncommitted work, and never switch branches, commit, or push without authorization. Initialization tests check that the installed rules include them.
- [x] Reference the Git branching rules from the `implementation` skill so agents meet them at the point of changing code.
- [x] Define each skill’s purpose, use conditions, inputs, outputs, constraints, and applicable references; a structural regression test checks all canonical skills.
- [x] Add Codex and Claude Code adapter definitions for their instruction entry points and skill install paths; test each adapter’s installation layout.
- [x] Install and reinitialize managed adapter/skill files using content hashes; preserve user-modified or untracked files and report conflicts.
- [ ] Test that supported agents produce consistent artifact structures and preserve approval gates.

**Exit criteria:** One project works with both initial agents, and agents cannot bypass required human approvals.

---

## Phase 4 — CLI workflow and artifact management

- [ ] Preserve and improve `init`, `create-change-request`, `validate`, and `validate-artifacts` under the `codesdlc` executable.
- [ ] Implement `create-artifact`, `list`, `show`, `search`, and `status` using shared core services.
  - [x] Add shared artifact-catalog reading and `list` with type/status filters; tested against the reference project (now 13 artifacts).
  - [x] Add `show <id>` to display the original artifact from the shared configured catalog; duplicate and missing IDs are reported.
  - [x] Add `create-artifact` for template-backed non-CR/non-decision artifact types. It uses configured paths and templates, safely allocates IDs, checks required parent references and supplied references, handles REPORT `related_artifacts`, and ties pending APPROVAL drafts to the current exact artifact version. Stale frontmatter references are removed and body example IDs become placeholders so they cannot be mistaken for live links.
  - [x] Add `search` across artifact metadata and full Markdown contents, with optional type and status filters.
  - [x] Add `status` summary by artifact status, with optional type/prefix filtering.
- **In progress** — Add safe ID allocation, registry/index maintenance, relationship navigation, and filtering.
  - [x] Add `show <id> --related` for outgoing and incoming catalog relationships.
  - [x] All artifact creation (`create-artifact`, `create-change-request`, `create-decision-record`) reserves IDs in `.codesdlc/internal/id-ledger.yml` before writing, under an allocation lock; ledger reservations survive artifact deletion.
  - [ ] Reconcile registry indexes with artifact files and the ledger (for example, report or rebuild index entries that are missing or point at deleted files).
  - [ ] Decide whether allocation should briefly wait for a held ledger lock instead of failing immediately, now that every creation command shares it.
- [ ] Build a rebuildable catalog for IDs, types, titles, statuses, versions, paths, relationships, and cross-references.
  - [x] Build an in-memory catalog from configured directories with IDs, types, titles, statuses, versions, paths, and metadata relationships.
  - [x] Add `codesdlc catalog rebuild` to atomically persist a YAML catalog at the configured path (or safe default), and include artifact IDs referenced in Markdown bodies.
- [x] Add approval management (design roadmap Phase 3): `codesdlc record-approval <APPROVAL-ID> --decision approved|rejected|changes_requested` records a human decision on a pending draft with approver, decision, time zone-qualified time, and a history row, refusing stale versions and already-decided records. It runs only in an interactive terminal (no bypass flag), and the agent rules forbid agents from running it. Approving a SPEC, PLAN, or TEST-PLAN also sets its status to approved. `create-artifact --type APPROVAL` gained `--stage` for change-request approvals (`workflow_profile`, `human_validation`).
  - [x] Fixed three `create-artifact` bugs found while building it: the new artifact's own `id` was deleted with the template's example IDs (so the catalog ignored created artifacts), nested example links such as `related_artifacts` were kept, and the ID was reserved before input checks, so rejected requests used up IDs. Dates now use the local calendar day.
- [x] Apply shared workflow readiness and exact-version approval checks in validation and `status`; status reports blockers using the full catalog even when artifact counts are type-filtered. Keep deferred work separate from approved scope.
- [ ] Improve migration/recovery diagnostics and support rebuilding generated indexes without modifying source artifacts.

**Exit criteria:** Users can manage and trace the lifecycle from the CLI, rebuild the catalog, and detect structural and governance issues.

---

## Phase 5 — End-to-end pilot on the sample project and release

The pilot uses the existing reference project, `examples/sample-project/`, in place of a separate brownfield project (design §18 item 10 named the Nodeberries project). The same project then serves as the codesdlc demo. The committed project remains the regression fixture, and its contents are asserted by the tests, so demo runs work on a copy and never change it.

The demo is for developers evaluating codesdlc. It should cover as many use cases as possible, so they can relate the features to their own work: every artifact type and creation command, approvals and rejections, gates blocking work, per-change workflow profiles, decision records, the deferred-work backlog, catalog navigation (`list`, `show --related`, `search`, `status`, `catalog rebuild`), and validation catching real mistakes.

- [x] Add a repeatable demo, `examples/demo/run-demo.mjs` (`npm run demo`), that copies `examples/sample-project/` to a scratch directory and runs the real CLI there in 32 narrated, self-checking steps. A second change request (CR-0002, JSON export) goes from intake to closure with a PDR and CDR, a spec approved as version 2 after changes were requested, a plan, a test plan, a task, a backlog item, a review, a report, and human validation.
- [x] Include re-initialization: `init` adds Codex and Claude Code support to the copy, and a second run preserves a customized `AGENTS.md`.
- [x] Show governance working: an agent's self-approval refused, readiness blocking a started task, an early close rejected, a weaker per-change `workflow_profile` rejected until approved, a rejected request, a stricter profile, and validation catching a broken link, an unapproved version change, a stale approval request, and an agent running `record-approval`.
- [x] Run the demo in the automated test suite (`tests/demo.test.js`) and document it in `examples/sample-project/README.md` and the main README.
- [x] Fix pilot gaps found while building the demo:
  - `create-artifact` never added backlog items to the agent-backlog index, so every AB created through the CLI failed validation.
  - Changing a CR or AB status meant editing the artifact and its index by hand. New `codesdlc set-status <id> <status> [--resolution]` updates both, and refuses statuses that need a recorded human approval.
  - `create-decision-record` lost piped answers and exited successfully without creating anything; it now reads answers like `create-change-request` and fails clearly when input ends early.
  - Any approval of an earlier artifact version was a validation error, so revising an artifact after a decision broke the project. Decided approvals of earlier versions are now kept as history; only a pending request for a superseded version is reported (stale).
- [ ] Record remaining limitations from the pilot. (The demo's hand-edited version bump is now `codesdlc bump-version`; it still edits `version` by hand only to show validation catching that mistake.)
- [ ] Verify package metadata, executable naming, install instructions, and release documentation.
  - [x] Rewrite `docs/cli-design.md` as an accurate reference for every implemented command, with planned commands (`serve`, `doctor`, `update`) listed separately.
  - [x] Add `CHANGELOG.md` (Keep a Changelog format, with the 0.1.0 contents) and remove `adapters/` from `package.json` `files`; adapters are defined in code (now `src/core/init/adapters.ts`).
  - [x] Add package metadata (repository, homepage, bugs, keywords), a `prepack` build, and exclude source maps from the package. `tests/package.test.js` checks that `files` entries exist and that the packed contents include what the CLI needs at runtime and exclude `src/`, `tests/`, `docs/`, and source maps.
  - [x] Verify the packed tarball installs and works: `codesdlc --version`, brownfield `init --yes` with both agents, `validate`, and the bundled demo.
  - [x] Fix `init` installing a hardcoded list of 10 skills; it now installs every canonical skill, so the four skills added later reach projects. A test checks every agent's skill folder.
  - [x] Add installation instructions to the README, refresh its status and repository structure, and add a maintainer release checklist (`docs/development/releasing.md`).
  - [x] Update the repository URLs in `package.json` after the GitHub repository rename (now `kalehdoo/codesdlc`).
- [x] Publish only after the Phase 1 exit criteria are met. (Met 2026-12-30, then 0.2.0 was published; publishing is an owner action following `docs/development/releasing.md`.)

---

## Phase 6 — Read-only local web application

The web application stays read-only (owner decision, 2026-12-31). Editing belongs in an IDE and the CLI, and approvals are recorded only by a person in a terminal.

### Server and frontend

- [x] Add Fastify and React/Vite/TypeScript around shared core services.
  - [x] Fastify server with a read-only JSON API (`src/server/app.ts`), documented in `docs/cli-design.md`.
  - [x] React/Vite/TypeScript frontend (`web/`) with a collapsible sidebar and breadcrumbs, built into the npm package and served by the same server. React and Vite are build-time dependencies only.
- [x] Add the `codesdlc serve` command, and enable `init --interface web` once the UI exists.
- [x] Bind to `127.0.0.1`, default port `4317`. The address is deliberately not configurable.
- [x] Restrict filesystem operations to the selected project and validate paths, including symlinks.

### Initial read-only screens

- [x] Project dashboard: open, active, blocked, and approval-pending work.
- [x] Change requests: list, filter, detail, status, and associated artifacts.
- [x] Artifact explorer: browse, search, inspect metadata/relationships, and open original files. (The original is shown as read-only source, with a link that opens it in VS Code.)
- [x] Change detail: artifact hierarchy and missing/pending items. `describeChange` applies the requirements validation enforces on closed changes to changes in any status. High-impact additional controls are not checked, and the page says so.
- [x] Project decisions: PDRs and related CDRs.
- [x] Configuration: settings, path validation, and detected project-file mappings.
- [x] Show validation issues in the UI. Files too malformed to catalogue appear only there, so the explorer must not look complete without them.
- [x] Recent activity on the dashboard (design §11.2), from the dates recorded in artifacts.

### Synchronization and safety

- [x] Build an in-memory catalog (`ProjectStore`).
- [x] Refresh the catalog and the UI after external file changes. Each request compares file details with the last scan, instead of running a file watcher, and the UI polls `revision` every two seconds.
- [x] Read project content from files and reuse CLI validation logic.
- [x] Refuse cross-origin requests and unexpected `Host` headers. This covers reads as well as future writes, because DNS rebinding would otherwise let a website read the project.
- [x] Render artifact Markdown safely, without running HTML or scripts embedded in it.
- [x] Keep the initial UI read-only; do not add editing or approval actions in this phase.

**Exit criteria — met:** Users can browse and search without the CLI, external changes appear in the UI, and project files remain authoritative.

---

## Phase 7 — Team support

**Goal:** Two or more developers create artifacts on separate branches and merge them without renumbering anything.

**Problem (reproduced with two Git branches, 2027-01-01):** each developer's CLI takes the next number from local files, so both create `SPEC-0005`.

- Artifacts with the same file name conflict in Git, and choosing one side loses the other document.
- Change request files include the title, so two requests with the same ID merge without a conflict on the documents. `validate` reports the duplicate.
- Keeping one developer's specification and the other's approval makes the approval count for a document its approver never saw, and `validate` passes.
- `index.yml` and `id-ledger.yml` can conflict even when the IDs differ.

### Design (owner decision, 2027-01-01)

- New IDs are the type prefix and a short random code, such as `CR-7K3F9Q`, for every project. There is one format, not a separate team mode.
- One setting, `numbering.id_length`, sets the code length for all types: 6 to 16, default 6. Use 8 when expecting more than a few thousand artifacts of one type. Changing it affects only new IDs.
- People see names first, such as "CR: Customer CSV export", with the ID beside them. Links between artifacts always use the ID, because titles can change and repeat.
- One clean system for everything new. Support for numbered IDs such as `CR-0005` is limited to reading them: existing artifacts stay valid and are never converted, but nothing creates numbered IDs any more. There is no setting for the old style and no conversion tool.
- The artifact files are the only record. The ID ledger and the registry indexes are removed, not kept alongside the new IDs.

### IDs

- [x] Generate codes with a cryptographic random source from 32 unambiguous uppercase characters (no I, L, O, or U). Include at least one digit, so that words such as `SPEC-REVIEW` are not read as IDs. Pick another code when one is already used in the project.
- [x] Add `numbering.id_length` to the schema, template, and `docs/configuration.md`. It is optional, so existing configurations stay valid. Reject values outside 6 to 16.
- [x] Accept both formats, and any code length from 6 to 16 whatever the setting, in validation, references, and links. Define the ID pattern once, with numbered IDs as one alternative in it; it is now repeated across the core and the web application.
- [x] Accept the first characters of an ID in commands (`codesdlc status CR-7K3`), ignoring case. Refuse an ambiguous start and list the matches. Artifact files always hold full IDs.

### Names and order

- [x] Include the title in the file name of every new artifact (`SPEC-4M8T2X-customer-csv-export.md`). Renaming a title does not rename the file.
- [x] Show the type and title first, with the ID beside them, in the web application and CLI output.
- [x] Record the creation time with its time zone, not only the date. Sort lists by it, and use it wherever the order of IDs now means "latest", including the next-step logic. Artifacts that have only a date keep working.

### Shared files

- [x] Delete the ID ledger and the next-number logic. Random codes need no record of past IDs.
- [x] Delete the registry indexes (`index.yml` for change requests and the agent backlog): stop creating, updating, and validating them, and read change requests and backlog items from their files.
- [x] Ignore `id-ledger.yml` and `index.yml` files that existing projects have committed. Never delete them automatically; the changelog says they can be removed.

### Documentation and tests

- [x] Update `phase-0-decisions.md` §2 (sequential IDs), `artifact-standards.md`, `artifact-validation.md`, skills, agent rules, templates, examples, and the Help page.
- [x] Add a guide for teams: pull before creating, run `validate` on every pull request, and how to resolve a clash between older numbered IDs.
- [x] Test with two Git branches that create every artifact type and merge without conflicts, and with a project that mixes old and new IDs.

**Not planned:** full UUIDs (too long to type and read), developer-specific prefixes, a length for each type, a renumbering or conversion command, and removing support for the legacy `nodeweave.yml` configuration, which is a separate cleanup.

**Exit criteria:** Two branches that each take a change from request to approval merge without conflicts in codesdlc files, `validate` passes afterwards, and projects with numbered IDs keep working unchanged.

---

## Cross-cutting acceptance criteria

- [ ] Existing project files are preserved unless the user explicitly authorizes changes.
- [ ] CLI and UI use the same core rules and validation.
- [ ] Required human approval gates cannot be bypassed by agents or interfaces.
- [ ] Generated indexes and catalogs are rebuildable from authoritative artifacts.
- [ ] Tests and reports distinguish executed checks from checks that were not run.
- [ ] Security-sensitive filesystem and local-server behavior is covered by tests.
