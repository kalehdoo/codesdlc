---
name: decision-proposal
description: Identify a decision that should be recorded and prepare it as a draft Project Decision Record (project-wide) or Change Decision Record (one change) for human review. Use when work depends on an architectural, technology, product, security, or convention choice that is not yet recorded.
---

# Decision Proposal

## Purpose

Turn an important choice into a durable, reviewable decision record so it is not lost in conversation. The agent prepares the proposal; an authorized human accepts or rejects it.

## When to use

Use when:

- a specification, plan, or implementation depends on a choice with lasting consequences (architecture, technology, data, security, product behavior, or project conventions);
- an accepted decision needs to be revisited or superseded;
- the same question keeps recurring and deserves one recorded answer.

## When not to use

Do not use this skill for a choice that is already recorded in an accepted decision; reference it instead. Do not use it for routine implementation detail that the plan can state. Do not use it to resolve a narrow requirement question for one artifact; use `requirements-clarification`.

## Required context

Review accepted and superseded PDRs and CDRs (`codesdlc list --type PDR`, `codesdlc list --type CDR`), the related change request and artifacts, project rules, and the relevant code and documentation. Confirm that no accepted decision already covers the choice.

## Procedure

### 1. Classify the decision

Decide whether it is project-wide (a PDR) or specific to one change request (a CDR). A choice that will constrain future changes is project-wide.

### 2. Frame the context

Describe the problem, constraints, forces, and why a decision is needed now. Cite evidence from the project.

### 3. Present options

Describe the realistic options with their benefits, costs, and risks. Mark your recommendation as a recommendation.

### 4. State the proposed decision and consequences

Write the proposed decision clearly, with its consequences for the codebase, operations, users, and future changes, including what becomes harder.

### 5. Create the draft record

Create the record with the CLI so it gets a stable ID and the project template. It starts as `proposed`.

### 6. Request the human decision

Ask the authorized human to review the proposal. If the record supersedes an earlier decision, link both with `supersedes` and `superseded_by` once the human accepts it.

## CLI commands

- Check for existing decisions: `codesdlc list --type PDR`, `codesdlc list --type CDR`, and `codesdlc search "<keywords>"`.
- Create the draft: `codesdlc create-decision-record --type pdr` (project-wide) or `codesdlc create-decision-record --type cdr` (asks for the change request ID). Both prompt for the title, creator, context, decision, and consequences, and accept the answers piped in.
- Only after the authorized human decides, record the outcome: `codesdlc set-status <PDR-or-CDR-ID> accepted` (or `rejected`). An agent must not mark a decision accepted on its own judgment.
- Check your work: `codesdlc validate`.

## Expected output

- The draft PDR or CDR ID and location, with status `proposed`.
- A short summary of the context, options, proposed decision, and consequences.
- Related artifacts and any decision it would supersede.
- The human decision still required.

## Governance

Follow `PROJECT_RULES.md`, `sdlc/AGENT_RULES.md`, active configuration, and artifact standards.

- A proposal is not a decision. Never mark a PDR or CDR accepted without an explicit decision by an authorized human.
- Never silently replace or edit an accepted decision; supersede it with a new record.
- Present options fairly; do not omit a viable option to steer the outcome.
- Do not act on a proposed decision as though it were accepted.

## Completion criteria

A draft decision record exists with clear context, options, a proposed decision, and consequences; it is linked to related artifacts; and the human decision required is stated.
