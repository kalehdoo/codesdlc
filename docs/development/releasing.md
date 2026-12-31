# Releasing codesdlc

This checklist is for maintainers publishing a codesdlc version to npm.

## Before a release

1. Confirm the release is allowed. The first public release waits until the Phase 1 exit criteria in [`new-design-plan.md`](../new-design-plan.md) are met.
2. Start from an up-to-date `main` with a clean working tree.
3. Run `npm test`. All tests must pass, including the package-content test and the end-to-end demo.
4. Move the entries under `## [Unreleased]` in [`CHANGELOG.md`](../../CHANGELOG.md) into a new `## [x.y.z] - YYYY-MM-DD` section. Call out breaking changes under **Changed** or **Removed**; before 1.0, a breaking change bumps the minor version.
5. Set `version` in `package.json` to the same version (`npm version x.y.z --no-git-tag-version`).

## Check the package

1. Run `npm pack`. The `prepack` script rebuilds `dist/` first.
2. Inspect the file list: it must include `dist/`, `templates/`, `skills/`, `policies/`, `schemas/`, `examples/`, `README.md`, `LICENSE`, and `CHANGELOG.md`, and must not include `src/`, `tests/`, `docs/`, or source maps. `tests/package.test.js` checks this.
3. Install the tarball into an empty directory and try it on a scratch project:

   ```sh
   npm install /path/to/codesdlc-x.y.z.tgz
   npx codesdlc --version
   npx codesdlc init --template brownfield --agents codex,claude --yes
   npx codesdlc validate
   node node_modules/codesdlc/examples/demo/run-demo.mjs
   ```

## Publish

1. Commit the changelog and version, open a pull request, and merge it.
2. Tag the merge commit `vx.y.z` and push the tag.
3. Run `npm publish` from the tagged commit (use `--tag next` for a pre-release).
4. Create a GitHub release from the tag with the changelog section as its notes.
5. Add a fresh `## [Unreleased]` section to the changelog.

Publishing is an owner action: it is outward-facing and cannot be fully undone.
