import { css } from "@codemirror/lang-css";
import { go } from "@codemirror/lang-go";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { rust } from "@codemirror/lang-rust";
import { sql } from "@codemirror/lang-sql";
import { yaml } from "@codemirror/lang-yaml";
import type { Extension } from "@codemirror/state";

export type EditorLanguageId =
  | "typescript"
  | "tsx"
  | "javascript"
  | "jsx"
  | "go"
  | "python"
  | "rust"
  | "json"
  | "yaml"
  | "html"
  | "css"
  | "markdown"
  | "sql";

const EXTENSION_TO_LANGUAGE: Readonly<Record<string, EditorLanguageId>> = {
  ts: "typescript",
  tsx: "tsx",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "jsx",
  go: "go",
  py: "python",
  rs: "rust",
  json: "json",
  jsonc: "json",
  yml: "yaml",
  yaml: "yaml",
  html: "html",
  vue: "html",
  svelte: "html",
  css: "css",
  scss: "css",
  md: "markdown",
  mdx: "markdown",
  sql: "sql",
};

const LANGUAGE_FACTORIES: Readonly<Record<EditorLanguageId, () => Extension>> =
  {
    typescript: () => javascript({ typescript: true }),
    tsx: () => javascript({ typescript: true, jsx: true }),
    javascript: () => javascript(),
    jsx: () => javascript({ jsx: true }),
    go: () => go(),
    python: () => python(),
    rust: () => rust(),
    json: () => json(),
    yaml: () => yaml(),
    html: () => html(),
    css: () => css(),
    markdown: () => markdown(),
    sql: () => sql(),
  };

/** Resolves the editor language for a file path from its final extension. */
export function languageIdForPath(path: string): EditorLanguageId | undefined {
  const name = path.split(/[\\/]/).pop() ?? "";
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return undefined;
  return EXTENSION_TO_LANGUAGE[name.slice(dot + 1).toLowerCase()];
}

/** Returns the CodeMirror language extension for a path, or `[]` when unknown. */
export function languageExtensionForPath(path: string): Extension {
  const id = languageIdForPath(path);
  return id ? LANGUAGE_FACTORIES[id]() : [];
}
