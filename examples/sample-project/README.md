# Sample project: Customer CSV export

This deliberately small brownfield example shows a complete change from intake through implementation reporting. It is reference material and a regression fixture; the content is illustrative, not production guidance for every project.

## What's included

- `sdlc/config/codesdlc.yml` — project settings.
- `sdlc/registry/change-requests/` — the minimal, human-owned CR and its year indexes.
- `sdlc/decisions/` and `docs/decisions/` — change and project decision records.
- `sdlc/specifications/`, `plans/`, `tasks/`, and `test-plans/` — the approved implementation baseline and work breakdown.
- `sdlc/reviews/`, `approvals/`, and `reports/` — review, human approval evidence (including the human validation of the closed CR), and delivery report.

From the repository root, validate the fixture with:

```sh
codesdlc validate --directory examples/sample-project
```

The automated test suite validates this same project fixture. Its CR remains intentionally short; details live in the SPEC and related artifacts.

## Run the demo

The demo shows what codesdlc does, using this project as the starting point. From the repository root:

```sh
npm run demo                                     # builds, then runs the demo in a new temporary directory
node examples/demo/run-demo.mjs ./my-demo-copy  # or run it in an empty directory of your choice
```

The demo copies this project, never changes it, and runs the real `codesdlc` CLI against the copy, explaining each step:

1. **Explore:** validate the project, check status, list, trace (`show --related`), and search artifacts.
2. **Add agent support:** run `init` for Codex and Claude Code on this brownfield project, then show that re-running it preserves a customized `AGENTS.md`.
3. **A standard change, start to finish:** a JSON export request (CR-0002) with a project decision and a change decision, a specification that gets changes requested and is approved as version 2, a plan, a test plan, a task blocked until the test plan is approved, an out-of-scope idea recorded in the agent backlog, a review, an attempt to close early that validation rejects, a report, and the product owner's human validation.
4. **Right-sized process:** a typo fix on the lighter `trivial` profile (allowed only after a human approves it), a rejected request, and a stricter `high_impact` change.
5. **Validation catches mistakes:** a broken link, an approved spec edited without new approval, an agent trying to record an approval, a stale approval request, and IDs that are never reused.
6. **Wrap up:** rebuild the catalog and confirm the project is valid.

Approvals in the demo are recorded through the same function `codesdlc record-approval` uses, because that command only runs in an interactive terminal; the demo prints the command a person would type. At the end, the demo prints the directory so you can explore the result. The test suite runs the demo too, so it stays accurate.
