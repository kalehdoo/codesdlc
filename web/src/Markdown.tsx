import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { artifactHref, splitArtifactIds } from "./routes.js";

interface TextNode { type: string; value?: string; url?: string; children?: TextNode[]; data?: { hName: string; hProperties: { className: string } } }

/** IDs such as FR-001 and TEST-PLAN-H5W0KD, and dates. Browsers would otherwise break them at a hyphen. */
const UNBROKEN = /\b(?:[A-Z]+(?:-[A-Z]+)*-(?=[A-Z]*\d)[0-9A-Z]+|\d{4}-\d{2}-\d{2})\b/;

function keepTogether(value: string): TextNode[] {
  return value.split(new RegExp(`(${UNBROKEN.source})`)).filter(Boolean).map((part): TextNode => UNBROKEN.test(part)
    ? { type: "unbroken", data: { hName: "span", hProperties: { className: "unbroken" } }, children: [{ type: "text", value: part }] }
    : { type: "text", value: part });
}

/** Turns mentions of existing artifacts into links, and keeps IDs on one line, except inside code and existing links. */
function linkArtifacts(exists: (id: string) => boolean) {
  const visit = (node: TextNode) => {
    if (!node.children || node.type === "link" || node.type === "linkReference") return;
    node.children = node.children.flatMap((child) => {
      visit(child);
      if (child.type !== "text" || child.value === undefined) return [child];
      return splitArtifactIds(child.value, exists).flatMap(({ text, id }): TextNode[] =>
        id ? [{ type: "link", url: artifactHref(id), children: [{ type: "text", value: text }] }] : keepTogether(text));
    });
  };
  return () => visit;
}

/** Artifact text without its YAML metadata, which pages show separately. */
export function markdownBody(content: string): string {
  return content.replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, "");
}

/**
 * Renders project text. Embedded HTML is shown as text, never run. Links to
 * local files and images have nowhere to go here, so they are shown as text.
 */
export function Markdown({ text, artifactIds = [] }: { text: string; artifactIds?: string[] }) {
  const ids = new Set(artifactIds);
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, linkArtifacts((id) => ids.has(id))]}
        components={{
          a: ({ href, children }) => /^https?:\/\//i.test(href ?? "")
            ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
            : href?.startsWith("#/") ? <a href={href}>{children}</a>
            : <span title={href}>{children}</span>,
          // Short code stays whole; long paths may break, so that they do not stretch a table.
          code: ({ className, children }) => <code className={className ?? (String(children).length <= 20 ? "unbroken" : undefined)}>{children}</code>,
          img: ({ alt, src }) => <span className="muted">[Image: {alt || String(src ?? "")}]</span>,
          table: ({ children }) => <div className="table-scroll"><table>{children}</table></div>
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
