
# codesdlc Repository Structure

codesdlc separates its methodology, reusable skills, project templates, agent adapters, and CLI implementation. Each area has a clear responsibility.

## Repository layout

```text
codesdlc/
├── README.md
├── LICENSE
├── CHANGELOG.md
├── package.json
├── tsconfig.json
├── docs/                      # Methodology, design, standards, and technical documentation
│   └── development/           # Maintainer guides, including the release checklist
├── templates/                 # Project files and artifact templates installed by init
├── policies/
│   └── workflow-profiles.yml
├── schemas/
│   └── codesdlc.schema.json
├── skills/                    # One folder per canonical skill, each with a SKILL.md
├── examples/
│   ├── sample-project/        # Reference project and regression fixture
│   └── demo/run-demo.mjs      # End-to-end demo (npm run demo)
├── src/
│   ├── cli.ts                 # Registers the commands
│   ├── commands/              # One file per command: options, prompts, output
│   ├── server/                # Local server for the web application and its read-only API
│   └── core/                  # Project services shared by every interface
│       ├── index.ts           # Public API (import from "codesdlc")
│       ├── project.ts         # Loading and validating a project's configuration
│       ├── config.ts          # Configuration paths and safe path resolution
│       ├── artifact-definitions.ts, artifact-locations.ts
│       ├── catalog.ts, catalog-file.ts, queries.ts
│       ├── help.ts            # Skills shown on the help page
│       ├── next-step.ts       # Suggested next step for a change
│       ├── project-files.ts   # Configured and detected project files
│       ├── project-store.ts   # In-memory view that follows file changes
│       ├── id-ledger.ts, registry.ts, frontmatter.ts, relationships.ts
│       ├── workflow-profiles.ts, workflow-gates.ts
│       ├── artifacts/         # Create, read, set status, bump version
│       ├── approvals/         # Pending approvals and recording decisions
│       ├── change-requests/   # Change request creation and registries
│       ├── decisions/         # PDR and CDR creation
│       ├── validation/        # Configuration, artifact, registry, and approval checks
│       └── init/              # Project detection, agent adapters, initialization
├── web/                       # React web application, built by Vite into dist/web
└── tests/                     # Automated tests (node --test)
```

## Directory responsibilities

| Directory | Responsibility |
|---|---|
| `docs/` | Methodology, design, standards, and technical documentation |
| `templates/` | Files copied or adapted into target projects |
| `policies/` | Default workflow profiles and governance policies |
| `schemas/` | Machine-readable configuration and artifact schemas |
| `skills/` | Canonical, agent-independent skills |
| `examples/` | The sample project and the end-to-end demo |
| `src/commands/` | The CLI: parse options, prompt, and print; no file or YAML handling |
| `src/server/` | The local HTTP API: routing and request checks; project data comes only from the core API |
| `src/core/` | Project services: configuration, catalog, queries, creation, status, versions, approvals, validation, workflow gates, and initialization |
| `web/` | The read-only web application: pages and navigation; project data comes only from the local server's API |
| `tests/` | Automated tests for the CLI and framework |

## Design boundaries

1. The methodology must not depend on a particular AI agent.
2. Skills contain reusable instructions, not CLI implementation logic.
3. Agent adapters (`src/core/init/adapters.ts`) stay thin and install the canonical instructions and skills.
4. Templates are source files. The installer decides where and how to install them.
5. Business logic belongs in `src/core`, not in CLI commands or skills. Commands only parse options, prompt, and print; core services never prompt, print, or exit. Every interface, including the planned web application, uses the same core services, so the rules are enforced identically. `tests/architecture.test.js` checks both directions.
6. The CLI must not silently overwrite user-owned files.
7. Installed project artifacts must remain readable and usable without the codesdlc CLI.

## Package distribution

The npm package includes the compiled CLI, core, and web application (`dist/`, without source maps) and the runtime resources they need: templates, policies, schemas, skills, and examples. Its main export is the core API (`import { loadProjectCatalog } from "codesdlc"`). Recording a human approval decision is not part of that API; it is available only through the interactive `record-approval` command.

Sources, tests, and documentation are not included; `tests/package.test.js` checks the package contents.
```
