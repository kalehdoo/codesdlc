# codesdlc Configuration

## 1. Purpose

codesdlc configuration defines how the framework operates within an individual project.

The configuration controls:

- Project identification.
- Workflow profiles.
- Approval requirements.
- Agent assignments.
- Artifact locations.
- Artifact numbering.
- Skill installation.
- Documentation locations.

The configuration is stored in:

    sdlc/config/codesdlc.yml

## 2. Configuration principles

- YAML is the human-editable configuration format.
- Configuration must be validated against a versioned JSON Schema.
- Defaults must be documented and predictable.
- Unknown configuration properties should produce validation warnings or errors according to schema policy.
- Configuration changes must not silently weaken mandatory governance controls.
- Project-specific configuration must remain portable.

## 3. Workflow profiles

codesdlc supports three workflow profiles. `workflow.profile` sets the project default; the stage requirements of each profile are defined in the codesdlc package's `policies/workflow-profiles.yml`. Stage settings under `workflow` make a stage stricter for every change but cannot relax a profile requirement. A change request can use another profile through its `workflow_profile` field; see [`workflow-policies.md`](workflow-policies.md).

### Trivial

For small, low-risk changes.

Examples:

- Typographical corrections.
- Minor documentation changes.
- Simple configuration corrections.

The profile may reduce documentation and review overhead.

It must not bypass mandatory security controls or explicitly required human approvals.

### Standard

For normal product and engineering changes.

Examples:

- New application features.
- API changes.
- Database changes.
- UI enhancements.
- Integration development.

This is the default profile.

### High impact

For changes with significant risk or broad consequences.

Examples:

- Authentication or authorization changes.
- Security-sensitive modifications.
- Data migrations.
- Major architectural changes.
- Breaking API changes.
- Infrastructure changes.

This profile should require more extensive analysis, review, testing, and human oversight.

## 4. Artifact numbering

New artifacts get a type prefix and a random code, such as `CR-7K3F9Q`. One optional setting controls the length of the code for all types:

```yaml
numbering:
  id_length: 6   # 6 to 16; default 6
```

Use 8 if you expect more than a few thousand artifacts of one type. A change affects only new IDs; codes of any allowed length, and older numbered IDs such as `CR-0005`, stay valid.

## 5. Approval requirements

Approval requirements are configured independently for relevant lifecycle stages.

For example:

- Specification approval.
- Implementation plan approval.
- Test plan approval.
- Human validation.

The framework must distinguish between:

- Agent review.
- Human approval.
- Human validation.

These are separate activities and must not be treated as interchangeable.

## 6. Agent configuration

The project can designate:

- Primary agent.
- Independent reviewer.

The primary agent performs the main implementation workflow.

The reviewer evaluates the implementation independently where practical.

The framework should not assume that the primary and review agents must be different products. Independence should be recorded accurately.

## 7. Artifact locations

Artifact directories are configurable.

The default structure uses:

- `sdlc/registry/change-requests/`
- `sdlc/registry/agent-backlog/`
- `sdlc/specifications/`
- `sdlc/plans/`
- `sdlc/tasks/`
- `sdlc/test-plans/`
- `sdlc/reviews/`
- `sdlc/approvals/`
- `sdlc/reports/`

Decision records remain under:

    docs/decisions/

Artifact templates live in `sdlc/templates/artifacts/` by default. Set `artifacts.templates` to a project-root-relative directory to keep them elsewhere. `init` installs templates there, and the creation commands read a template from it, falling back to the template bundled with codesdlc when the project has no copy.

The CLI must respect configured paths.

## 8. Git branching

Branching is a project-wide setting, not a contributor preference. The `git.branching` section defines it:

```yaml
git:
  branching:
    strategy: per_change_request
    base_branch: main
    branch_name: "codesdlc/{change_request_id}"
    create: require_approval # require_approval | automatic
```

- `strategy`: `per_change_request` gives each change request its own branch.
- `base_branch`: the branch new change-request branches are created from. Set it to the project's actual default branch.
- `branch_name`: the naming pattern. `{change_request_id}` is replaced with the CR ID, so CR-7K3F9Q uses `codesdlc/CR-7K3F9Q`.
- `create`: `require_approval` means an agent asks a human before creating the branch; `automatic` lets an agent create and switch to it, provided no uncommitted work is affected.

Under either setting, agents check the current branch and working tree before changing code, preserve uncommitted work, and never switch to another branch, commit, or push without authorization. Each change request gets one pull request, from its branch to `base_branch`, titled `<CR-ID>: <title>`, such as `CR-7K3F9Q: JSON export`. An agent opens it when authorized; otherwise it hands over the title and description. A person merges it.

The CLI validates these fields against the schema but does not yet create branches or enforce the policy. Agents apply it through `sdlc/AGENT_RULES.md`.

## 9. Configuration precedence

Configuration and governance instructions may exist at multiple levels.

Use this precedence:

1. Platform and security restrictions.
2. Human-approved project rules.
3. Accepted Project Decision Records.
4. codesdlc governance rules.
5. Project configuration.
6. Approved change-specific artifacts.
7. Advisory guidelines.

Configuration must not override a higher-priority restriction.

When two approved instructions conflict, surface the conflict and request human clarification.

## 10. Configuration changes

Changes to configuration should be treated as controlled project changes.

The CLI must:

- Validate the proposed configuration.
- Show relevant differences.
- Identify changes to approval requirements.
- Explain any reduction in governance controls.
- Preserve the previous configuration.
- Require authorization for changes that weaken mandatory controls.

## 11. Version compatibility and migration

The current JSON Schema supports configuration version `1`. Validation rejects any unsupported version; it does not guess, rewrite, or downgrade configuration data.

The canonical path for new projects is `sdlc/config/codesdlc.yml`. For compatibility, codesdlc reads `sdlc/config/nodeweave.yml` only when the canonical file is absent. If both exist, the canonical file takes precedence.

Version 0.1.0 wrote `skills.source: nodeweave`. Validation accepts that value in the legacy file only; use `codesdlc` in `sdlc/config/codesdlc.yml`.

Support for the legacy path is deprecated. While a project relies on it, every CLI command prints a deprecation warning to standard error and otherwise behaves normally. The fallback will be removed only in a later breaking release that is announced in advance.

Initialization is not a migration command. When the legacy config is the active config, initialization preserves it, does not create a competing canonical config, and uses its configured artifact locations where available. It never silently renames, rewrites, or deletes the legacy file.

To migrate manually, make a backup, copy the legacy settings to `sdlc/config/codesdlc.yml`, update names and paths deliberately, validate the new file, and keep or remove the old file only through a separately reviewed project change. A future automated migration must show the proposed diff, preserve unknown project-specific data, and require explicit confirmation before writing.

## 12. Future extensions

Potential configuration capabilities include:

- Custom workflow profiles.
- Custom artifact types.
- Custom approval policies.
- Additional agent adapters.
- Custom project templates.
- CI validation policies.