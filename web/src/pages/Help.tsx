import { useApi, type HelpResponse } from "../api.js";
import { CopyButton, Loading, PageTitle } from "../components.js";

export function Help() {
  const { data, error } = useApi<HelpResponse>("/api/help");
  if (!data) return <Loading error={error} />;
  const groups = [...new Set(data.commands.map(({ group }) => group))];
  return (
    <>
      <PageTitle title="Help">The commands you can run and the skills your coding agent can use.</PageTitle>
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
        <p className="muted">Instructions that <code>codesdlc init</code> installs for Codex and Claude Code, in the order a change usually needs them. Ask your agent for one by name, for example “Use the change-discovery skill for CR-0002”.</p>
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
