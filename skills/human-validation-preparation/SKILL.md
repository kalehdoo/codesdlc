---
name: human-validation-preparation
description: Prepare a completed change for human validation. Assemble the acceptance criteria, evidence, and steps a human needs to check the result, then request the validation decision as an APPROVAL draft. Use after implementation, testing, and review, before closing a change request.
---

# Human Validation Preparation

## Purpose

Make it easy for the responsible human to validate a completed change against its agreed acceptance criteria, and to record their decision as evidence. The agent prepares; the human validates and decides.

## When to use

Use when implementation is complete, required tests have run, the required review is complete, and the change's workflow profile requires human validation before the change request can close.

## When not to use

Do not use this skill while tasks are unfinished, required tests have not run, or material review findings remain open; finish or report those first. Do not use it to record the human's decision: the human records it with `codesdlc record-approval`.

## Required inputs

- The change request and its current version.
- The approved specification and its acceptance criteria.
- Completed tasks, test results, and the review record.
- The implementation report, or the evidence it will contain.
- Known limitations, deviations, and deferred work.

## Procedure

### 1. Confirm readiness

Check that tasks are completed or cancelled, required tests ran with recorded results, and the review is complete without open material findings. If something is missing, report it instead of requesting validation.

### 2. Build the validation checklist

For each acceptance criterion, describe how the human can check it, the expected result, and the evidence already available (test results, screenshots, logs, review findings). Mark criteria that could not be verified.

### 3. Describe how to try it

State the environment, data, access, and steps needed to exercise the change. Keep it short and concrete.

### 4. Surface limitations and risks

List known limitations, deviations from the plan, deferred backlog items, and residual risks, so the human decides with full information.

### 5. Request the decision

Create the human-validation approval draft for the change request and ask the human to review and record their decision.

### 6. Hand off

Present the checklist, where to find the evidence, and the exact command the human runs. Do not close the change request until the decision is recorded.

## CLI commands

- Gather evidence: `codesdlc show <CR-ID> --related` and `codesdlc status`.
- Request the decision: `codesdlc create-artifact --type APPROVAL --title "Validate <CR-ID>" --reference artifact_id=<CR-ID> --stage human_validation`.
- The human records it in their own terminal: `codesdlc record-approval <APPROVAL-ID> --decision approved|rejected|changes_requested`. Never run this command yourself, work around its interactive-terminal check, or edit the approval record.
- After an approved validation and a final report: `codesdlc set-status <CR-ID> closed --resolution completed`, then `codesdlc validate`.

## Expected output

- A validation checklist mapping each acceptance criterion to how to check it and the available evidence.
- Steps, environment, and data needed to try the change.
- Known limitations, deviations, deferred work, and risks.
- The ID of the pending human-validation approval draft and the command the human runs.

## Governance

Follow `PROJECT_RULES.md`, `sdlc/AGENT_RULES.md`, active configuration, and artifact standards.

- Human validation is a human decision. Never record, infer, or imply it.
- Do not claim a criterion is met unless it was verified; mark unverified criteria.
- Do not hide failed, skipped, or unavailable checks.
- Do not close the change request before the decision is recorded.
- If the human requests changes, return the affected tasks to `in_progress` and keep the findings visible.

## Completion criteria

The human has a complete, honest validation package, a pending human-validation approval draft exists for the change request's current version, and the next step (the human's decision) is clear.
