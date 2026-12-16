import {
  createEffect,
  createSignal,
  onCleanup,
  type Component,
} from "solid-js";
import DOMPurify from "dompurify";
import { Marked } from "marked";
import "katex/dist/katex.min.css";
import { settingsStore } from "../../store/settingsStore";
import { highlightCode } from "../../utils/syntaxHighlight";

interface MarkdownPreviewProps {
  content: string;
  /** When true, renders inline without its own full-pane scroll container (e.g. PR descriptions/comments). */
  inline?: boolean;
}

const BLOCK_MATH_RE = /\$\$([\s\S]+?)\$\$/g;
const INLINE_MATH_RE = /(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)\$/g;

let mermaidSeq = 0;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function renderMathInMarkdown(markdown: string): Promise<string> {
  if (!markdown.includes("$")) return markdown;
  const katexMod = await import("katex");
  const katex = katexMod.default;

  // Preserve fenced code blocks & inline code so $ inside code is untouched.
  const placeholders: string[] = [];
  const stash = (raw: string) => {
    const idx = placeholders.push(raw) - 1;
    return `@@MD_CODE_${idx}@@`;
  };

  let protectedText = markdown
    .replace(/```[\s\S]*?```/g, stash)
    .replace(/`[^`\n]+`/g, stash);

  protectedText = protectedText.replace(
    BLOCK_MATH_RE,
    (_m, expr: string) => {
      try {
        return `<div class="md-math-block">${katex.renderToString(expr.trim(), {
          displayMode: true,
          throwOnError: false,
        })}</div>`;
      } catch {
        return _m;
      }
    },
  );

  protectedText = protectedText.replace(
    INLINE_MATH_RE,
    (_m, expr: string) => {
      try {
        return katex.renderToString(expr.trim(), {
          displayMode: false,
          throwOnError: false,
        });
      } catch {
        return _m;
      }
    },
  );

  return protectedText.replace(
    /@@MD_CODE_(\d+)@@/g,
    (_m, idx: string) => placeholders[Number(idx)] ?? "",
  );
}

const markedInstance = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    code({ text, lang }) {
      const normalized = (lang ?? "").trim().toLowerCase();
      if (normalized === "mermaid") {
        return `<div class="md-mermaid"><pre class="md-mermaid-source">${escapeHtml(text)}</pre></div>`;
      }
      const highlighted = normalized
        ? highlightCode(text, `snippet.${normalized}`)
        : escapeHtml(text);
      const langBadge = normalized
        ? `<div class="md-code-lang">${escapeHtml(normalized)}</div>`
        : "";
      return `<div class="md-code-wrap">${langBadge}<pre class="md-code-pre"><code class="font-mono">${highlighted}</code></pre></div>`;
    },
  },
});

const MarkdownPreview: Component<MarkdownPreviewProps> = (props) => {
  const [renderedHtml, setRenderedHtml] = createSignal("");
  let containerRef: HTMLElement | undefined;

  // Step 1: Parse Markdown + KaTeX math and sanitize HTML.
  createEffect(() => {
    const raw = props.content;
    let cancelled = false;

    void (async () => {
      const withMath = await renderMathInMarkdown(raw);
      if (cancelled) return;
      const html = await markedInstance.parse(withMath);
      if (cancelled) return;
      const clean = DOMPurify.sanitize(html, {
        ADD_ATTR: ["aria-hidden"],
      });
      setRenderedHtml(clean);
    })();

    onCleanup(() => {
      cancelled = true;
    });
  });

  // Step 2: Hydrate Mermaid diagrams after renderedHtml is committed to DOM.
  createEffect(() => {
    const html = renderedHtml();
    const isDark = settingsStore.resolvedThemeMode() === "dark";
    if (!html) return;

    let cancelled = false;
    const rafId = requestAnimationFrame(() => {
      if (cancelled || !containerRef) return;
      const nodes = Array.from(
        containerRef.querySelectorAll<HTMLElement>(".md-mermaid"),
      );
      if (nodes.length === 0) return;

      void import("mermaid")
        .then(async ({ default: mermaid }) => {
          if (cancelled) return;
          mermaid.initialize({
            startOnLoad: false,
            securityLevel: "loose",
            theme: isDark ? "dark" : "default",
            fontFamily: "var(--ui-font)",
            flowchart: { htmlLabels: true },
          });

          for (const node of nodes) {
            if (cancelled) return;
            const sourceEl = node.querySelector(".md-mermaid-source");
            const diagram = (sourceEl?.textContent ?? "").trim();
            if (!diagram) continue;
            try {
              const id = `ono-mermaid-${++mermaidSeq}`;
              const { svg } = await mermaid.render(id, diagram);
              if (!cancelled) {
                node.innerHTML = DOMPurify.sanitize(svg, {
                  USE_PROFILES: { svg: true, svgFilters: true, html: true },
                  ADD_TAGS: ["foreignObject"],
                });
              }
            } catch (err) {
              if (!cancelled) {
                const msg = err instanceof Error ? err.message : String(err);
                node.innerHTML = `<div class="md-mermaid-error">Mermaid diagram error: ${escapeHtml(msg)}</div><pre class="md-mermaid-source">${escapeHtml(diagram)}</pre>`;
              }
            }
          }
        })
        .catch((err) => {
          if (cancelled) return;
          const msg = err instanceof Error ? err.message : String(err);
          for (const node of nodes) {
            const sourceEl = node.querySelector(".md-mermaid-source");
            const diagram = sourceEl?.textContent ?? "";
            node.innerHTML = `<div class="md-mermaid-error">Failed to load Mermaid: ${escapeHtml(msg)}</div><pre class="md-mermaid-source">${escapeHtml(diagram)}</pre>`;
          }
        });
    });

    onCleanup(() => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    });
  });

  return props.inline ? (
    <article
      ref={containerRef}
      class="md-prose text-theme-text select-text"
      innerHTML={renderedHtml()}
    />
  ) : (
    <div class="min-h-0 flex-1 overflow-auto bg-theme-canvas px-6 py-6 select-text">
      <article
        ref={containerRef}
        class="md-prose mx-auto max-w-4xl text-theme-text"
        innerHTML={renderedHtml()}
      />
    </div>
  );
};

export default MarkdownPreview;
