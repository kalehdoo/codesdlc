/*
 * The one definition of what an artifact ID looks like. It has no imports, so
 * that the web application can use it too.
 *
 * An ID is a type prefix and a code. New codes are random: 6 to 16 digits and
 * uppercase letters without I, L, O, and U, with at least one digit, so that
 * words such as SPEC-REVIEW are not read as IDs. Any length in that range is
 * accepted, whatever length the project creates. Numbered IDs such as CR-0005,
 * created before 0.7.0, are still read.
 */
export const ID_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const MIN_ID_LENGTH = 6;
export const MAX_ID_LENGTH = 16;

const ID_CODE = `(?:(?=[A-Z]*\\d)[${ID_ALPHABET}]{${MIN_ID_LENGTH},${MAX_ID_LENGTH}}|\\d{4,})`;

/** Matches a whole string that is an ID with this prefix. */
export function idPattern(prefix: string): RegExp {
  return new RegExp(`^${prefix}-${ID_CODE}$`);
}

/** Finds IDs with any of these prefixes in text. `prefixes` is regular expression source. */
export function idsInText(prefixes: string): RegExp {
  return new RegExp(`\\b(?:${prefixes})-${ID_CODE}\\b`, "g");
}

/** Regular expression source for a prefix of any artifact type. */
export const ANY_PREFIX = "[A-Z]+(?:-[A-Z]+)*";
