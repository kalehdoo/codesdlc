---
name: implementation
description: Implement approved codesdlc work in controlled, traceable increments. Use after the specification, implementation plan, task set, and required readiness approvals are in place.
---

# Implementation

## Purpose

Implement approved work while preserving scope, project conventions, traceability, and human control.

## When to use

Use only when the required approvals are recorded and one or more implementation tasks are ready to execute.

## When not to use

Do not use this skill for discovery, specification authoring, plan creation, or work whose scope has not been approved. Return to the appropriate lifecycle step when a prerequisite is missing.

## Required inputs

Before changing code, locate and review:

- The originating change request.
- The approved specification and its version.
- The approved implementation plan.
- The relevant task or tasks and their acceptance criteria.
- The approved test plan.
- Applicable project rules, agent rules, and accepted Project Decision Records.
- Relevant source code, tests, and existing documentation.

Confirm that the required implementation-readiness approvals exist and refer to the current artifact versions. A status label alone is not approval evidence.

If an input or required approval is missing, inconsistent, or obsolete, stop before implementation and explain what is needed.

## Working procedure

1. Confirm the authorized scope and the task's dependencies. Run `codesdlc status`: it must report no blocking gate issues for the task.
2. Inspect the relevant code and tests before proposing or making changes.
3. Check the current branch and working tree, and follow the project's Git branching policy (`git.branching` in `sdlc/config/codesdlc.yml`, and the Git branching rules in `sdlc/AGENT_RULES.md`). Identify existing local modifications. Do not overwrite, discard, or reformat unrelated user work.
4. Implement one task at a time, in dependency order.
5. Keep changes limited to the approved specification and task acceptance criteria.
6. Follow project rules, architecture, coding standards, and accepted PDRs.
7. Add or update tests as required by the approved test plan.
8. Run the relevant checks and record the exact commands and outcomes.
9. Update task status with `codesdlc set-status` and record implementation notes with evidence in the task.
10. When the change's tasks are implemented, open its pull request (see Pull request).
11. Move completed work to review. Do not mark a task complete unless its acceptance criteria are met and required tests have passed.

## CLI commands

- Before starting: `codesdlc status` must report no blocking gate issues, and `codesdlc show <TASK-ID> --related` should show the approved specification, plan, and test plan.
- Track the task: `codesdlc set-status <TASK-ID> in_progress`, then `blocked`, `in_review`, or `completed` as the work moves. Record the reason for `blocked` in the task.
- Record out-of-scope findings instead of implementing them: `codesdlc create-artifact --type AB --title "<finding>" --reference source_change_request=<CR-ID>`.
- After changing artifacts: `codesdlc validate`.

## Pull request

Each change request gets its own pull request, containing only that change.

- Work on the change request's own branch, never directly on the base branch and never on another change's branch. If you are on the wrong branch, stop and sort that out before changing code.
- Before the first code change, ask the human once for permission to create the branch, commit, push, and open the pull request for this change. Skip any part that is already authorized. Do not commit, push, or open a pull request without that permission.
- Put the change request ID in commit messages, for example `CR-7K3F9Q: Add JSON export`.
- Open one pull request from the change's branch to `git.branching.base_branch`, titled `<CR-ID>: <change request title>`, for example `CR-7K3F9Q: JSON export`. If the change already has an open pull request, update it instead of opening another.
- In the description, give the change request, specification, plan, and task IDs, a short summary, the tests run with their results, and known limitations. Include the change's codesdlc artifacts in the same pull request.
- If you cannot push or open it (no permission, remote, or tool), do not skip it silently: give the human the branch name, title, and description to use.
- Never merge the pull request. A human merges it after code review and human validation.

## Scope control

Do not add features, refactors, dependencies, migrations, or unrelated cleanup merely because they seem useful.

If implementation reveals a necessary change to approved scope:

- Stop the affected work.
- Explain why the current specification or plan is insufficient.
- Describe the impact on behavior, design, tasks, tests, risk, and schedule where known.
- Propose the required artifact updates.
- Obtain the required human approval before proceeding.

Do not treat a conversation suggestion, silence, or an agent's own assessment as approval.

## Safety and project integrity

- Never expose, copy into logs, or commit secrets.
- Do not weaken authentication, authorization, validation, or security controls to make tests pass.
- Do not modify generated or vendor-managed files unless the approved work requires it.
- Do not make destructive data or infrastructure changes without explicit authorization.
- Preserve public interfaces and data contracts unless the approved specification authorizes a change.
- Do not claim a command or test passed unless it was actually run and its result observed.

## Blockers and deviations

When blocked, record:

- The task and affected requirement.
- What was attempted.
- The observed error or missing dependency.
- The impact.
- The decision or input needed to continue.

Record deviations from the plan, even when they appear harmless. Do not silently substitute a different design or implementation approach when the difference affects an accepted decision or approved artifact.

## Completion handoff

For each task, provide:

- Summary of the implementation.
- Files created, modified, or deleted.
- Acceptance criteria addressed.
- Tests and checks run, with outcomes.
- Known limitations, deviations, and blockers.
- The branch and pull request link, or the title and description for the human to open it with.

Then request the designated review. Implementation authors must not mark their own work as independently reviewed or approved.