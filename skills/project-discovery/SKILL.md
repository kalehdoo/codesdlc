---
name: project-discovery
description: Build an evidence-based understanding of the project itself (purpose, technology stack, structure, dependencies, conventions, documentation, SDLC state, and how to build, run, and test it) without requiring a proposed change. Use when onboarding to a project, answering questions about it, or establishing context before other work.
---

# Project Discovery

## Purpose

Understand the project as it actually is: what it does, how it is built, how it is organized, how it is run and tested, which conventions and decisions govern it, and where its SDLC work stands.

The outcome is an accurate, sourced picture of the project that the human and other skills can rely on. This skill does not propose, specify, or implement changes.

## When to use

Use this skill when:

- starting work in a project for the first time, or after a long gap;
- a human asks how the project works, where something lives, or why it is built a certain way;
- `codesdlc init` has just been run on an existing (brownfield) project and its context is not yet documented;
- another skill needs project context that is not already established;
- project documentation may be missing, outdated, or contradicted by the code.

## When not to use

Do not use this skill to:

- understand a specific proposed change; use `change-discovery`, which may build on this skill's findings;
- review a specification, plan, or code change;
- make or recommend decisions as though they were accepted; use `decision-proposal`;
- change code, configuration, or documentation without a separate authorized request.

If the needed context is already known and current, summarize it instead of repeating the investigation.

## Required context

Start with what the human asked and what is already documented. Inspect, as applicable:

1. `AGENTS.md`, `CLAUDE.md`, or other agent entry points.
2. `PROJECT_RULES.md`, `sdlc/AGENT_RULES.md`, and `sdlc/config/codesdlc.yml`.
3. `README` files, `product.md`, `design.md`, `architecture.md`, and documentation under `docs/`.
4. Accepted PDRs.
5. Package manifests, lock files, build and CI configuration, and environment examples.
6. Source layout, entry points, tests, schemas, APIs, and migrations.
7. Existing SDLC artifacts: open change requests, specifications, tasks, and backlog items.
8. Version-control history, when it explains how the project evolved.

Not every source exists in every project. Do not invent the contents of a missing source.

## Procedure

### 1. Clarify the purpose

Determine what the human needs to know: a broad overview, a specific area, or context for later work. Scope the investigation to that need.

### 2. Read the documented picture

Read the project's own description of itself: product, design, architecture, rules, and accepted decisions. Note what is documented and how recently.

### 3. Inspect the actual project

Confirm the documented picture against the code and configuration:

- languages, frameworks, runtime versions, and key dependencies;
- structure, main components, and how they connect;
- entry points, interfaces, data stores, and external integrations;
- how to install, build, run, test, lint, and deploy;
- established patterns and conventions in code and tests.

### 4. Review SDLC state

Summarize where governed work stands: open change requests, work in progress, blocked tasks, pending approvals, and deferred backlog items.

### 5. Identify gaps and inconsistencies

Record where documentation is missing, outdated, or contradicted by the code, and where conventions are unclear or inconsistent. Do not resolve them by guessing.

### 6. Report

Present findings with sources (file paths, commands, artifact IDs). Distinguish observed facts from inferences and open questions.

## CLI commands

- Review SDLC state: `codesdlc status`, `codesdlc list` (optionally `--type CR`, `--type TASK`, `--type AB`, `--type PDR`), and `codesdlc show <ID> --related`.
- Find information in artifacts: `codesdlc search "<text>"`.
- Check governance health: `codesdlc validate` reports configuration and artifact problems worth surfacing.
- If findings deserve follow-up, propose them to the human. Record a useful improvement only when asked: `codesdlc create-artifact --type AB --title "<idea>" --reference source_change_request=<CR-ID>` when it relates to a change, or as a new request through `codesdlc create-change-request` with the human's own words.

## Expected output

- A concise overview scoped to the human's need: purpose, stack, structure, and key components.
- How to build, run, and test the project, as verified or as documented (say which).
- Governing rules, conventions, and accepted decisions that apply.
- Current SDLC state, when relevant.
- Documentation gaps, inconsistencies, and open questions.
- Sources for each finding.

## Governance

Follow `PROJECT_RULES.md`, `sdlc/AGENT_RULES.md`, active configuration, and artifact standards.

- Discovery is read-only. Do not change code, configuration, documentation, or artifacts unless separately authorized.
- Do not run commands that modify state, call external services, or require secrets without the human's permission.
- Do not present inferences or assumptions as verified facts.
- Do not invent documentation, decisions, or history that the project does not contain.
- Respect access boundaries and do not expose secrets found in the repository.

## Completion criteria

The human's question is answered or the needed context is established, findings are sourced, gaps and uncertainties are stated, and no unauthorized changes were made.
