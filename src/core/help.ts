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

export interface WorkflowStep {
  title: string;
  /** Who does it: a person, or the coding agent with a person's guidance. */
  who: "You" | "Agent";
  text: string;
  skills?: string[];
  commands?: string[];
}

/** The suggested path of one change under the standard workflow. */
export const WORKFLOW_GUIDE: WorkflowStep[] = [
  { title: "Create the change request", who: "You", text: "Say what you want and why, in your own words.", commands: ["codesdlc create-change-request"] },
  { title: "Agree on the change", who: "Agent", text: "Discovery asks about anything unclear; skip it when the request is already clear. The review then looks for gaps, duplicates, and conflicts.", skills: ["change-discovery", "request-review"] },
  { title: "Write the specification", who: "Agent", text: "Turns the request into requirements and acceptance criteria.", skills: ["specification"] },
  { title: "Review the specification", who: "Agent", text: "Use a new agent session, so the review is independent of the author.", skills: ["spec-review"] },
  { title: "Approve the specification", who: "You", text: "Read it, then record your decision. To ask for changes, use changes_requested in place of approved.", commands: ["codesdlc record-approval SPEC-4M8T2X --decision approved"] },
  { title: "Plan the implementation", who: "Agent", text: "Describes the technical approach, risks, and order of work.", skills: ["implementation-planning"] },
  { title: "Approve the plan", who: "You", text: "Check the approach before it is split into tasks.", commands: ["codesdlc record-approval PLAN-9QH3ZB --decision approved"] },
  { title: "Break the plan into tasks", who: "Agent", text: "Each task gets its own scope and acceptance criteria.", skills: ["ticket-generation"] },
  { title: "Plan the tests", who: "Agent", text: "Maps each requirement and task to the tests that will prove it.", skills: ["test-planning"] },
  { title: "Approve the test plan", who: "You", text: "Tasks cannot start until the specification, plan, and test plan are approved.", commands: ["codesdlc record-approval TEST-PLAN-H5W0KD --decision approved"] },
  { title: "Implement and open a pull request", who: "Agent", text: "Works on a branch for this change only, then opens one pull request named after the change request, such as “CR-7K3F9Q: JSON export”. The agent asks before it pushes.", skills: ["implementation"] },
  { title: "Review the code", who: "Agent", text: "Again in a new session. Fix the findings before moving on.", skills: ["code-review"] },
  { title: "Validate the result", who: "You", text: "The agent prepares what to check. Try the change yourself, then record your decision.", skills: ["human-validation-preparation"], commands: ["codesdlc record-approval CR-7K3F9Q --stage human_validation --decision approved"] },
  { title: "Report, close, and merge", who: "You", text: "The agent writes the final report. Close the change request, then merge its pull request.", skills: ["implementation-report"], commands: ["codesdlc set-status CR-7K3F9Q closed --resolution completed"] }
];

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
