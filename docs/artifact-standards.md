# codesdlc Artifact Standards

## 1. Purpose

This document defines the common conventions for codesdlc artifacts: their purpose, identifiers, metadata, ownership, status, and relationships.

The initial format is Markdown for human-readable content, with YAML frontmatter for structured metadata where useful. Machine-readable indexes and configuration may use YAML or JSON.

The standards should remain simple enough to edit by hand and structured enough for future CLI validation.

## 2. Artifact principles

All artifacts should:

- Be stored in version control with the project.
- Have a clear purpose and a single primary responsibility.
- Use stable identifiers when other artifacts need to reference them.
- Identify their owner and current status where applicable.
- Link to related artifacts using identifiers or relative paths.
- Distinguish facts, assumptions, proposals, decisions, and unresolved questions.
- Preserve approval history and the history of consequential changes.
- Use clear, concise language.
- Avoid duplicating information that belongs in another artifact.

Not every artifact needs every metadata field. The required fields depend on its type.

## 3. Recommended project artifact layout

The default installed structure is:

```text
project-root/
├── AGENTS.md
├── CLAUDE.md
├── PROJECT_RULES.md
├── product.md
├── design.md
├── architecture.md
├── docs/
│   ├── product/
│   ├── design/
│   ├── architecture/
│   ├── decisions/
│   │   ├── index.md
│   │   └── PDR-K8V2DH-csv-library.md
│   └── development/
│       ├── coding-standards.md
│       └── documentation-standards.md
├── sdlc/
│   ├── AGENT_RULES.md
│   ├── config/
│   │   └── codesdlc.yml
│   ├── registry/
│   │   ├── change-requests/
│   │   │   └── 2026/
│   │   │       └── CR-7K3F9Q-add-customer-export.md
│   │   └── agent-backlog/
│   │       └── AB-T8R4WJ-excel-export.md
│   ├── specifications/
│   │   └── SPEC-4M8T2X-customer-export.md
│   ├── plans/
│   │   └── PLAN-9QH3ZB-customer-export-plan.md
│   ├── tasks/
│   │   └── TASK-C6R1VE-add-csv-writer.md
│   ├── test-plans/
│   │   └── TEST-PLAN-H5W0KD-customer-export-tests.md
│   └── reports/
│       └── REPORT-X3P9FS-customer-export-report.md
└── src/
```

This is a recommended default, not a requirement to reorganize an existing project. The installer should detect existing documentation and conventions and allow paths to be configured.

The framework's own canonical skills and internal tooling belong in the codesdlc repository, not in the target project's `sdlc/` artifact directories.

## 4. Artifact types and identifiers

An identifier is a readable prefix and a short random code.

| Artifact | Prefix | Example | Purpose |
|---|---|---|---|
| Change request | `CR` | `CR-7K3F9Q` | Human-originated request for a change |
| Agent backlog | `AB` | `AB-T8R4WJ` | Deferred work identified during agent activity |
| Specification | `SPEC` | `SPEC-4M8T2X` | Agreed functional and technical requirements |
| Implementation plan | `PLAN` | `PLAN-9QH3ZB` | Technical approach and execution sequence |
| Task | `TASK` | `TASK-C6R1VE` | Trackable unit of implementation work |
| Test plan | `TEST-PLAN` | `TEST-PLAN-H5W0KD` | Planned verification and test coverage |
| Project decision record | `PDR` | `PDR-K8V2DH` | Project-wide decision and its rationale |
| Implementation report | `REPORT` | `REPORT-X3P9FS` | Evidence-based summary of delivered work |
| Review | `REVIEW` | `REVIEW-N2J7GA` | Findings from an independent review |
| Approval | `APPROVAL` | `APPROVAL-2D8VKC` | Formal decision at an approval gate |

The project may configure prefixes, but identifiers must remain unique within their artifact type.

Create artifacts with the CLI (`create-change-request`, `create-decision-record`, `create-artifact`), which picks the code. Codes use digits and uppercase letters without I, L, O, and U, and contain at least one digit. They have 6 characters unless `numbering.id_length` says otherwise; validation accepts any length from 6 to 16. Random codes let developers create artifacts on separate branches without clashing; see the [team guide](team-guide.md).

Artifacts created before codesdlc 0.7.0 have numbered IDs, such as `CR-0005`. They stay valid, and are not converted.

Always write the full ID in an artifact. Refer to an artifact by its title when talking about it, and by its ID in links, because titles can change and repeat.

## 5. File naming

Name the file after the identifier and a short form of the title. Change requests are grouped under their creation year:

```text
2026/CR-7K3F9Q-add-customer-export.md
SPEC-4M8T2X-customer-export.md
TASK-C6R1VE-add-csv-writer.md
```

Neither the identifier nor the file name needs to change when the title changes. A file named only after its ID, such as `SPEC-0001.md`, is also valid.

Use lowercase, hyphen-separated directory names. Use Markdown for documents intended for human review. Use YAML or JSON for configuration that needs reliable machine processing.

## 6. Common metadata

Where applicable, use YAML frontmatter at the start of Markdown artifacts.

Example:

```yaml
---
id: SPEC-4M8T2X
type: specification
title: Add customer export
status: draft
created_at: 2026-01-15T10:42:05.120-05:00
created_by: agent
change_request: CR-7K3F9Q
version: 1
---
```

Common fields:

| Field | Meaning |
|---|---|
| `id` | Stable artifact identifier |
| `type` | Artifact type |
| `title` | Short descriptive title |
| `status` | Current lifecycle status |
| `created_at` | Creation date |
| `created_by` | Human or agent identifier |
| `updated_at` | Most recent meaningful update, when tracked |
| `version` | Artifact version where approval or revision history matters |
| `change_request` | Related change request, when applicable |
| `related_artifacts` | Related artifact IDs, when useful; shape may be a list or typed map |

Dates should use ISO 8601 format. Use a full timestamp with timezone when the exact time matters, especially for approval records.

Do not add metadata merely for appearance. Fields should have a defined meaning and a consistent interpretation.

Record creation and update times with a time zone; lists are ordered by creation time. A date alone, as in artifacts created before 0.7.0, is also valid.

## 7. Artifact ownership

Ownership rules protect the integrity of the workflow.

### Human-owned artifacts

The original content and intent of a human-originated change request are human-owned.

An agent may:
- Read and analyze the request.
- Suggest clarifying questions.
- Add a separate review or analysis artifact.
- Update fields that the project explicitly authorizes it to maintain.

An agent must not:
- Rewrite the original request description.
- Change the request's intent.
- Change human-assigned priority or ownership without authorization.
- Close the request without authorization.

### Agent-created artifacts

Agents may prepare drafts of specifications, plans, tasks, test plans, review records, and implementation reports.

An agent must:
- Mark drafts as drafts.
- Record assumptions and unresolved questions.
- Follow the project's approval rules.
- Preserve approved versions and approval history.
- Avoid representing a proposal as an accepted decision.

### Approved artifacts

An approved specification, plan, test plan, or accepted PDR is a controlled baseline.

An agent must not silently alter its approved content. A necessary change must be proposed, reviewed, and approved according to the project's rules. The previous approved version must remain traceable.

For a specification, plan, or test plan, start the new version with `codesdlc bump-version <ID> --reason "<what changed>"`. It increments `version`, returns the status to `draft` or `in_review`, and adds a row to the Version history table. Superseded versions are preserved by version control, traced by that table, and their approval records remain as history; an approval never carries over to a new version. An accepted PDR is never revised in place: create a new PDR that supersedes it.

## 8. Status conventions

Status values should be kept small and defined consistently.

Suggested starting values:

| Artifact | Suggested statuses |
|---|---|
| Change request | `open`, `in_progress`, `closed` |
| Agent backlog | `open`, `accepted`, `closed`, `rejected` |
| Specification | `draft`, `in_review`, `changes_requested`, `approved`, `superseded`, `rejected` |
| Plan | `draft`, `in_review`, `approved`, `superseded` |
| Task | `todo`, `in_progress`, `blocked`, `in_review`, `completed`, `cancelled` |
| Test plan | `draft`, `in_review`, `approved`, `superseded` |
| PDR | `proposed`, `accepted`, `rejected`, `superseded` |
| CDR | `proposed`, `accepted`, `rejected`, `superseded` |
| Implementation report | `draft`, `final` |
| Review | `in_progress`, `completed` |
| Approval | `pending`, `approved`, `rejected`, `changes_requested` |

Status values are not interchangeable with approval evidence. For example, a specification marked `approved` must have a corresponding approval record.

Projects may extend statuses through configuration, but should avoid creating multiple labels for the same state.

A review records what it covers in `review_type`: `code` or `specification`. Only a completed `code` review satisfies the review stage of a change.

## 9. Approval records

Record each formal approval as a durable artifact or a structured approval entry linked to the approved artifact.

Minimum fields:

```yaml
id: APPROVAL-2D8VKC
type: approval
artifact: SPEC-4M8T2X
artifact_version: 1
gate: specification
decision: approved
approver: human
date: 2026-01-16T14:30:00-05:00
comments: "Scope and acceptance criteria approved."
```

An approval applies to the exact artifact version recorded. If that version changes materially, the project must determine whether renewed approval is required. The agent must not infer approval from a status label, conversation silence, or an informal comment that does not clearly authorize the decision.

Request a decision with `codesdlc create-artifact --type APPROVAL --reference artifact_id=<ID>` (add `--stage` for a change request), which creates a pending draft tied to the target's current version. The approver records the decision with `codesdlc record-approval <APPROVAL-ID>` from an interactive terminal; see [`cli-design.md`](cli-design.md).

Validation recognizes these approval stages (`approval_stage` in the approval template):

| Stage | Approved artifact | Meaning |
|---|---|---|
| `specification` | SPEC | The specification is the implementation baseline. |
| `implementation_plan` | PLAN | The plan is approved for implementation. |
| `test_plan` | TEST-PLAN | The test plan is approved for implementation readiness. |
| `workflow_profile` | CR | A human accepts a weaker `workflow_profile` for this change request. |
| `human_validation` | CR | A human validated the delivered change against its acceptance criteria. |

Which stages are required depends on the change's workflow profile; see [`workflow-policies.md`](workflow-policies.md).

## 10. Relationships and traceability

Use explicit references between related artifacts.

A typical relationship chain is:

```text
CR-7K3F9Q
  └── SPEC-4M8T2X
        ├── PDR-K8V2DH (when relevant)
        ├── PLAN-9QH3ZB
        │     ├── TASK-C6R1VE
        │     └── TASK-3F7KXD
        └── TEST-PLAN-H5W0KD
              └── references tests and acceptance criteria

REPORT-X3P9FS
  └── references CR, SPEC, PLAN, TASKs, TEST-PLAN,
      reviews, test results, and approval records
```

Use links that are useful to both people and tools. Prefer relative file links in Markdown when the target is within the repository. Keep IDs in metadata so a future validator can check references without parsing prose.

A task should reference its parent plan and specification. A test plan should reference the specification and relevant tasks. A report should reference the artifacts and evidence it summarizes.

## 11. Change request standard

A change request is intentionally a small intake record, not a full specification. Capture the human's request as written and keep discovery, requirements, scope analysis, risks, and open questions in the appropriate downstream artifacts.

The starter template is:

```markdown
---
id: CR-7K3F9Q
title: Short request title
created_at: YYYY-MM-DD
version: 1
created_by: human
type: feature
status: open
---

> This section is human-owned. Agents must not rewrite or replace the CR request.

## Request Details

The requestor's original request, preserved in their words.
```

Keep the metadata and request body concise. `related_artifacts` may be added as an optional list of artifact IDs when links already exist; it is not required to create a CR. Do not require priority, background, impact, scope, constraints, or open questions at intake. Agents can identify and record those during discovery without editing the original request.

Two optional metadata fields are added later in the lifecycle, never at intake:

| Field | Values | Purpose |
|---|---|---|
| `workflow_profile` | `trivial`, `standard`, `high_impact` | Use a profile other than the project default for this change. A weaker profile applies only with an approved `workflow_profile` approval of this CR version. |
| `resolution` | `completed`, `rejected`, `deferred`, `cancelled` | Why a `closed` CR was closed. Completion checks skip CRs closed as `rejected`, `deferred`, or `cancelled`. A closed CR without a resolution is treated as `completed`. |

Suggested request types include:

- `feature`
- `enhancement`
- `bug`
- `refactoring`
- `technical_debt`
- `performance`
- `security`
- `documentation`
- `other`

Keep agent analysis and clarification separate from the original request content.

The CLI creates new requests in `<change_requests>/<year>/` using
`<ID>-short-description.md`.

## 12. Agent backlog standard

The agent backlog records work discovered during analysis or implementation that is not part of the approved scope.

Suggested sections:

```markdown
---
id: AB-T8R4WJ
type: agent_backlog
title: Short deferred-work title
status: open
created: YYYY-MM-DD
created_by: agent
source: SPEC-4M8T2X
change_request: CR-7K3F9Q
---

# AB-T8R4WJ: Short deferred-work title

## Description

What should be considered later?

## Reason deferred

Why is this outside the current approved scope?

## Impact

Known risk, benefit, or consequence.

## References

Related artifacts or code locations.
```

An agent backlog entry is not authorization to implement the work. A human may accept it and create a formal change request.

## 13. Specification standard

A specification should normally include:

- Summary and problem statement.
- Goals and non-goals.
- Scope and exclusions.
- Users, actors, or affected systems.
- Functional requirements.
- Technical requirements and constraints.
- Expected behavior and important scenarios.
- Acceptance criteria.
- Dependencies and integrations.
- Assumptions and open questions.
- Risks and compatibility considerations.
- Relevant project decisions.
- Review and approval references.

The level of detail should match the change. Avoid inventing sections that add no value to a small change.

## 14. Implementation plan and task standards

An implementation plan should describe the approach, affected areas, sequence, dependencies, risks, migrations, and documentation changes.

A task should normally include:

- ID and title.
- Parent plan and specification references.
- Description and bounded scope.
- Dependencies.
- Acceptance criteria.
- Testing expectations.
- Status.
- Completion notes and evidence.

Tasks should be independently understandable. Avoid vague tasks such as "finish backend" without a defined result.

## 15. Test plan standard

A test plan should include:

- Scope and objectives.
- Requirements and acceptance criteria being verified.
- Test categories that apply.
- New tests to create.
- Existing tests to modify.
- Regression tests to run.
- Test data and environment requirements.
- Expected results.
- Known exclusions and limitations.
- Review and approval references.

The plan should make the relationship between a requirement and its verification clear.

## 16. Project Decision Record standard

A PDR records a decision that may affect more than one change.

Suggested sections:

- Title and status.
- Date and decision owner.
- Context and problem.
- Constraints.
- Options considered.
- Decision.
- Reasons for the decision.
- Consequences and trade-offs.
- Related decisions and artifacts.

Accepted PDRs should not be silently rewritten. A new PDR should supersede an earlier decision and link to it.

## 17. Implementation report standard

The final report should be based on evidence and include:

- Change summary.
- Related request, specification, plan, and task IDs.
- Tasks completed, incomplete, or blocked.
- Files created, modified, or deleted.
- Tests created or modified.
- Tests executed and actual results.
- Review findings and their disposition.
- Deviations from the approved plan or specification.
- Deferred work and backlog references.
- Known limitations.
- Human validation outcome.
- Final status and relevant approvals.

Do not claim tests passed unless the recorded execution confirms it. Clearly identify tests that were not run and why.

## 18. Index files

Artifact files are the only record; codesdlc keeps no list of them. Versions before 0.7.0 wrote `index.yml` files for change requests and the agent backlog, and an ID ledger at `.codesdlc/internal/id-ledger.yml`. These are ignored and can be deleted.

## 19. Validation expectations

Future codesdlc tooling should be able to check at least:

- Required metadata fields are present.
- IDs are unique and follow configured conventions.
- Referenced artifacts exist.
- Status values are recognized.
- Approval records reference the correct artifact and version.
- Approved artifacts have the required approval evidence.
- Required relationships are present for the selected workflow profile.
- Human-owned request content has not been changed by an unauthorized update, where Git history or another reliable baseline is available.

Validation should report actionable errors and warnings. A validator must not silently repair or rewrite human-owned or approved artifacts.
