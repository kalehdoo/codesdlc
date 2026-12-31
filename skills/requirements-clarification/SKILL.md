---
name: requirements-clarification
description: Resolve specific open questions or ambiguities that block a specification, plan, task, or test plan by asking the human focused questions and recording the answers durably. Use when work is stalled on a concrete unresolved requirement.
---

# Requirements Clarification

## Purpose

Resolve a specific, known gap in the requirements so that work can continue on a sound basis. The outcome is a recorded human answer, traced to the artifact that needed it, rather than an assumption made by an agent.

This skill differs from `change-discovery`, which builds a shared understanding of a whole request. Clarification targets one or a few concrete questions that arise later, during specification, review, planning, test design, or implementation.

## When to use

Use when:

- a specification, plan, task, or test plan cannot be completed without a decision the artifacts do not answer;
- a review found an ambiguity or contradiction that needs the human to resolve;
- implementation reveals that a requirement can reasonably be read in more than one materially different way.

## When not to use

Do not use this skill to re-run discovery for a poorly understood request; use `change-discovery`. Do not use it to make a project-wide decision; use `decision-proposal`. Do not use it to obtain approval of an artifact; approvals are requested with an APPROVAL draft and recorded by the human.

## Required context

Review the artifact that raised the question and its exact version, the originating change request, related specifications and decisions (`codesdlc show <ID> --related`), accepted PDRs, project rules, and the relevant code or documentation. Check whether the answer already exists before asking.

## Procedure

### 1. State the question precisely

Identify the artifact, requirement, or acceptance criterion affected, what is unclear, and why it matters. Separate the question from your preferred answer.

### 2. Check existing sources

Search the project's artifacts, accepted decisions, documentation, and code for an existing answer. If one exists, cite it and do not ask the human again.

### 3. Prepare options

Where useful, present a small number of concrete options with their consequences for behavior, scope, risk, tests, and schedule. Mark a recommendation as a recommendation.

### 4. Ask focused questions

Ask the smallest set of questions that resolves the gap. Avoid long questionnaires. Do not proceed on an assumption when the answer materially affects the outcome.

### 5. Record the answer

Record the human's answer durably and trace it to the affected artifact:

- When the answer is a decision about this change, record it as a change decision record.
- When the answer changes a draft artifact, update that artifact and reference the clarification.
- When the answer changes an approved artifact, start a new version with `codesdlc bump-version` and request a new approval; do not edit an approved version in place.

### 6. Confirm and continue

Summarize the recorded answer, the artifacts updated, and any follow-up needed, then return to the activity that was blocked.

## CLI commands

- Find existing answers: `codesdlc search "<keywords>"` and `codesdlc show <ID> --related`.
- Record a decision about the change: `codesdlc create-decision-record --type cdr` (the human or agent supplies the title, the change request ID, context, decision, and consequences).
- After revising an approved specification, plan, or test plan, start a new version with `codesdlc bump-version <ID> --reason "<the clarification>" --status in_review` and request a new approval with `codesdlc create-artifact --type APPROVAL --title "Approve <ID> version <n>" --reference artifact_id=<ID>`. Never run `codesdlc record-approval` yourself.
- Check your work: `codesdlc validate`.

## Expected output

- The question, its context, and the affected artifact and version.
- The human's answer, who gave it, and when.
- Where the answer is recorded (CDR ID or updated artifact and version).
- Any follow-up work or approvals now required.

## Governance

Follow `PROJECT_RULES.md`, `sdlc/AGENT_RULES.md`, active configuration, and artifact standards.

- Never invent an answer or present an assumption as a confirmed requirement.
- Do not rewrite the human-authored change request; record clarifications separately.
- Do not change an approved artifact in place; version it and request renewed approval.
- Do not treat a casual or ambiguous reply as a decision; confirm it.
- Escalate project-wide implications through `decision-proposal`.

## Completion criteria

The question is answered by an authorized human, the answer is recorded and traceable to the affected artifact, required follow-up approvals are requested, and the blocked activity can continue.
