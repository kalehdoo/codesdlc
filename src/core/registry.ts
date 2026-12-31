import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname } from "node:path";
import { parse, stringify } from "yaml";

export interface RegistryYearEntry {
  year: number;
  path: string;
}

export interface RootRegistry {
  version: 1;
  years: RegistryYearEntry[];
}

export interface YearRegistry<T = unknown> {
  version: 1;
  year: number;
  items: T[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidYear(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 2000 && value <= 9999;
}

export function isRootRegistry(value: unknown): value is RootRegistry {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.years)) return false;

  const seen = new Set<number>();
  for (const entry of value.years) {
    if (!isRecord(entry) || !isValidYear(entry.year) || entry.path !== `${entry.year}/index.yml` || seen.has(entry.year)) {
      return false;
    }
    seen.add(entry.year);
  }
  return true;
}

export function isYearRegistry(value: unknown, expectedYear?: number): value is YearRegistry {
  return isRecord(value) &&
    value.version === 1 &&
    isValidYear(value.year) &&
    (expectedYear === undefined || value.year === expectedYear) &&
    Array.isArray(value.items);
}

export function createRootRegistry(): RootRegistry {
  return { version: 1, years: [] };
}

export function createYearRegistry<T = unknown>(year: number, items: T[] = []): YearRegistry<T> {
  if (!isValidYear(year)) throw new Error(`Invalid registry year: ${year}.`);
  return { version: 1, year, items };
}

export function registerYear(root: RootRegistry, year: number): void {
  if (!isValidYear(year)) throw new Error(`Invalid registry year: ${year}.`);
  if (!root.years.some((entry) => entry.year === year)) {
    root.years.push({ year, path: `${year}/index.yml` });
    root.years.sort((left, right) => left.year - right.year);
  }
}

export function writeRegistryTextFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const temporaryPath = `${path}.${process.pid}.${randomUUID()}.tmp`;

  try {
    writeFileSync(temporaryPath, content, { encoding: "utf8", flag: "wx" });
    renameSync(temporaryPath, path);
  } finally {
    if (existsSync(temporaryPath)) unlinkSync(temporaryPath);
  }
}

export function writeRegistryFile(path: string, registry: unknown): void {
  writeRegistryTextFile(path, stringify(registry));
}

export interface RegistryIndexEntry {
  id: string;
  file: string;
  status: string;
}

/**
 * Add or update an artifact's entry in a registry index (the `index.yml`
 * beside CR and AB files), keeping entries in ID order. Returns the index's
 * previous content, or null if it did not exist, so callers can roll back.
 */
export function upsertRegistryIndexEntry(indexPath: string, entry: RegistryIndexEntry): string | null {
  const original = existsSync(indexPath) ? readFileSync(indexPath, "utf8") : null;
  const index = original === null ? { version: 1, items: [] } : parse(original) as unknown;
  if (!isRecord(index) || !Array.isArray(index.items)) {
    throw new Error(`Registry index ${indexPath} must contain an items array.`);
  }

  const items = index.items as unknown[];
  const position = items.findIndex((item) => isRecord(item) && item.id === entry.id);
  if (position >= 0) {
    items[position] = { ...(items[position] as Record<string, unknown>), ...entry };
  } else {
    items.push({ ...entry });
  }
  items.sort((left, right) => {
    const leftId = isRecord(left) && typeof left.id === "string" ? left.id : "";
    const rightId = isRecord(right) && typeof right.id === "string" ? right.id : "";
    return leftId.localeCompare(rightId, undefined, { numeric: true });
  });

  writeRegistryFile(indexPath, index);
  return original;
}

/** Restore a file to content captured earlier (null means it did not exist). */
export function restoreRegistryTextFile(path: string, original: string | null): void {
  if (original === null) {
    if (existsSync(path)) unlinkSync(path);
  } else {
    writeRegistryTextFile(path, original);
  }
}
