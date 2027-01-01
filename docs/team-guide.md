# Working as a team

Several developers can use codesdlc in one repository. Each works on a branch and merges through pull requests, as with code.

## Why branches do not clash

- Every new artifact gets a random ID, such as `CR-7K3F9Q`, so nobody needs to know which numbers others have taken, even offline.
- Every artifact is its own file, and codesdlc keeps no shared list that two branches would both change.

Two people who edit the same artifact can still conflict. Git shows this as it does for code, and the two of you decide on the text together. If an approved specification, plan, or test plan changes in the process, run `codesdlc bump-version` and have it approved again.

## Recommended habits

1. **Use the same codesdlc version.** Versions before 0.7.0 reject the new IDs, so upgrade together.
2. **Pull before you create a change request,** to see whether someone has already recorded the same need.
3. **Use one branch and one pull request for each change request,** including its artifacts and code.
4. **Check every pull request** by running `codesdlc validate`, and require the check to pass before merging. For example, as a step in your CI:

   ```sh
   npx --yes codesdlc@0.7.0 validate
   ```

   Use the version your team uses.
5. **Talk about the title, paste the ID.** Say "the CSV export change", and use the ID in links, commits, and pull requests. In commands, the start of the ID is enough: `codesdlc status CR-7K3`.

## Large projects

Codes have 6 characters by default, and codesdlc never picks one it can already see in your copy of the project. If you expect more than a few thousand artifacts of one type, use 8:

```yaml
numbering:
  id_length: 8
```

This affects only new IDs. Codes of different lengths work side by side.

## Clashes between older numbered IDs

Projects that used codesdlc before 0.7.0 have IDs such as `SPEC-0005`. They stay valid. Two branches that were both created with an older version can still hold different documents with the same number. Git reports a conflict, or `codesdlc validate` reports a duplicate ID.

Do not pick one side of the conflict: that loses a document, and an approval could end up pointing at a document its approver never saw. Instead:

1. Keep the document that is already on the main branch, with its ID and its approvals.
2. On the other branch, create the document again with `codesdlc create-artifact` (or `create-change-request`) and copy its content across. It gets a new random ID.
3. In that branch only, change links to the old number to the new ID, and remove the document that had the old number together with its approvals.
4. Ask for approval of the new document again. An approval covers one exact document.
5. Run `codesdlc validate` before you merge.
