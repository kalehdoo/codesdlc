import type { Command } from "commander";
import type { CommandHelp } from "../core/index.js";

/** What the CLI definitions do not say: where each command belongs, and an example. */
const DETAILS: Record<string, { group: string; example: string }> = {
  "init": { group: "Set up", example: "codesdlc init --template brownfield --agents codex,claude --yes" },
  "create-change-request": { group: "Create", example: "codesdlc create-change-request" },
  "create-decision-record": { group: "Create", example: "codesdlc create-decision-record --type cdr" },
  "create-artifact": { group: "Create", example: 'codesdlc create-artifact --type SPEC --title "JSON export" --reference change_request=CR-7K3F9Q' },
  "set-status": { group: "Move work forward", example: "codesdlc set-status TASK-C6R1VE in_progress" },
  "bump-version": { group: "Move work forward", example: 'codesdlc bump-version SPEC-4M8T2X --reason "Add the empty-list requirement"' },
  "record-approval": { group: "Move work forward", example: "codesdlc record-approval SPEC-4M8T2X --decision approved" },
  "list": { group: "Look around", example: "codesdlc list --type TASK --status in_progress" },
  "show": { group: "Look around", example: "codesdlc show CR-7K3F9Q --related" },
  "search": { group: "Look around", example: 'codesdlc search "export" --type SPEC' },
  "status": { group: "Look around", example: "codesdlc status CR-7K3F9Q" },
  "serve": { group: "Look around", example: "codesdlc serve --port 5000" },
  "validate": { group: "Check and maintain", example: "codesdlc validate" },
  "validate-artifacts": { group: "Check and maintain", example: "codesdlc validate-artifacts" },
  "catalog rebuild": { group: "Check and maintain", example: "codesdlc catalog rebuild" }
};

/** Every command of the CLI, for display. Read from the CLI's own definitions, so it cannot fall behind them. */
export function describeCommands(program: Command): CommandHelp[] {
  const visit = (command: Command, parents: string[]): CommandHelp[] => {
    const path = [...parents, command.name()];
    if (command.commands.length > 0) return command.commands.flatMap((child) => visit(child, path));
    const name = path.join(" ");
    return [{
      name,
      group: DETAILS[name]?.group ?? "Other",
      description: command.description(),
      example: DETAILS[name]?.example,
      options: [
        ...command.registeredArguments.map((argument) => ({ name: argument.required ? `<${argument.name()}>` : `[${argument.name()}]`, description: argument.description })),
        // Every project command has --directory; the page explains it once.
        ...command.options.filter((option) => option.long !== "--directory").map((option) => ({ name: option.flags, description: option.description }))
      ]
    }];
  };
  return program.commands.flatMap((command) => visit(command, []));
}
