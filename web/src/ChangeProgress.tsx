import type { ChangeOverview, ChangeStage } from "../../src/core/index.js";
import type { Artifact } from "./api.js";
import { ArtifactLinks, Status, words } from "./components.js";
import { artifactHref } from "./routes.js";

const STAGE_NAMES: Record<ChangeStage["stage"], string> = {
  specification: "Specification",
  implementation_plan: "Implementation plan",
  task_generation: "Tasks",
  test_plan: "Test plan",
  code_review: "Review",
  human_validation: "Human validation",
  implementation_report: "Implementation report"
};
const STATE_NAMES: Record<ChangeStage["state"], string> = { done: "Done", unfinished: "Unfinished", missing: "Not started", optional: "Not required" };

function summary(changeRequest: Artifact, change: ChangeOverview): { tone: string; text: string } {
  if (!change.applies) {
    return change.profile
      ? { tone: "neutral", text: `This change was closed as ${words(String(changeRequest.resolution))}, so nothing more is required.` }
      : { tone: "bad", text: "The project has no valid workflow configuration, so codesdlc cannot tell what this change needs." };
  }
  const count = change.issues.length + change.stages.reduce((total, stage) => total + stage.missing.length + stage.issues.length, 0);
  const closed = changeRequest.status === "closed";
  if (count === 0) return { tone: "good", text: closed ? "Closed with every workflow check met." : "Every workflow check for closing this change is met." };
  const things = `${count} ${count === 1 ? "thing" : "things"}`;
  return closed
    ? { tone: "bad", text: `Closed, but ${things} the workflow requires ${count === 1 ? "is" : "are"} missing.` }
    : { tone: "neutral", text: `${things} left before this change can be closed as completed.` };
}

function StageArtifact({ artifact, approvals }: { artifact: Artifact; approvals: Artifact[] }) {
  return (
    <li>
      <a className="id" href={artifactHref(artifact.id)}>{artifact.id}</a> <span>{artifact.title}</span> <Status value={artifact.status} />
      {approvals.length > 0 && (
        <ul>
          {approvals.map((approval) => (
            <li key={approval.path}>
              <a className="id" href={artifactHref(approval.id)}>{approval.id}</a>{" "}
              <span className="muted">
                {approval.artifactVersion === undefined ? "Approval" : `Approval of version ${approval.artifactVersion}`}
                {approval.artifactVersion !== undefined && approval.artifactVersion !== artifact.version && `, now version ${artifact.version}`}
              </span>{" "}
              <Status value={approval.status} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** A change request's artifacts by lifecycle stage, and what it still needs. */
export function ChangeProgress({ changeRequest, change }: { changeRequest: Artifact; change: ChangeOverview }) {
  const { tone, text } = summary(changeRequest, change);
  // Without requirements, a stage with nothing in it says nothing.
  const stages = change.stages.filter((stage) => change.applies || stage.artifacts.length > 0);
  return (
    <div className="progress">
      <p className={`notice ${tone}`}>{text}</p>
      {change.applies && change.profile && (
        <p className="muted">
          Follows the {words(change.profile)} workflow.
          {change.profile === "high_impact" && " Its impact analysis, security review, rollback plan, and release authorization are not checked here."}
        </p>
      )}
      {change.issues.map(({ message }) => <p key={message} className="notice bad">{message}</p>)}
      <ol className="stages">
        {stages.map((stage) => (
          <li key={stage.stage} className={change.applies ? stage.state : "optional"}>
            <h2>{STAGE_NAMES[stage.stage]}{change.applies && <span className="state">{STATE_NAMES[stage.state]}</span>}</h2>
            {stage.missing.map((requirement) => <p key={requirement}>Needs {requirement.replace(/_/g, " ")}.</p>)}
            {stage.issues.map(({ message }) => <p key={message} className="problem">{message}</p>)}
            {stage.artifacts.length > 0 && (
              <ul>
                {stage.artifacts.map((artifact) => (
                  <StageArtifact key={artifact.path} artifact={artifact} approvals={change.approvals.filter((approval) => approval.artifactId === artifact.id)} />
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
      {change.other.length > 0 && <section><h2>Other artifacts</h2><ArtifactLinks artifacts={change.other} /></section>}
    </div>
  );
}
