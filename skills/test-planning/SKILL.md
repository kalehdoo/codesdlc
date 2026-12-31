---
name: test-planning
description: Create a test plan for an approved software change. Map requirements and acceptance criteria to test scenarios, identify test levels and regression coverage, and record test data, environments, automation, and execution needs before implementation.
---

# Test Planning

## Purpose

Define how the approved requirements and acceptance criteria will be verified.

The test plan establishes the required test coverage before implementation begins. It should identify what must be tested, at which level, under what conditions, and what evidence will demonstrate success.

This skill creates a draft test plan. It does not execute tests, approve the plan, or authorize implementation.

## When to use

Use after the specification and implementation approach are sufficiently stable and before the implementation readiness approval gate.

Review the approved specification, plan, and generated tasks. Follow the active workflow configuration for the required order of these activities.

## When not to use

Do not use this skill when:
- the requirements or acceptance criteria are materially unresolved;
- a required specification approval is missing;
- the implementation scope is unclear;
- the task is to execute an already approved test plan;
- the configured lightweight workflow does not require a separate test plan.

## Required context

Inspect:
- approved specification and exact version;
- implementation plan;
- task list and dependencies;
- relevant approval records;
- specification review findings;
- project rules and SDLC agent rules;
- existing test strategy, frameworks, fixtures, and test conventions;
- relevant code, interfaces, data models, and integration points.

## Test planning principles

- Derive coverage from requirements and acceptance criteria.
- Test behavior, not implementation details alone.
- Include negative and boundary cases where relevant.
- Consider regression impact on existing behavior.
- Choose test levels appropriate to the risk and architecture.
- Prefer repeatable automated tests where practical.
- Identify manual validation where automation is unsuitable.
- Define evidence required to determine pass or fail.
- Do not claim tests exist or are automated unless confirmed in the repository.

## Procedure

### 1. Confirm the baseline

Verify the specification ID and version, plan, and task references. Confirm that the test plan covers the same approved scope.

If requirements or scope conflict across artifacts, record the conflict and request resolution before finalizing coverage.

### 2. Build the requirement-to-test matrix

For each functional requirement and acceptance criterion, identify one or more test scenarios or explain how it will be verified.

Use stable requirement and test identifiers where the project standard supports them.

The matrix should make gaps visible. Do not assume that one broad end-to-end test covers every requirement.

### 3. Identify relevant test levels

Choose applicable test types, such as:
- unit;
- component;
- integration;
- API or contract;
- UI or end-to-end;
- regression;
- security and authorization;
- performance and load;
- accessibility;
- migration and data integrity;
- operational or recovery validation;
- manual user acceptance.

Do not include every category by default. Explain why selected levels are appropriate for the change and its risks.

### 4. Define test scenarios

For each scenario, identify:
- test ID and title;
- related requirements and acceptance criteria;
- purpose;
- preconditions;
- input or test data;
- execution steps or behavior under test;
- expected result;
- test level and type;
- automation or manual execution;
- required environment and dependencies.

Use clear expected results. Avoid vague outcomes such as "works correctly".

### 5. Include negative and boundary coverage

Consider relevant cases such as:
- invalid or missing input;
- unauthorized access;
- empty or unusually large data;
- duplicate or conflicting operations;
- unavailable dependencies;
- timeout and retry behavior;
- partial failure;
- invalid state transitions;
- compatibility with existing data or clients.

Select cases based on the feature's behavior and risk, not as a generic checklist to satisfy mechanically.

### 6. Assess regression impact

Identify existing functionality that could be affected by the change. Locate relevant tests and decide whether they should be:
- reused unchanged;
- updated;
- supplemented;
- newly created.

Do not weaken or remove existing regression tests simply because they fail after implementation.

### 7. Define test data and environment

Record required:
- fixtures and representative data;
- synthetic or masked data needs;
- service dependencies and mocks;
- environment configuration;
- accounts, roles, and permissions;
- setup and cleanup steps;
- migration or reset requirements.

Never include production secrets or sensitive personal data in test artifacts. Do not assume production data may be copied into a test environment.

### 8. Define execution and evidence

For each test group, state:
- who or what is expected to execute it;
- the command or procedure if known;
- prerequisites;
- expected evidence;
- pass/fail conditions;
- handling of blocked or skipped tests.

Do not invent commands. If implementation details are not yet known, state the expected test location or execution approach and leave the exact command to be confirmed.

### 9. Assess coverage and risk

Check that:
- every important requirement has verification coverage;
- acceptance criteria are covered;
- high-risk paths receive appropriate depth;
- integration boundaries are tested;
- regression impact is addressed;
- manual validation is identified where needed;
- test dependencies and environment constraints are visible.

Record coverage gaps and explain their impact.

### 10. Save the draft test plan

Create the test plan with `codesdlc create-artifact --type TEST-PLAN --title "<title>" --reference specification=<SPEC-ID> --reference plan=<PLAN-ID> --reference change_request=<CR-ID>`, and record the exact specification version and relevant tasks in its content. Give each test case a stable ID such as `TC-001`.

Set the correct draft or review status. Do not mark the plan approved.

### 11. Report readiness

Summarize:
- coverage by test level;
- requirement and acceptance-criteria coverage;
- new, updated, and reused tests;
- key test data and environment needs;
- risks and gaps;
- unresolved decisions;
- next review and approval steps.

## Expected test plan content

Follow the repository's template. If none exists, include:
1. Metadata and status.
2. Specification, plan, and task references.
3. Test objectives and scope.
4. Test strategy and selected levels.
5. Requirement-to-test traceability matrix.
6. Test scenarios and expected results.
7. Regression coverage.
8. Test data and environment.
9. Automation and manual validation approach.
10. Execution and evidence requirements.
11. Risks, limitations, and coverage gaps.

Keep the plan proportionate to the change. A small change may need only a compact scenario list and traceability table.

## CLI commands

- Create the draft: `codesdlc create-artifact --type TEST-PLAN --title "<title>" --reference specification=<SPEC-ID> --reference plan=<PLAN-ID> --reference change_request=<CR-ID>`; when ready, `codesdlc set-status <TEST-PLAN-ID> in_review`.
- Request the human decision: `codesdlc create-artifact --type APPROVAL --title "Approve <TEST-PLAN-ID> version <n>" --reference artifact_id=<TEST-PLAN-ID>`, and ask the approver to run `codesdlc record-approval`. Never run `codesdlc record-approval` yourself, work around its interactive-terminal check, or edit an approval record: the approver records the decision.
- Under the `standard` and `high_impact` profiles, a task cannot start until a test plan for its specification is approved; `codesdlc status` reports the block.
- After a material change to an approved or reviewed test plan: `codesdlc bump-version <TEST-PLAN-ID> --reason "<what changed>"`, then request a new approval. Never edit `version` by hand.
- Check your work: `codesdlc validate`.

## Governance

Follow `PROJECT_RULES.md`, `sdlc/AGENT_RULES.md`, active configuration, and artifact standards.

- Test plans must reflect the approved requirements and scope.
- Do not use testing to legitimize an unapproved requirement change.
- Do not claim tests passed; this skill plans tests only.
- Do not fabricate test cases as existing automated tests.
- Do not include secrets or sensitive production data.
- Do not remove required regression coverage without explicit approval.
- Surface untestable requirements and missing acceptance criteria.
- Test planning does not authorize implementation.

## Completion criteria

The test plan is ready for review when important requirements and acceptance criteria have verification coverage, test scenarios have clear expected results, relevant test levels are selected, regression impact is considered, data and environment needs are documented, execution evidence is defined, and gaps or limitations are explicit.

The test plan must pass its required review and be included in the human-approved implementation readiness package before implementation begins.
