import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Artifact text without its YAML metadata, which pages show separately. */
export function markdownBody(content: string): string {
  return content.replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, "");
}

/**
 * Renders project text. Embedded HTML is shown as text, never run. Links to
 * local files and images have nowhere to go here, so they are shown as text.
 */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => /^https?:\/\//i.test(href ?? "")
            ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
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
