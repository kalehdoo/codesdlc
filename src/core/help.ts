import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { getFrameworkRoot } from "./paths.js";

export interface CommandHelp {
  name: string;
  group: string;
  description: string;
  example?: string;
  /** Arguments and options. */
  options: { name: string; description: string }[];
}

export interface SkillHelp {
  name: string;
  /** What the skill does, in a sentence. */
  summary: string;
  /** When to use it, when the skill says so. */
  use?: string;
}

/** The order in which a change usually needs them. Skills not named here come last. */
const LIFECYCLE_ORDER = [
  "project-discovery", "change-discovery", "request-review", "specification", "requirements-clarification", "decision-proposal", "spec-review",
  "implementation-planning", "ticket-generation", "test-planning", "implementation", "code-review", "human-validation-preparation", "implementation-report"
];

/** The agent skills that ship with codesdlc, described by their own files. */
export function listSkills(): SkillHelp[] {
  const root = join(getFrameworkRoot(), "skills");
  const position = (name: string) => LIFECYCLE_ORDER.includes(name) ? LIFECYCLE_ORDER.indexOf(name) : LIFECYCLE_ORDER.length;
  return readdirSync(root)
    .map((name) => join(root, name, "SKILL.md"))
    .filter((file) => existsSync(file))
    .map((file): SkillHelp => {
      const [, frontmatter = ""] = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, "utf8")) ?? [];
      const { name, description } = parse(frontmatter) as { name: string; description: string };
      const sentences = description.split(/(?<=\.)\s+(?=[A-Z])/);
      return { name, summary: sentences[0], use: sentences.find((sentence) => /^Use\b/.test(sentence)) };
    })
    .sort((a, b) => position(a.name) - position(b.name) || a.name.localeCompare(b.name));
}
