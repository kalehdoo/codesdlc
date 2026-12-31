import { parseDocument } from "yaml";

export const FRONTMATTER_PATTERN = /^(---[ \t]*\r?\n)([\s\S]*?)(\r?\n---[ \t]*(?:\r?\n|$))/;

/**
 * Set metadata fields in a Markdown artifact's YAML frontmatter, keeping the
 * rest of the frontmatter (comments, field order) and the body unchanged.
 * A value of undefined removes the field.
 */
export function updateFrontmatter(content: string, values: Record<string, string | number | undefined>): string {
  const match = content.match(FRONTMATTER_PATTERN);
  if (!match) throw new Error("The artifact has no YAML frontmatter.");
  const document = parseDocument(match[2]);
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) document.delete(key);
    // A new plain scalar, so an empty quoted template value does not keep its quotes.
    else document.set(key, document.createNode(value));
  }
  return `${match[1]}${document.toString().trimEnd()}${match[3]}${content.slice(match[0].length)}`;
}
