import { randomInt } from "node:crypto";
import { ID_ALPHABET, MAX_ID_LENGTH, MIN_ID_LENGTH } from "./id-pattern.js";

export const DEFAULT_ID_LENGTH = 6;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The length of the random code in new IDs: `numbering.id_length`, or the default. */
export function configuredIdLength(projectConfig: unknown): number {
  const numbering = isRecord(projectConfig) && isRecord(projectConfig.numbering) ? projectConfig.numbering : {};
  const length = numbering.id_length ?? DEFAULT_ID_LENGTH;
  if (typeof length !== "number" || !Number.isInteger(length) || length < MIN_ID_LENGTH || length > MAX_ID_LENGTH) {
    throw new Error(`numbering.id_length must be a whole number from ${MIN_ID_LENGTH} to ${MAX_ID_LENGTH}.`);
  }
  return length;
}

/**
 * A new ID such as CR-7K3F9Q. The code is random, so that people working on
 * separate branches do not pick the same one; `taken` rules out the IDs this
 * copy of the project can see.
 */
export function createArtifactId(prefix: string, projectConfig: unknown, taken: Iterable<string>): string {
  const length = configuredIdLength(projectConfig);
  const used = new Set(taken);
  while (true) {
    const code = Array.from({ length }, () => ID_ALPHABET[randomInt(ID_ALPHABET.length)]).join("");
    const id = `${prefix}-${code}`;
    // A digit tells it from a word, and a letter from an old numbered ID.
    if (/\d/.test(code) && /[A-Z]/.test(code) && !used.has(id)) return id;
  }
}

/** The file name of a new artifact: its ID, then its title for people. Renaming the title does not rename the file. */
export function artifactFileName(id: string, title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return `${slug ? `${id}-${slug}` : id}.md`;
}
