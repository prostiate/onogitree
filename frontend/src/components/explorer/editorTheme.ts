import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";

// Every color resolves through CSS variables from index.css, so switching the
// app theme or preset restyles a mounted editor without rebuilding it.
// Tokens without a dedicated variable fall back to the shared Prism palette.
const syntax = {
  keyword: "var(--syntax-keyword)",
  string: "var(--syntax-string)",
  comment: "var(--syntax-comment)",
  number: "var(--syntax-number)",
  fn: "var(--syntax-function)",
  type: "var(--syntax-type)",
  variable: "var(--syntax-variable, var(--theme-foreground))",
  operator: "var(--syntax-operator)",
  property: "var(--syntax-property, var(--syntax-name))",
  tag: "var(--syntax-tag, var(--syntax-name))",
  attr: "var(--syntax-attr, var(--syntax-name))",
  regex: "var(--syntax-regex)",
};

const selection = "color-mix(in srgb, var(--theme-accent) 28%, transparent)";
const matchBg = "color-mix(in srgb, var(--theme-accent) 16%, transparent)";
const searchHit = "color-mix(in srgb, var(--theme-modified) 30%, transparent)";
const control = {
  border: "1px solid var(--theme-control-border)",
  backgroundColor: "var(--theme-canvas)",
  color: "var(--theme-text)",
  borderRadius: "4px",
};

const chrome = EditorView.theme({
  "&": {
    height: "100%",
    color: "var(--theme-text)",
    backgroundColor: "var(--theme-canvas)",
    fontSize: "var(--font-size-code, var(--mono-font-size))",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--mono-font)",
    lineHeight: "1.6",
  },
  ".cm-content": {
    padding: "8px 0",
    caretColor: "var(--theme-accent)",
  },
  ".cm-line": { padding: "0 12px" },
  ".cm-cursor, .cm-dropCursor": {
    borderLeftColor: "var(--theme-accent)",
    borderLeftWidth: "2px",
  },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection":
    { backgroundColor: selection },
  ".cm-activeLine": {
    backgroundColor:
      "color-mix(in srgb, var(--theme-accent-soft) 45%, transparent)",
  },
  ".cm-selectionMatch": { backgroundColor: matchBg },
  "&.cm-focused .cm-matchingBracket": {
    backgroundColor: matchBg,
    outline:
      "1px solid color-mix(in srgb, var(--theme-accent) 55%, transparent)",
  },
  "&.cm-focused .cm-nonmatchingBracket": {
    backgroundColor: "var(--theme-deleted-bg)",
  },
  ".cm-gutters": {
    backgroundColor: "var(--theme-surface)",
    color: "var(--theme-muted)",
    borderRight: "1px solid var(--theme-border)",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    padding: "0 8px 0 12px",
    minWidth: "32px",
    fontVariantNumeric: "tabular-nums",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "var(--theme-accent-soft)",
    color: "var(--theme-text)",
  },
  ".cm-foldGutter .cm-gutterElement": {
    padding: "0 4px",
    cursor: "pointer",
  },
  ".cm-foldGutter .cm-gutterElement:hover": { color: "var(--theme-text)" },
  ".cm-foldPlaceholder": {
    backgroundColor: "var(--theme-elevated)",
    border: "1px solid var(--theme-border)",
    color: "var(--theme-muted)",
    padding: "0 4px",
  },
  ".cm-searchMatch": {
    backgroundColor: searchHit,
    outline:
      "1px solid color-mix(in srgb, var(--theme-modified) 55%, transparent)",
  },
  ".cm-searchMatch.cm-searchMatch-selected": {
    backgroundColor:
      "color-mix(in srgb, var(--theme-modified) 55%, transparent)",
  },
  ".cm-panels": {
    backgroundColor: "var(--theme-surface)",
    color: "var(--theme-text)",
  },
  ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--theme-border)" },
  ".cm-panels.cm-panels-bottom": { borderTop: "1px solid var(--theme-border)" },
  ".cm-panel.cm-search": {
    padding: "6px 28px 6px 12px",
    fontFamily: "inherit",
    fontSize: "calc(var(--ui-font-size, 14px) * 12.5 / 16)",
  },
  ".cm-panel.cm-search label": { color: "var(--theme-muted)" },
  ".cm-panel.cm-search [name=close]": {
    color: "var(--theme-muted)",
    fontSize: "16px",
    right: "8px",
  },
  ".cm-textfield": {
    padding: "2px 6px",
    font: "inherit",
    ...control,
  },
  ".cm-textfield:focus": {
    outline: "none",
    borderColor: "var(--theme-accent)",
  },
  ".cm-button": {
    backgroundImage: "none",
    padding: "2px 8px",
    font: "inherit",
    cursor: "pointer",
    ...control,
  },
  ".cm-button:hover": { backgroundColor: "var(--theme-hover)" },
  ".cm-tooltip": {
    backgroundColor: "var(--theme-elevated)",
    color: "var(--theme-text)",
    border: "1px solid var(--theme-border)",
    borderRadius: "6px",
    boxShadow: "0 8px 24px rgb(0 0 0 / 0.28)",
    overflow: "hidden",
  },
  ".cm-tooltip-hover": {
    maxWidth: "560px",
    maxHeight: "320px",
    overflow: "auto",
  },
  ".cm-hover-doc": {
    margin: "0",
    padding: "6px 10px",
    whiteSpace: "pre-wrap",
    fontFamily: "var(--mono-font)",
    fontSize: "inherit",
  },
  ".cm-tooltip-autocomplete > ul": { fontFamily: "var(--mono-font)" },
  ".cm-tooltip-autocomplete > ul > li": { padding: "2px 8px" },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
    backgroundColor: "var(--theme-accent-soft)",
    color: "var(--theme-text)",
  },
  ".cm-completionDetail": { color: "var(--theme-muted)", marginLeft: "8px" },
  ".cm-completionMatchedText": {
    textDecoration: "none",
    color: "var(--theme-accent)",
    fontWeight: "600",
  },
  ".cm-tooltip-lint": { padding: "0" },
  ".cm-diagnostic": { padding: "4px 10px", borderLeftWidth: "3px" },
  ".cm-diagnostic-error": { borderLeftColor: "var(--theme-deleted)" },
  ".cm-diagnostic-warning": { borderLeftColor: "var(--theme-modified)" },
  ".cm-diagnostic-info, .cm-diagnostic-hint": {
    borderLeftColor: "var(--theme-accent)",
  },
  ".cm-diagnosticSource": { color: "var(--theme-muted)" },
  ".cm-lintRange-error": {
    backgroundImage: "none",
    textDecoration: "underline wavy var(--theme-deleted)",
    textUnderlineOffset: "3px",
  },
  ".cm-lintRange-warning": {
    backgroundImage: "none",
    textDecoration: "underline wavy var(--theme-modified)",
    textUnderlineOffset: "3px",
  },
  ".cm-lintRange-info, .cm-lintRange-hint": {
    backgroundImage: "none",
    textDecoration: "underline dotted var(--theme-accent)",
    textUnderlineOffset: "3px",
  },
});

const highlight = HighlightStyle.define([
  {
    tag: [t.comment, t.lineComment, t.blockComment, t.docComment],
    color: syntax.comment,
    fontStyle: "italic",
  },
  {
    tag: [
      t.keyword,
      t.controlKeyword,
      t.moduleKeyword,
      t.operatorKeyword,
      t.definitionKeyword,
      t.modifier,
      t.self,
    ],
    color: syntax.keyword,
  },
  {
    tag: [t.string, t.special(t.string), t.character, t.docString],
    color: syntax.string,
  },
  {
    tag: [
      t.number,
      t.integer,
      t.float,
      t.bool,
      t.null,
      t.atom,
      t.unit,
      t.color,
    ],
    color: syntax.number,
  },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName), t.macroName],
    color: syntax.fn,
  },
  {
    tag: [
      t.typeName,
      t.className,
      t.namespace,
      t.standard(t.typeName),
      t.annotation,
    ],
    color: syntax.type,
  },
  {
    tag: [t.variableName, t.definition(t.variableName), t.labelName],
    color: syntax.variable,
  },
  {
    tag: [
      t.propertyName,
      t.definition(t.propertyName),
      t.constant(t.variableName),
    ],
    color: syntax.property,
  },
  {
    tag: [
      t.operator,
      t.arithmeticOperator,
      t.logicOperator,
      t.compareOperator,
      t.updateOperator,
      t.derefOperator,
    ],
    color: syntax.operator,
  },
  { tag: [t.tagName, t.angleBracket], color: syntax.tag },
  { tag: t.attributeName, color: syntax.attr },
  { tag: [t.regexp, t.escape], color: syntax.regex },
  {
    tag: [t.punctuation, t.separator, t.bracket],
    color: "var(--theme-foreground)",
  },
  { tag: t.heading, color: syntax.keyword, fontWeight: "600" },
  { tag: t.strong, fontWeight: "600" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strikethrough, textDecoration: "line-through" },
  { tag: [t.link, t.url], color: syntax.string, textDecoration: "underline" },
  { tag: t.invalid, color: "var(--theme-deleted)" },
]);

/** Theme + syntax highlighting bound to OnoGitTree's CSS design tokens. */
export const onoEditorTheme: Extension = [
  chrome,
  syntaxHighlighting(highlight),
];
