import { join, relative } from "node:path";
import { ARTIFACT_REFERENCE_PATTERN } from "../artifact-definitions.js";
import { type ArtifactReference } from "../relationships.js";
import { validateWorkflowGates } from "../workflow-gates.js";
import { resolveArtifactLocations } from "../artifact-locations.js";
import { type ArtifactIssue, type ArtifactRecord, type ArtifactValidationResult } from "./types.js";
import { findMarkdownFiles, validateArtifactFile } from "./artifact-file.js";
import { validateRegistry, validateYearlyRegistry } from "./registries.js";
import { validateApprovals } from "./approvals.js";

export type { ArtifactIssue, ArtifactValidationResult } from "./types.js";

export function validateArtifacts(
  projectDirectory: string,
  projectConfig?: unknown
): ArtifactValidationResult {
  const issues: ArtifactIssue[] = [];
  const allRecords: ArtifactRecord[] = [];
  const recordsById = new Map<string, ArtifactRecord>();
  let checked = 0;

  const configuredDefinitions = resolveArtifactLocations(projectDirectory, projectConfig, { fallbackToDefaults: true })
    .map(({ definition, directory }) => ({ ...definition, directory: relative(projectDirectory, directory) }));

  for (const definition of configuredDefinitions) {
    const directory = join(projectDirectory, definition.directory);
    const files = findMarkdownFiles(directory);
    const records: ArtifactRecord[] = [];

    for (const file of files) {
      checked++;

      const result = validateArtifactFile(
        file,
        definition,
        projectDirectory
      );

      issues.push(...result.issues);

      if (result.record) {
        records.push(result.record);
        allRecords.push(result.record);

        const existing = recordsById.get(result.record.id);

        if (existing) {
          issues.push({
            file: result.record.file,
            message: `Duplicate artifact ID ${result.record.id}; also used in ${existing.file}.`
          });
        } else {
          recordsById.set(result.record.id, result.record);
        }
      }
    }

        if (definition.prefix === "CR") {
      issues.push(
        ...validateYearlyRegistry(
          projectDirectory,
          definition,
          records
        )
      );
    } else if (definition.prefix === "AB") {
      issues.push(
        ...validateRegistry(
          projectDirectory,
          definition,
          records
        )
      );
    }
  }

  const approvalRecords = allRecords.filter(
    (record) => record.id.startsWith("APPROVAL-")
  );

  issues.push(
    ...validateApprovals(approvalRecords, recordsById)
  );

  if (projectConfig !== undefined) {
    issues.push(...validateWorkflowGates(allRecords, projectConfig));
  }

  for (const record of allRecords) {
    const references = [
      ...record.references,
      ...(record.content.match(ARTIFACT_REFERENCE_PATTERN) ?? []).map((id): ArtifactReference => ({
        id,
        field: "body"
      }))
    ];
    const seenReferences = new Set<string>();

    for (const reference of references) {
      const key = `${reference.field}:${reference.id}`;
      if (seenReferences.has(key) || reference.id === record.id) continue;
      seenReferences.add(key);

      const target = recordsById.get(reference.id);
      if (!target) {
        issues.push({
          file: record.file,
          message: `Reference ${reference.id} does not match an existing artifact.`
        });
        continue;
      }

      if (
        reference.expectedPrefixes &&
        !reference.expectedPrefixes.includes(target.prefix)
      ) {
        issues.push({
          file: record.file,
          message: `Reference ${reference.id} in ${reference.field} must target ${reference.expectedPrefixes.join(" or ")} artifact(s).`
        });
      }
    }
  }

  return {
    valid: issues.length === 0,
    checked,
    issues
  };
}
