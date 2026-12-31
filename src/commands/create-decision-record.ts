import { Command } from "commander";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { resolve } from "node:path";
import { createDecisionRecord, type DecisionRecordType } from "../core/decisions/create.js";

/**
 * Reads answers line by line from one async iterator. Unlike
 * `readline.question()`, this keeps lines that arrive before their prompt,
 * so piped input works as well as typing.
 */
interface Answers {
  lines: AsyncIterator<string>;
}

async function nextLine(answers: Answers, prompt: string): Promise<string> {
  stdout.write(prompt);
  const line = await answers.lines.next();
  if (line.done) throw new Error("Input ended before the decision record was completed.");
  return line.value;
}

async function askRequired(answers: Answers, label: string, defaultValue = ""): Promise<string> {
  while (true) {
    const suffix = defaultValue ? ` [${defaultValue}]` : "";
    const value = (await nextLine(answers, `${label}${suffix}: `)).trim() || defaultValue;
    if (value) return value;
    console.log("This value is required.");
  }
}

async function askMultiline(answers: Answers, label: string): Promise<string> {
  console.log(`${label} (enter a blank line to finish):`);
  const lines: string[] = [];
  while (true) {
    const line = await nextLine(answers, "> ");
    if (!line.trim()) {
      if (lines.length) return lines.join("\n").trim();
      console.log("This value is required.");
      continue;
    }
    lines.push(line);
  }
}

export function registerCreateDecisionRecordCommand(program: Command): void {
  program
    .command("create-decision-record")
    .description("Create a project or change decision record from its template")
    .requiredOption("--type <pdr|cdr>", "Decision record type")
    .option("-d, --directory <path>", "Project directory", process.cwd())
    .action(async (options: { type: string; directory: string }) => {
      if (options.type !== "pdr" && options.type !== "cdr") {
        console.error("Decision record type must be pdr or cdr.");
        process.exitCode = 1;
        return;
      }

      const terminal = createInterface({ input: stdin, output: stdout });
      const answers: Answers = { lines: terminal[Symbol.asyncIterator]() };
      try {
        const type = options.type as DecisionRecordType;
        const title = await askRequired(answers, "Title");
        const createdBy = await askRequired(answers, "Created by");
        const changeRequest = type === "cdr" ? await askRequired(answers, "Change request ID") : undefined;
        const context = await askMultiline(answers, "Context");
        const decision = await askMultiline(answers, "Decision");
        const consequences = await askMultiline(answers, "Consequences");
        const confirmation = (await askRequired(answers, "Create this decision record? (yes/no)", "yes")).toLowerCase();
        if (confirmation !== "yes" && confirmation !== "y") {
          console.log("Decision-record creation cancelled.");
          return;
        }

        const created = createDecisionRecord(resolve(options.directory), type, {
          title,
          createdBy,
          changeRequest,
          context,
          decision,
          consequences
        });
        console.log(`\nCreated ${created.id}: ${created.filePath}`);
      } catch (error) {
        console.error(`\nDecision-record creation failed: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
      } finally {
        terminal.close();
      }
    });
}
