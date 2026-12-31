import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { artifactHref, splitArtifactIds } from "./routes.js";

interface TextNode { type: string; value?: string; url?: string; children?: TextNode[] }

/** Turns mentions of existing artifacts into links, except inside code and existing links. */
function linkArtifacts(exists: (id: string) => boolean) {
  const visit = (node: TextNode) => {
    if (!node.children || node.type === "link" || node.type === "linkReference") return;
    node.children = node.children.flatMap((child) => {
      visit(child);
      if (child.type !== "text" || child.value === undefined) return [child];
      return splitArtifactIds(child.value, exists).map(({ text, id }): TextNode =>
        id ? { type: "link", url: artifactHref(id), children: [{ type: "text", value: text }] } : { type: "text", value: text });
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
          img: ({ alt, src }) => <span className="muted">[Image: {alt || String(src ?? "")}]</span>,
          table: ({ children }) => <div className="table-scroll"><table>{children}</table></div>
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
