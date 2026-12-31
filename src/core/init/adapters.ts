export interface AgentAdapter {
  readonly name: "codex" | "claude";
  readonly instructionTemplate: "AGENTS.md" | "CLAUDE.md";
  readonly instructionPath: "AGENTS.md" | "CLAUDE.md";
  readonly skillsDirectory: ".agents/skills" | ".claude/skills";
}

export const AGENT_ADAPTERS: Readonly<Record<AgentAdapter["name"], AgentAdapter>> = {
  codex: {
    name: "codex",
    instructionTemplate: "AGENTS.md",
    instructionPath: "AGENTS.md",
    skillsDirectory: ".agents/skills"
  },
  claude: {
    name: "claude",
    instructionTemplate: "CLAUDE.md",
    instructionPath: "CLAUDE.md",
    skillsDirectory: ".claude/skills"
  }
};

export type AgentName = AgentAdapter["name"];

/**
 * Parse a comma-separated agent list such as "codex,claude", or "both".
 * Rejects unknown agents and an empty selection; removes duplicates.
 */
export function parseAgentList(value: string): AgentName[] {
  const supported = Object.keys(AGENT_ADAPTERS) as AgentName[];
  const input = value.trim().toLowerCase() === "both" ? supported.join(",") : value;
  const agents = input.split(",").map((agent) => agent.trim().toLowerCase()).filter(Boolean);
  const invalid = agents.filter((agent) => !supported.includes(agent as AgentName));
  if (invalid.length > 0) throw new Error(`Unsupported agent(s): ${invalid.join(", ")}. Use codex, claude, or both.`);
  const unique = [...new Set(agents)] as AgentName[];
  if (unique.length === 0) throw new Error("Select at least one agent.");
  return unique;
}
