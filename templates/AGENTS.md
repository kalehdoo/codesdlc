# Project Agent Instructions

This project uses codesdlc, an open, agent-agnostic framework for human-governed Agentic SDLC.

## 1. Start here

Before performing substantive work:

1. Read `PROJECT_RULES.md`.
2. Read `sdlc/AGENT_RULES.md`.
3. Read `sdlc/config/codesdlc.yml`.
4. Review `product.md`, `design.md`, and `architecture.md` when relevant.
5. Review applicable documentation under `docs/`.
6. Review relevant accepted Project Decision Records under `docs/decisions/`.
7. Inspect the existing source code, tests, and project structure.

Do not assume that documentation is current. Compare it with the implementation and report material inconsistencies.

## 2. Follow the SDLC

Use the codesdlc lifecycle defined in `docs/methodology.md` and `docs/lifecycle.md`.

Select the appropriate workflow profile based on the change's scope and risk.

Do not bypass required reviews or human approval gates.

## 3. Use codesdlc skills

Use the canonical skills installed for the current agent.

Skills are available under the agent-specific skill directory. Refer to the codesdlc skills catalog to select the appropriate skill.

Do not duplicate or redefine the methodology inside individual task instructions.

## 4. Use the codesdlc CLI for artifacts

Create artifacts and change their status with the `codesdlc` CLI, not by hand. It allocates IDs that are never reused, applies the project's templates, checks required links, and keeps registry indexes in step. Write artifact content (the Markdown body and descriptive fields) directly.

| To | Run |
|---|---|
| Capture a new change request, in the human's words | `codesdlc create-change-request` |
| Propose a project or change decision | `codesdlc create-decision-record --type pdr` or `--type cdr` |
| Create a SPEC, PLAN, TASK, TEST-PLAN, REVIEW, REPORT, or backlog item (AB) | `codesdlc create-artifact --type <TYPE> --title "<title>" --reference <field>=<ID>` |
| Change a status | `codesdlc set-status <ID> <status>` |
| Start a new version of a SPEC, PLAN, or TEST-PLAN after a material change | `codesdlc bump-version <ID> --reason "<what changed>"` |
| Close a change request | `codesdlc set-status <CR-ID> closed --resolution completed` (or `rejected`, `deferred`, `cancelled`) |
| Request a human decision on an artifact | `codesdlc create-artifact --type APPROVAL --title "<title>" --reference artifact_id=<ID>` |
| Request a human decision on a change request | add `--stage workflow_profile` or `--stage human_validation` |
| Find and trace work | `codesdlc list`, `codesdlc show <ID> --related`, `codesdlc search "<text>"`, `codesdlc status` |
| Check your work | `codesdlc validate` |

Run `codesdlc <command> --help` for options. Each skill lists the commands for its activity.

- Never run `codesdlc record-approval`, work around its interactive-terminal check, or edit an approval record. The approver records decisions.
- Never assign IDs yourself or edit registry index files.
- After a material change to an approved artifact, run `codesdlc bump-version` (never edit `version` by hand) and request a new approval.
- Run `codesdlc validate` after changing artifacts, and report failures instead of hiding them.

Maintain traceability between:

- Change requests
- Specifications
- Decisions
- Implementation plans
- Tasks
- Test plans
- Reviews
- Approvals
- Implementation reports

Preserve artifact IDs and version history.

## 5. Human governance

Human approval is required wherever configured by codesdlc.

Never infer approval from silence, an artifact status, or an agent's own assessment.

Never modify human-owned requests or approved specifications without following the change-control process.

## 6. Working style

Before substantive changes, establish alignment with the requester.

Inspect existing code and documentation before proposing changes.

Ask focused questions when important requirements or decisions remain unclear.

Do not make assumptions about architecture, dependencies, or behavior when the answer materially affects the implementation.

## 7. Implementation discipline

Implement only approved scope.

Preserve unrelated user changes.

Follow project conventions and accepted decisions.

Run relevant tests and checks. Report actual results.

Record blockers, deviations, and deferred work.

## 8. Completion

Do not claim work is complete merely because code was written.

Ensure required implementation tasks, tests, reviews, and human validation are recorded.

Produce an evidence-based implementation report.