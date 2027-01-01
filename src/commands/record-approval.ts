import { Command, Option } from "commander";
import { execFileSync } from "node:child_process";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { resolve } from "node:path";
import {
  APPROVAL_DECISIONS,
  ensureApprovalRecord,
  findApprovalRequest,
  recordApprovalDecision,
  type ApprovalDecision
} from "../core/approvals/record.js";
import { APPROVAL_STAGE_TARGETS } from "../core/artifacts/create.js";

interface RecordApprovalOptions {
  decision: ApprovalDecision;
  stage?: string;
  comments?: string;
  directory: string;
}

function gitUserName(projectDirectory: string): string {
  try {
    return execFileSync("git", ["config", "user.name"], { cwd: projectDirectory, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

export function registerRecordApprovalCommand(program: Command): void {
  program
    .command("record-approval")
    .description("Record a human decision on an artifact, such as approving a specification (interactive terminal only)")
    .argument("<id>", "Artifact to decide on, for example SPEC-4M8T2X, or a pending approval, for example APPROVAL-2D8VKC")
    .addOption(new Option("--decision <decision>", "The human's decision").choices([...APPROVAL_DECISIONS]).makeOptionMandatory())
    .addOption(new Option("--stage <stage>", "What the decision is about; needed for a change request without a pending approval").choices(Object.keys(APPROVAL_STAGE_TARGETS)))
    .option("--comments <text>", "Comments or conditions to record with the decision")
    .option("-d, --directory <path>", "Project directory", process.cwd())
    .action(async (id: string, options: RecordApprovalOptions) => {
      const projectDirectory = resolve(options.directory);
      try {
        if (!stdin.isTTY || !stdout.isTTY) {
          throw new Error(
            "record-approval records a human decision, so it only runs in an interactive terminal. " +
            "It cannot be run from scripts or by AI agents; ask the approver to run it themselves."
          );
        }

        const request = findApprovalRequest(projectDirectory, id, options.stage);
        const { approval, target } = request;
        console.log(approval ? `\n${approval.id}: ${approval.title}` : `\nDecision on ${target.id} (an approval record will be created when you confirm)`);
        console.log(`  Stage:     ${request.stage ?? "(not set)"}`);
        console.log(`  Artifact:  ${target.id} version ${target.version} (${target.type}, currently ${target.status})`);
        console.log(`  Title:     ${target.title}`);
        console.log(`  File:      ${target.path}`);
        console.log(`  Decision:  ${options.decision}`);
        if (options.decision === "approved" && request.targetStatusOnApproval) {
          console.log(`  Effect:    ${target.id} status will change to ${request.targetStatusOnApproval}.`);
        }
        console.log("\nThis decision applies only to the exact version above. Review the artifact before you confirm.\n");

        const prompt = createInterface({ input: stdin, output: stdout });
        try {
          const suggested = gitUserName(projectDirectory);
          const answer = (await prompt.question(`Approver name${suggested ? ` [${suggested}]` : ""}: `)).trim();
          const approver = answer || suggested;
          if (!approver) throw new Error("An approver name is required.");

          const confirmation = (await prompt.question(
            `Record "${options.decision}" for ${target.id} version ${target.version} as ${approver}? Type yes to confirm: `
          )).trim().toLowerCase();
          if (confirmation !== "yes") {
            console.log("\nNo decision recorded.");
            return;
          }

          const recorded = recordApprovalDecision(projectDirectory, {
            approvalId: ensureApprovalRecord(projectDirectory, request),
            decision: options.decision,
            approver,
            comments: options.comments
          });
          console.log(`\nRecorded ${recorded.decision} for ${recorded.approvalId} at ${recorded.recordedAt}: ${recorded.approvalPath}`);
          if (recorded.targetStatusUpdated) {
            const update = recorded.targetStatusUpdated;
            console.log(`Updated ${update.id} status from ${update.from} to ${update.to}: ${update.path}`);
          } else if (recorded.decision !== "approved") {
            console.log(`${target.id} was not changed; update it as the decision requires and request approval again.`);
          }
          console.log("Run codesdlc validate to confirm the workflow state.");
        } finally {
          prompt.close();
        }
      } catch (error) {
        console.error(`\nApproval not recorded: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
      }
    });
}
