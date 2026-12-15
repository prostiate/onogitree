import Prism from "prismjs";

// Load common Prism languages (dependencies first: markup -> markup-templating -> php, c -> cpp)
import "prismjs/components/prism-markup"; // html / xml / svg
import "prismjs/components/prism-markup-templating";
import "prismjs/components/prism-javascript";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-jsx";
import "prismjs/components/prism-tsx";
import "prismjs/components/prism-json";
import "prismjs/components/prism-css";
import "prismjs/components/prism-scss";
import "prismjs/components/prism-go";
import "prismjs/components/prism-rust";
import "prismjs/components/prism-python";
import "prismjs/components/prism-yaml";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-sql";
import "prismjs/components/prism-markdown";
import "prismjs/components/prism-docker";
import "prismjs/components/prism-toml";
import "prismjs/components/prism-ini";
import "prismjs/components/prism-c";
import "prismjs/components/prism-cpp";
import "prismjs/components/prism-csharp";
import "prismjs/components/prism-java";
import "prismjs/components/prism-kotlin";
import "prismjs/components/prism-swift";
import "prismjs/components/prism-php";
import "prismjs/components/prism-ruby";
import "prismjs/components/prism-graphql";
import "prismjs/components/prism-makefile";
import "prismjs/components/prism-diff";

/**
 * Maps a file extension or filename to a registered Prism language ID.
 */
export function getLanguageForFile(filePath: string): string {
  if (!filePath) return "javascript";

  const lower = filePath.toLowerCase();
  const basename = lower.split("/").pop() || "";

  // Special full filenames
  if (basename === "dockerfile" || basename.startsWith("dockerfile."))
    return "docker";
  if (basename === "makefile" || basename.endsWith(".mk")) return "makefile";
  if (basename === ".gitignore" || basename === ".gitmodules") return "bash";
  if (basename.startsWith(".env")) return "ini";

  const ext = basename.split(".").pop() || "";

  switch (ext) {
    case "ts":
    case "d.ts":
    case "mts":
    case "cts":
      return "typescript";
    case "tsx":
      return "tsx";
    case "js":
    case "mjs":
    case "cjs":
      return "javascript";
    case "jsx":
      return "jsx";
    case "vue":
    case "svelte":
    case "astro":
    case "html":
    case "htm":
    case "xml":
    case "svg":
      return "markup";
    case "css":
      return "css";
    case "scss":
    case "sass":
    case "less":
      return "scss";
    case "json":
    case "jsonc":
    case "json5":
      return "json";
    case "go":
      return "go";
    case "rs":
      return "rust";
    case "py":
    case "pyw":
      return "python";
    case "yaml":
    case "yml":
      return "yaml";
    case "toml":
      return "toml";
    case "md":
    case "mdx":
      return "markdown";
    case "sh":
    case "bash":
    case "zsh":
      return "bash";
    case "sql":
    case "prisma":
      return "sql";
    case "ini":
    case "env":
    case "conf":
      return "ini";
    case "c":
    case "h":
      return "c";
    case "cpp":
    case "cc":
    case "cxx":
    case "hpp":
    case "hh":
      return "cpp";
    case "cs":
      return "csharp";
    case "java":
      return "java";
    case "kt":
    case "kts":
      return "kotlin";
    case "swift":
      return "swift";
    case "php":
      return "php";
    case "rb":
      return "ruby";
    case "graphql":
    case "gql":
      return "graphql";
    case "diff":
    case "patch":
      return "diff";
    default:
      return "javascript";
  }
}

const MARKUP_TAG_RE = /<\/?[a-zA-Z][\w:-]*(?:\s|\/?>|$)|<!--|-->/;
const CSS_LINE_RE =
  /^\s*(?:@(?:media|apply|tailwind|keyframes|layer|import)\b|[.#][a-zA-Z_-][\w-]*\s*\{|[a-z]+-[a-z-]+\s*:\s*[^=]+;?\s*$)/;

function inferMarkupLineLanguage(line: string): string {
  if (MARKUP_TAG_RE.test(line)) return "markup";
  if (CSS_LINE_RE.test(line)) return "scss";
  return "typescript";
}

/**
 * Highlights a code snippet with T3 Code / VS Code Dark+ compatible tokenization.
 * For SFC/HTML files (.vue, .svelte, .astro, .html) in line-by-line diff views,
 * infers TypeScript or SCSS when a diff hunk falls inside a <script> or <style> block.
 */
export function highlightCode(code: string, filePath: string): string {
  if (!code) return "";

  const lang = getLanguageForFile(filePath);
  if (lang === "markup") {
    return highlightWithLanguage(code, inferMarkupLineLanguage(code));
  }
  return highlightWithLanguage(code, lang);
}

const MAX_FULL_HIGHLIGHT_LINES = 6000;
const MAX_FULL_HIGHLIGHT_CHARS = 400_000;

/**
 * Highlights an array of file lines as a complete document so multi-line
 * constructs (Vue/Svelte/HTML <script> and <style> blocks, block comments,
 * template strings) retain accurate syntax highlighting per virtualized line.
 */
export function highlightLines(
  lines: readonly string[],
  filePath: string,
): string[] {
  if (lines.length === 0) return [];

  const lang = getLanguageForFile(filePath);
  const totalChars = lines.reduce((sum, line) => sum + line.length + 1, 0);
  if (
    lines.length > MAX_FULL_HIGHLIGHT_LINES ||
    totalChars > MAX_FULL_HIGHLIGHT_CHARS
  ) {
    return lines.map((line) =>
      highlightWithLanguage(
        line,
        lang === "markup" ? inferMarkupLineLanguage(line) : lang,
      ),
    );
  }

  if (lang === "markup") {
    return highlightMarkupDocument(lines);
  }

  const html = highlightWithLanguage(lines.join("\n"), lang);
  const split = splitHighlightedHtmlByLines(html);
  return normalizeLineCount(split, lines);
}

function highlightWithLanguage(code: string, lang: string): string {
  if (!code) return "";
  const grammar = Prism.languages[lang] || Prism.languages.javascript;
  try {
    return Prism.highlight(code, grammar, lang);
  } catch {
    return escapeHtml(code);
  }
}

interface MarkupSegment {
  lang: string;
  lines: string[];
}

const SCRIPT_OPEN_RE = /^\s*<script\b([^>]*)>/i;
const SCRIPT_CLOSE_RE = /<\/script\s*>/i;
const STYLE_OPEN_RE = /^\s*<style\b([^>]*)>/i;
const STYLE_CLOSE_RE = /<\/style\s*>/i;
const LANG_ATTR_RE = /\blang\s*=\s*["']?([a-z0-9_-]+)/i;

function resolveEmbeddedLang(
  tagAttrs: string,
  kind: "script" | "style",
): string {
  const match = LANG_ATTR_RE.exec(tagAttrs);
  const raw = match?.[1]?.toLowerCase() ?? "";
  if (kind === "script") {
    if (raw === "tsx") return "tsx";
    if (raw === "jsx") return "jsx";
    if (raw === "ts" || raw === "typescript") return "typescript";
    return "javascript";
  }
  if (raw === "scss" || raw === "sass" || raw === "less") return "scss";
  return "css";
}

function highlightMarkupDocument(lines: readonly string[]): string[] {
  const segments: MarkupSegment[] = [];
  let currentLang = "markup";
  let embeddedKind: "script" | "style" | null = null;
  let buffer: string[] = [];

  const flush = (lang: string) => {
    if (buffer.length === 0) return;
    segments.push({ lang, lines: buffer });
    buffer = [];
  };

  for (const line of lines) {
    if (embeddedKind === null) {
      const scriptMatch = SCRIPT_OPEN_RE.exec(line);
      if (scriptMatch && !SCRIPT_CLOSE_RE.test(line)) {
        buffer.push(line);
        flush("markup");
        embeddedKind = "script";
        currentLang = resolveEmbeddedLang(scriptMatch[1] ?? "", "script");
        continue;
      }

      const styleMatch = STYLE_OPEN_RE.exec(line);
      if (styleMatch && !STYLE_CLOSE_RE.test(line)) {
        buffer.push(line);
        flush("markup");
        embeddedKind = "style";
        currentLang = resolveEmbeddedLang(styleMatch[1] ?? "", "style");
        continue;
      }

      buffer.push(line);
    } else if (
      (embeddedKind === "script" && SCRIPT_CLOSE_RE.test(line)) ||
      (embeddedKind === "style" && STYLE_CLOSE_RE.test(line))
    ) {
      flush(currentLang);
      embeddedKind = null;
      currentLang = "markup";
      buffer.push(line);
    } else {
      buffer.push(line);
    }
  }
  flush(currentLang);

  const result: string[] = [];
  for (const seg of segments) {
    const html = highlightWithLanguage(seg.lines.join("\n"), seg.lang);
    const split = normalizeLineCount(
      splitHighlightedHtmlByLines(html),
      seg.lines,
    );
    result.push(...split);
  }
  return result;
}

const SPAN_TAG_RE = /<span\b[^>]*>|<\/span>/g;

/**
 * Splits Prism-highlighted HTML on newline characters while keeping every line
 * balanced with matching opening/closing <span> tags.
 */
function splitHighlightedHtmlByLines(html: string): string[] {
  const rawLines = html.split("\n");
  const openTags: string[] = [];

  return rawLines.map((raw) => {
    const prefix = openTags.join("");
    let match: RegExpExecArray | null;
    SPAN_TAG_RE.lastIndex = 0;
    while ((match = SPAN_TAG_RE.exec(raw)) !== null) {
      if (match[0] === "</span>") {
        openTags.pop();
      } else {
        openTags.push(match[0]);
      }
    }
    const suffix = "</span>".repeat(openTags.length);
    if (!raw && openTags.length === 0) return "";
    return `${prefix}${raw}${suffix}`;
  });
}

function normalizeLineCount(
  highlighted: string[],
  source: readonly string[],
): string[] {
  if (highlighted.length === source.length) return highlighted;
  return source.map((line, i) => highlighted[i] ?? escapeHtml(line));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
