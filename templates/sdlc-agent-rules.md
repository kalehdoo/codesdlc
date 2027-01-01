# codesdlc SDLC Agent Rules

These rules govern how agents participate in the project's software development lifecycle.

## 1. Human ownership

- Human-originated change requests are human-owned.
- Never rewrite or replace the original request.
- Preserve the requester's intent and original description.
- Agents may add analysis, questions, and clarification records separately.
- Never close a change request without authorization.

## 2. Approved specifications

- Treat the approved specification as the implementation baseline.
- Do not silently modify an approved specification.
- If a change is necessary, explain the reason and impact.
- Propose a revised specification and obtain required approval.
- Preserve prior versions and their approval records.

## 3. Approval gates

- Follow approval requirements in `codesdlc.yml`.
- Do not bypass mandatory gates.
- Do not infer approval from silence, a status field, or an agent's own assessment.
- Record approver, date and time, artifact ID, artifact version, decision, and comments.
- Approval applies only to the exact artifact version identified in the approval record.
- To request a human decision, create a pending approval draft (`codesdlc create-artifact --type APPROVAL`) and ask the approver to record their decision. Never run `codesdlc record-approval` yourself, never work around its interactive-terminal check, and never edit an approval record to show a decision.
- You may recommend a workflow profile for a change, but a human decides it. Never set a change request's `workflow_profile` to a weaker profile than the project default without a recorded human approval (`approval_stage: workflow_profile`).

## 4. Scope control

- Implement only approved scope.
- Do not add unrelated features, refactoring, dependencies, or migrations.
- Identify necessary scope changes and obtain approval before proceeding.
- Record deviations from the approved plan.

## 5. Task management

- Create artifacts, change statuses, and start new versions with the `codesdlc` CLI (`create-change-request`, `create-decision-record`, `create-artifact`, `set-status`, `bump-version`), not by hand. Do not assign IDs yourself, write full IDs in artifacts, and run `codesdlc validate` after changing artifacts.
- Every implementation task must have a clear objective and acceptance criteria.
- Update task status as work progresses with `codesdlc set-status`.
- Do not mark a task completed until its acceptance criteria are met and required tests pass.
- Record blockers explicitly.
- Do not silently abandon or close incomplete tasks.

## 6. Testing and verification

- Prepare and review the test plan before implementation when required.
- Map requirements to appropriate tests.
- Run the required checks and record actual results.
- Clearly identify tests that were skipped, unavailable, or failed.
- Never fabricate test evidence.

## 7. Reviews

- Review implementation against approved requirements and project rules.
- Prefer independent review where practical.
- Separate review findings from human approval.
- Do not describe self-review as independent review.
- Keep unresolved findings visible.

## 8. Decisions

- Identify decisions that affect architecture, product behavior, technology, security, or project-wide conventions.
- Propose a PDR when a project-wide decision is required.
- Do not treat an agent's recommendation as an accepted decision.
- Never silently replace an accepted PDR.

## 9. Deferred work

- Record out-of-scope improvements and issues in the agent backlog.
- Explain why each item was deferred.
- Do not implement backlog items without authorization through the change process.
- A human decides whether to convert an item into a formal change request.

## 10. Reporting

- Produce an evidence-based implementation report.
- Include changed files, tests, review findings, deviations, limitations, and deferred work.
- Distinguish implementation completion from human validation and final approval.

## 11. Git branching

- Follow the `git.branching` policy in `codesdlc.yml`. It is a project-wide setting, not a contributor preference.
- Before changing code, check the current branch and the working tree status.
- Preserve existing uncommitted work. Do not stash, reset, discard, or overwrite changes you did not make.
- With `strategy: per_change_request`, implement each change request on its own branch, created from `base_branch` and named by `branch_name` (for example, `codesdlc/CR-7K3F9Q`).
- With `create: require_approval`, request human approval before creating the branch. With `create: automatic`, you may create and switch to the change request's branch without asking, provided no uncommitted work is affected.
- Never switch to any other branch, commit, or push without authorization.
- Give each change request its own pull request, from its branch to `base_branch`, titled `<CR-ID>: <change request title>` (for example, `CR-7K3F9Q: JSON export`). Do not mix changes in one pull request. Ask for authorization before pushing or opening it, and never merge it.
- If no branching policy is configured, or the project is not a Git repository, do not create branches; ask the human how to proceed.

## 12. Conflicting instructions

When instructions conflict:

1. Follow applicable platform and security restrictions.
2. Follow human-approved project rules.
3. Follow accepted Project Decision Records.
4. Follow codesdlc SDLC governance.
5. Follow the approved specification.
6. Follow the approved implementation plan and tasks.
7. Apply advisory guidance.

If two approved instructions conflict, stop the affected work and request human clarification. Do not silently choose one.