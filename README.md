# codesdlc

**An open, agent-agnostic framework for human-governed Agentic SDLC.**

codesdlc helps people and AI coding agents work together through a structured, traceable software development lifecycle. It provides a shared methodology, reusable skills, standard project artifacts, and lightweight tooling that can be adapted to different coding agents and technology stacks.

The goal is straightforward: help teams move from an idea or change request to a reviewed, tested, and validated implementation without losing the reasoning, decisions, or human oversight along the way.

> codesdlc is designed to make agent-assisted software development more deliberate, understandable, and accountable. It does not aim to remove people from the engineering process.

## Quick start

codesdlc requires Node.js 20 or later.

```sh
npm install --global codesdlc
```

Then, from the root of your project:

```sh
codesdlc init       # set up the project; asks a few questions
codesdlc validate   # check the configuration and artifacts
codesdlc serve      # browse the project at http://127.0.0.1:4317
```

To set up without questions, name your choices: `codesdlc init --template brownfield --agents codex,claude --yes`.

`init` creates `sdlc/config/codesdlc.yml`, the artifact folders and templates, `PROJECT_RULES.md`, agent rules, and the instructions and skills for the selected agents (Codex, Claude Code). Re-running it keeps your configuration, artifacts, and edited files.

## Why codesdlc?

AI coding agents can produce code quickly, but speed alone does not guarantee that the right problem is being solved. Requirements may be incomplete, assumptions may go unchallenged, decisions may be lost in chat history, and implementation may begin before scope and tests are clear.

codesdlc addresses these problems by making the engineering process explicit:

- Understand the project and the problem before proposing a solution.
- Align with the human on intent, scope, assumptions, and constraints.
- Record requirements, decisions, plans, tests, and implementation outcomes as project artifacts.
- Use review and approval gates for work that needs human authorization.
- Keep implementation traceable to the request and approved specification.
- Support different AI agents without making the methodology dependent on one vendor.

## What codesdlc provides

| Part | Purpose |
|---|---|
| **Methodology** | Defines lifecycle phases, responsibilities, approval gates, and completion criteria. |
| **Artifacts** | Provides consistent Markdown formats for requests, specifications, plans, tasks, test plans, reviews, approvals, decisions, and reports. |
| **Skills** | Gives agents focused instructions for each activity in the lifecycle. |
| **Command line** | Installs the framework, creates artifacts, records approvals, and validates the result. |
| **Web application** | Lets people browse the project and see what each change still needs. |

These parts are deliberately separate. The methodology defines what should happen; artifacts record what happened and what was agreed; skills guide agent behavior; tooling helps apply and check the framework. Everything is stored as files in your repository.

## How a change moves through codesdlc

A typical change moves through the following stages.

1. **Discover** the project, its existing documentation, architecture, and constraints.
2. **Align** with the human through questions and discussion. Clarify the problem, expected outcome, assumptions, and scope.
3. **Review the request** and identify missing information or conflicts with existing project decisions.
4. **Specify** the agreed change in a reviewable functional and technical specification.
5. **Review and approve** the specification before planning implementation.
6. **Plan** the work and break it into traceable tasks with acceptance criteria and dependencies.
7. **Plan and review tests** before implementation begins.
8. **Implement** the approved work, tracking progress against the plan and tickets.
9. **Review and verify** the implementation, run the required tests, and address findings.
10. **Validate and report** the result, including changes made, tests run, deviations, and deferred work.

Not every change needs the same level of ceremony. A typo correction should not require the same process as a database redesign, so each change follows a workflow profile: `trivial`, `standard`, or `high_impact`. A project sets its default, and moving a change to a lighter profile needs a recorded human approval. See [workflow policies](docs/workflow-policies.md).

## Web application

A read-only view of your project in the browser. It is part of the `codesdlc` package, so there is nothing else to install and no login.

### Set it up

In a new project, install codesdlc, set up the project, and start the web application:

```sh
npm install --global codesdlc
cd your-project
codesdlc init --interface web
codesdlc serve
```

Then open http://127.0.0.1:4317 in your browser. Press Ctrl+C in the terminal to stop.

If the project already uses codesdlc, you only need `codesdlc serve`. The web application was added in 0.3.0; to update an older version, run `npm install --global codesdlc@latest`.

| To | Run |
|---|---|
| Use another port, if 4317 is taken | `codesdlc serve --port 5000` |
| Open a project in another folder | `codesdlc serve --directory path/to/project` |
| Run it without installing codesdlc | `npx codesdlc serve` |

### What it shows

![A change request in the web application, showing which lifecycle stages are done and what is still needed](docs/images/change-progress.png)

- **Dashboard:** validation problems, work that is waiting, blocked, or in progress, and recent updates.
- **Change requests:** each change's artifacts by lifecycle stage, their approvals, what is missing before it can be closed, any approvals waiting for you, and the next step with the agent skill or command for it.
- **Artifacts and decisions:** search, filter, read, and follow the links between them.
- **Validation and configuration:** the same checks as `codesdlc validate`, and the project's settings.
- **Help:** the suggested workflow step by step, and every command and agent skill, briefly explained.

Pages update when project files change. The server runs only on your computer, never changes project files, and has no login, so other users and programs on the same computer can read the project while it runs.

## Using the command line

| Command | Purpose |
|---|---|
| `init` | Set up codesdlc in a project |
| `create-change-request` | Record a new request |
| `create-decision-record` | Record a project or change decision |
| `create-artifact` | Create a specification, plan, task, test plan, review, approval request, report, or backlog item |
| `set-status` | Change an artifact's status |
| `bump-version` | Start a new version after a material change |
| `record-approval` | Record a human decision, in an interactive terminal only |
| `status CR-7K3F9Q` | See where a change stands and what to do next; without an ID, summarize the project |
| `list`, `show`, `search` | Explore artifacts |
| `serve` | Start the web application |
| `validate`, `validate-artifacts` | Check the configuration, artifacts, links, approvals, and workflow rules |
| `catalog rebuild` | Rebuild the generated artifact catalog |

Run `codesdlc <command> --help` for options, or see the [CLI reference](docs/cli-design.md).

### Creating a change request

From the root of a codesdlc-enabled project, run:

```sh
codesdlc create-change-request
```

The interactive prompts populate the project's change-request template when it uses the supported placeholders, otherwise the bundled template. codesdlc gives the request a random ID and creates a file named after the ID and title under the current year's change-request directory, such as `CR-7K3F9Q-customer-csv-export.md`.

Lists show names first, such as **CR: Customer CSV export**. Commands accept the start of an ID: `codesdlc status CR-7K3`.

### Working as a team

Developers can create artifacts on separate branches without clashing, because IDs are random and there is no shared list to update. Keep everyone on the same codesdlc version, and run `codesdlc validate` on every pull request. See the [team guide](docs/team-guide.md).

### Requesting and recording an approval

Once you have reviewed an artifact, record your decision from an interactive terminal:

```sh
codesdlc record-approval SPEC-4M8T2X --decision approved --comments "Scope approved."
codesdlc record-approval CR-7K3F9Q --stage human_validation --decision approved
```

codesdlc uses the pending approval request for that version, or creates the approval record for you. Agents can request a decision, but not record one:

```sh
codesdlc create-artifact --type APPROVAL --title "Approve export specification" --reference artifact_id=SPEC-4M8T2X
```

The command shows the artifact and exact version, asks for the approver's name (suggesting `git config user.name`) and an explicit `yes`, then completes the approval record with the decision, time, and time zone. Approving a specification, plan, or test plan also sets its status to `approved`. Decisions are `approved`, `rejected`, or `changes_requested`; a recorded decision is never changed. The command refuses to run outside an interactive terminal, so scripts and AI agents cannot record approvals.

After a material change to an approved specification, plan, or test plan, start a new version, which then needs its own approval:

```sh
codesdlc bump-version SPEC-4M8T2X --reason "Add the empty-list requirement" --status in_review
```

## Design goals

- **Agent-agnostic:** Keep the core methodology and artifact formats independent of any particular AI coding agent.
- **Human-governed:** Make human responsibilities and approval points explicit. An agent must not treat silence as approval.
- **Traceable:** Connect requests to specifications, decisions, plans, tasks, tests, and implementation reports.
- **Artifact-driven:** Keep important project knowledge in version-controlled files rather than relying on chat history.
- **Practical:** Use a process that helps teams deliver software rather than creating paperwork for its own sake.
- **Adaptable:** Support both greenfield and brownfield projects, different technology stacks, and different levels of process rigor.
- **Understandable:** Prefer clear, concise documentation that another developer can review and maintain.

## Try the demo

The demo takes a change from request to delivery with approvals, tries lighter and stricter workflows, and shows validation catching mistakes. It works on a copy of [`examples/sample-project`](examples/sample-project), a small, complete change you can also use as a reference for the file formats. From a clone of this repository:

```sh
npm install
npm run demo
node dist/cli.js serve --directory examples/sample-project
```

The last command starts the web application with the sample project.

## Project status

codesdlc is pre-1.0. The command line, web application, artifact templates, workflow profiles, approvals, validation, 14 agent skills, and support for Codex and Claude Code are implemented and tested. The web application is read-only by design; editing stays in your editor and the command line. Until 1.0, minor releases may include breaking changes, which the [changelog](CHANGELOG.md) calls out.

## Repository structure

```text
codesdlc/
├── docs/         # Methodology, standards, and reference documentation
├── src/          # Command line, local server, and shared core services
├── web/          # Web application
├── templates/    # Project and artifact templates
├── skills/       # Agent-independent skills
├── policies/     # Workflow profile definitions
├── schemas/      # Configuration schema
├── examples/     # Sample project and end-to-end demo
└── tests/        # Automated tests
```

See [repository structure](docs/repository-structure.md) for details.

## Guiding documents

- [Vision](docs/vision.md): the problem codesdlc exists to solve and the future it aims to enable.
- [Principles](docs/principles.md): the rules that guide framework design and behavior.

## Contributing

The framework is being designed as an open project. Contributions should improve the methodology, make the artifacts easier to use, strengthen agent compatibility, or reduce unnecessary process overhead.

Before proposing a substantial change, please review the vision and principles. Changes to the framework's core methodology should explain the problem, the proposed approach, and the impact on existing workflows.

Contribution instructions will be added as the project structure and development process mature.

## License

codesdlc is distributed under the MIT License. See [LICENSE](LICENSE).
