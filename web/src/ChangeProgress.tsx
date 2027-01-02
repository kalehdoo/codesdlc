import type { ChangeOverview, ChangeStage, NextStep } from "../../src/core/index.js";
import type { Artifact } from "./api.js";
import { ArtifactLink, ArtifactLinks, CopyButton, STAGE_NAMES, Status, things, words } from "./components.js";
import { artifactHref, splitArtifactIds } from "./routes.js";

const STATE_NAMES: Record<ChangeStage["state"], string> = { done: "Done", unfinished: "Unfinished", missing: "Not started", optional: "Not required" };

function summary(changeRequest: Artifact, change: ChangeOverview): { tone: string; text: string } {
  if (!change.applies) {
    return change.profile
      ? { tone: "neutral", text: `This change was closed as ${words(String(changeRequest.resolution))}, so nothing more is required.` }
      : { tone: "bad", text: "The project has no valid workflow configuration, so codesdlc cannot tell what this change needs." };
  }
  const count = change.remaining;
  const closed = changeRequest.status === "closed";
  if (count === 0) return { tone: "good", text: closed ? "Closed with every workflow check met." : "Every workflow check for closing this change is met." };
  return closed
    ? { tone: "bad", text: `Closed, but ${things(count)} the workflow requires ${count === 1 ? "is" : "are"} missing.` }
    : { tone: "neutral", text: `${things(count)} left before this change can be closed as completed.` };
}

function StageArtifact({ artifact, approvals }: { artifact: Artifact; approvals: Artifact[] }) {
  return (
    <li>
      <ArtifactLink artifact={artifact} showType={false} /> <Status value={artifact.status} />
      {approvals.length > 0 && (
        <ul>
          {approvals.map((approval) => (
            <li key={approval.path}>
              <a href={artifactHref(approval.id)}>
                {approval.artifactVersion === undefined ? "Approval" : `Approval of version ${approval.artifactVersion}`}
                {approval.artifactVersion !== undefined && approval.artifactVersion !== artifact.version && `, now version ${artifact.version}`}
              </a>{" "}
              <span className="id muted">{approval.id}</span>{" "}
              <Status value={approval.status} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function NextStepBox({ step }: { step: NextStep }) {
  return (
    <section className="next-step">
      <h2>Next step</h2>
      <p>{splitArtifactIds(step.text, () => true).map(({ text, id }, index) => id ? <a key={index} className="id" href={artifactHref(id)}>{text}</a> : text)}</p>
      {step.skill && (
        <div className="option">
          <h3>Ask your agent</h3>
          <div className="command"><code>{step.skill.prompt}</code><CopyButton text={step.skill.prompt} label="Copy" /></div>
          <p className="muted">Paste it into Claude Code or Codex. In Claude Code you can also type <code>/{step.skill.name} {step.skill.id}</code>.</p>
        </div>
      )}
      {step.command && (
        <div className="option">
          <h3>{step.commandLabel}</h3>
          <div className="command"><code>{step.command}</code><CopyButton text={step.command} label="Copy" /></div>
          <p className="muted">{step.commandNote}</p>
        </div>
      )}
    </section>
  );
}

function RequiredApprovals({ approvals }: { approvals: ChangeOverview["requiredApprovals"] }) {
  return (
    <section className="next-step approvals">
      <h2>Needs your approval</h2>
      <p>Review {approvals.length === 1 ? "it" : "each one"}, then record your decision in a terminal. Use rejected or changes_requested in place of approved if needed.</p>
      {approvals.map(({ target, command }) => (
        <div key={command} className="option">
          <h3><ArtifactLink artifact={target} /> <span className="muted">version {target.version}</span></h3>
          <div className="command"><code>{command}</code><CopyButton text={command} label="Copy" /></div>
        </div>
      ))}
    </section>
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
      {change.requiredApprovals.length > 0 && <RequiredApprovals approvals={change.requiredApprovals} />}
      {change.nextStep && <NextStepBox step={change.nextStep} />}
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
