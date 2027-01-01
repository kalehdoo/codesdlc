import { useApi, type HelpResponse } from "../api.js";
import { CopyButton, Loading, PageTitle } from "../components.js";

export function Help() {
  const { data, error } = useApi<HelpResponse>("/api/help");
  if (!data) return <Loading error={error} />;
  const groups = [...new Set(data.commands.map(({ group }) => group))];
  return (
    <>
      <PageTitle title="Help">The suggested workflow, the commands you can run, and the skills your coding agent can use.</PageTitle>
      <section>
        <h2>Suggested workflow</h2>
        <p className="muted">How one change goes from request to merge in the standard workflow. Lighter workflow profiles need fewer steps. Replace the example IDs with your own, and run <code>codesdlc status CR-0002</code> at any point to see what comes next.</p>
        <ol className="help-list guide">
          {data.workflow.map(({ title, who, text, skills, commands }, index) => (
            <li key={title}>
              <h3>{index + 1}. {title}<span className="muted">{who}</span></h3>
              <div>
                <p>{text}</p>
                {skills && <p className="muted">{skills.length > 1 ? "Skills" : "Skill"}: {skills.map((skill, position) => <span key={skill}>{position > 0 && ", then "}<code>{skill}</code></span>)}</p>}
                {commands?.map((command) => <div key={command} className="command"><code>{command}</code><CopyButton text={command} label="Copy" /></div>)}
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h2>Commands</h2>
        <p className="muted">Run these in a terminal, in the project folder. To run one from elsewhere, add <code>--directory &lt;path&gt;</code>; <code>init</code> always uses the current folder.</p>
        {groups.map((group) => (
          <section key={group} className="help-group">
            <h3>{group}</h3>
            <ul className="help-list">
              {data.commands.filter((command) => command.group === group).map(({ name, description, example, options }) => (
                <li key={name}>
                  <h4><code>{name}</code></h4>
                  <div>
                    <p>{description}.</p>
                    {example && <div className="command"><code>{example}</code><CopyButton text={example} label="Copy" /></div>}
                    {options.length > 0 && (
                      <details>
                        <summary>Options</summary>
                        <dl className="settings">
                          {options.map((option) => <div key={option.name}><dt><code>{option.name}</code></dt><dd>{option.description}</dd></div>)}
                        </dl>
                      </details>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>
      <section>
        <h2>Skills</h2>
        <p className="muted">Instructions that <code>codesdlc init</code> installs for Codex and Claude Code, in the order a change usually needs them. Ask your agent for one by name, for example “Use the change-discovery skill for CR-0002”. In Claude Code you can also type <code>/change-discovery CR-0002</code>.</p>
        <ul className="help-list">
          {data.skills.map(({ name, summary, use }) => (
            <li key={name}>
              <h4><code>{name}</code></h4>
              <div><p>{summary}</p>{use && <p className="muted">{use}</p>}</div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
