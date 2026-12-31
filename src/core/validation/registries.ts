import { existsSync, readFileSync } from "node:fs";
import { join, relative, basename } from "node:path";
import { parse } from "yaml";
import { type ArtifactDefinition } from "../artifact-definitions.js";
import { isRootRegistry, isYearRegistry } from "../registry.js";
import { isRecord, type ArtifactIssue, type ArtifactRecord } from "./types.js";
export function validateRegistry(
  projectDirectory: string,
  definition: ArtifactDefinition,
  records: ArtifactRecord[]
): ArtifactIssue[] {
  const issues: ArtifactIssue[] = [];

  const indexPath = join(
    projectDirectory,
    definition.directory,
    "index.yml"
  );

  const displayIndex = relative(projectDirectory, indexPath);

  if (!existsSync(indexPath)) {
    issues.push({
      file: displayIndex,
      message: "Registry index is missing."
    });
    return issues;
  }

  let index: unknown;

  try {
    index = parse(readFileSync(indexPath, "utf8"));
  } catch (error) {
    issues.push({
      file: displayIndex,
      message: `Invalid YAML: ${
        error instanceof Error ? error.message : String(error)
      }`
    });
    return issues;
  }

  if (
    !isRecord(index) ||
    index.version !== 1 ||
    !Array.isArray(index.items)
  ) {
    issues.push({
      file: displayIndex,
      message: "Index must contain version: 1 and an items array."
    });
    return issues;
  }

  const indexedIds = new Set<string>();
  const actualById = new Map<string, ArtifactRecord>();

  for (const record of records) {
    if (!actualById.has(record.id)) {
      actualById.set(record.id, record);
    }
  }

  for (const item of index.items) {
    if (!isRecord(item)) {
      issues.push({
        file: displayIndex,
        message: "Each index item must be an object."
      });
      continue;
    }

    if (
      typeof item.id !== "string" ||
      typeof item.file !== "string" ||
      typeof item.status !== "string"
    ) {
      issues.push({
        file: displayIndex,
        message: "Each index item requires id, file, and status."
      });
      continue;
    }

    if (indexedIds.has(item.id)) {
      issues.push({
        file: displayIndex,
        message: `Duplicate index entry: ${item.id}.`
      });
      continue;
    }

    indexedIds.add(item.id);

    const actual = actualById.get(item.id);

    if (!actual) {
      issues.push({
        file: displayIndex,
        message: `Index entry ${item.id} has no matching artifact file.`
      });
      continue;
    }

    if (item.file !== basename(actual.file)) {
      issues.push({
        file: displayIndex,
        message: `Incorrect filename for ${item.id}; expected ${basename(actual.file)}.`
      });
    }

    if (item.status !== actual.status) {
      issues.push({
        file: displayIndex,
        message: `Status mismatch for ${item.id}; index says ${item.status}, artifact says ${actual.status}.`
      });
    }
  }

  for (const record of records) {
    if (!indexedIds.has(record.id)) {
      issues.push({
        file: record.file,
        message: `Artifact ${record.id} is missing from its registry index.`
      });
    }
  }

  return issues;
}

export function validateYearlyRegistry(
  projectDirectory: string,
  definition: ArtifactDefinition,
  records: ArtifactRecord[]
): ArtifactIssue[] {
  const issues: ArtifactIssue[] = [];

  const registryDirectory = join(
    projectDirectory,
    definition.directory
  );

  const rootIndexPath = join(registryDirectory, "index.yml");
  const displayRootIndex = relative(projectDirectory, rootIndexPath);

  if (!existsSync(rootIndexPath)) {
    issues.push({
      file: displayRootIndex,
      message: "Registry index is missing."
    });
    return issues;
  }

  let rootIndex: unknown;

  try {
    rootIndex = parse(readFileSync(rootIndexPath, "utf8"));
  } catch (error) {
    issues.push({
      file: displayRootIndex,
      message: `Invalid YAML: ${
        error instanceof Error ? error.message : String(error)
      }`
    });
    return issues;
  }

  if (!isRootRegistry(rootIndex)) {
    if (isRecord(rootIndex) && Array.isArray(rootIndex.items)) {
      issues.push({
        file: displayRootIndex,
        message:
          "Legacy flat registry detected. Migrate this registry to the yearly layout before validation."
      });
    } else {
      issues.push({
        file: displayRootIndex,
        message:
          "Root index must contain version: 1 and unique, valid YEAR/index.yml entries."
      });
    }

    return issues;
  }

  const actualById = new Map<string, ArtifactRecord>();

  for (const record of records) {
    if (!actualById.has(record.id)) {
      actualById.set(record.id, record);
    }
  }

  const indexedIds = new Set<string>();
  const registeredYears = new Set<number>();

  for (const yearEntry of rootIndex.years) {
    if (!isRecord(yearEntry)) {
      issues.push({
        file: displayRootIndex,
        message: "Each year entry must be an object."
      });
      continue;
    }

    const year = yearEntry.year;
    const expectedPath =
      typeof year === "number" ? `${year}/index.yml` : "";

    if (
      typeof year !== "number" ||
      !Number.isInteger(year) ||
      year < 2000 ||
      year > 9999 ||
      yearEntry.path !== expectedPath
    ) {
      issues.push({
        file: displayRootIndex,
        message:
          "Each year entry requires a valid year and matching YEAR/index.yml path."
      });
      continue;
    }

    if (registeredYears.has(year)) {
      issues.push({
        file: displayRootIndex,
        message: `Duplicate year entry: ${year}.`
      });
      continue;
    }

    registeredYears.add(year);

    const yearIndexPath = join(
      registryDirectory,
      expectedPath
    );

    const displayYearIndex = relative(
      projectDirectory,
      yearIndexPath
    );

    if (!existsSync(yearIndexPath)) {
      issues.push({
        file: displayYearIndex,
        message: `Yearly registry index for ${year} is missing.`
      });
      continue;
    }

    let yearIndex: unknown;

    try {
      yearIndex = parse(readFileSync(yearIndexPath, "utf8"));
    } catch (error) {
      issues.push({
        file: displayYearIndex,
        message: `Invalid YAML: ${
          error instanceof Error ? error.message : String(error)
        }`
      });
      continue;
    }

    if (!isYearRegistry(yearIndex, year)) {
      issues.push({
        file: displayYearIndex,
        message:
          `Yearly index must contain version: 1, year: ${year}, and an items array.`
      });
      continue;
    }

    for (const item of yearIndex.items) {
      if (!isRecord(item)) {
        issues.push({
          file: displayYearIndex,
          message: "Each index item must be an object."
        });
        continue;
      }

      if (
        typeof item.id !== "string" ||
        typeof item.file !== "string" ||
        typeof item.status !== "string"
      ) {
        issues.push({
          file: displayYearIndex,
          message: "Each index item requires id, file, and status."
        });
        continue;
      }

      if (indexedIds.has(item.id)) {
        issues.push({
          file: displayYearIndex,
          message: `Duplicate index entry: ${item.id}.`
        });
        continue;
      }

      indexedIds.add(item.id);

      const actual = actualById.get(item.id);

      if (!actual) {
        issues.push({
          file: displayYearIndex,
          message:
            `Index entry ${item.id} has no matching artifact file.`
        });
        continue;
      }

      const actualPath = actual.file;
      const expectedDirectory = `${definition.directory}/${year}`;

      if (!actualPath.startsWith(`${expectedDirectory}/`)) {
        issues.push({
          file: actual.file,
          message:
            `Artifact ${item.id} is stored under the wrong year directory.`
        });
      }

      if (
        actual.createdAt &&
        actual.createdAt.slice(0, 4) !== String(year)
      ) {
        issues.push({
          file: actual.file,
          message:
            `Artifact ${item.id} is stored in ${year}, but its creation date belongs to ${actual.createdAt.slice(0, 4)}.`
        });
      }

      if (item.file !== basename(actual.file)) {
        issues.push({
          file: displayYearIndex,
          message:
            `Incorrect filename for ${item.id}; expected ${basename(actual.file)}.`
        });
      }

      if (item.status !== actual.status) {
        issues.push({
          file: displayYearIndex,
          message:
            `Status mismatch for ${item.id}; index says ${item.status}, artifact says ${actual.status}.`
        });
      }
    }
  }

  for (const record of records) {
    if (!indexedIds.has(record.id)) {
      issues.push({
        file: record.file,
        message:
          `Artifact ${record.id} is missing from its yearly registry index.`
      });
    }

    if (record.createdAt) {
      const year = Number(record.createdAt.slice(0, 4));

      if (!registeredYears.has(year)) {
        issues.push({
          file: record.file,
          message:
            `Creation year ${year} is missing from the root registry index.`
        });
      }
    }
  }

  return issues;
}
