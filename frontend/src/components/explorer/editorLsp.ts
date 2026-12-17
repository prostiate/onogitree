import type {
  Completion,
  CompletionContext,
  CompletionResult,
} from "@codemirror/autocomplete";
import type { Diagnostic } from "@codemirror/lint";
import { EditorState, type Extension, type Text } from "@codemirror/state";
import { hoverTooltip, keymap } from "@codemirror/view";

// Positions follow LSP conventions: 0-based line and 0-based UTF-16 column.

export type EditorDiagnosticSeverity = "error" | "warning" | "info" | "hint";

export interface EditorDiagnostic {
  line: number;
  col: number;
  endLine: number;
  endCol: number;
  severity: EditorDiagnosticSeverity;
  message: string;
  source?: string;
}

export interface EditorCompletionItem {
  label: string;
  kind?: string;
  detail?: string;
  insertText?: string;
}

export type HoverHandler = (
  line: number,
  col: number,
) => Promise<string | null>;
export type CompletionHandler = (
  line: number,
  col: number,
) => Promise<readonly EditorCompletionItem[]>;
export type DefinitionHandler = (line: number, col: number) => Promise<void>;

/** Handlers are read lazily so prop changes apply without reconfiguring. */
export interface EditorLspHandlers {
  hover: () => HoverHandler | undefined;
  complete: () => CompletionHandler | undefined;
  definition: () => DefinitionHandler | undefined;
}

export function offsetAt(doc: Text, line: number, col: number): number {
  if (line >= doc.lines) return doc.length;
  const info = doc.line(Math.max(line, 0) + 1);
  return info.from + Math.min(Math.max(col, 0), info.length);
}

export function positionAt(
  doc: Text,
  offset: number,
): { line: number; col: number } {
  const info = doc.lineAt(offset);
  return { line: info.number - 1, col: offset - info.from };
}

export function toCodeMirrorDiagnostics(
  doc: Text,
  diagnostics: readonly EditorDiagnostic[],
): Diagnostic[] {
  return diagnostics.map((d) => {
    const from = offsetAt(doc, d.line, d.col);
    const to = Math.max(from, offsetAt(doc, d.endLine, d.endCol));
    return {
      from,
      to,
      severity: d.severity,
      message: d.message,
      source: d.source,
    };
  });
}

export function toCompletionOptions(
  items: readonly EditorCompletionItem[],
): Completion[] {
  return items.map((item) => ({
    label: item.label,
    type: item.kind?.toLowerCase(),
    detail: item.detail,
    apply: item.insertText,
  }));
}

function completionSource(handlers: EditorLspHandlers) {
  return async (
    context: CompletionContext,
  ): Promise<CompletionResult | null> => {
    const handler = handlers.complete();
    if (!handler) return null;
    const word = context.matchBefore(/[\w$]*/);
    if (!context.explicit && (!word || word.from === word.to)) return null;
    const { line, col } = positionAt(context.state.doc, context.pos);
    const items = await handler(line, col);
    if (context.aborted || items.length === 0) return null;
    return {
      from: word?.from ?? context.pos,
      options: toCompletionOptions(items),
      validFor: /^[\w$]*$/,
    };
  };
}

function hoverExtension(handlers: EditorLspHandlers): Extension {
  return hoverTooltip(async (view, pos) => {
    const handler = handlers.hover();
    if (!handler) return null;
    const { line, col } = positionAt(view.state.doc, pos);
    const text = await handler(line, col);
    if (!text) return null;
    return {
      pos,
      create: () => {
        const dom = document.createElement("pre");
        dom.className = "cm-hover-doc";
        dom.textContent = text;
        return { dom };
      },
    };
  });
}

function definitionKeymap(handlers: EditorLspHandlers): Extension {
  return keymap.of([
    {
      key: "F12",
      run: (view) => {
        const handler = handlers.definition();
        if (!handler) return false;
        const { line, col } = positionAt(
          view.state.doc,
          view.state.selection.main.head,
        );
        void handler(line, col);
        return true;
      },
    },
  ]);
}

/**
 * LSP-backed hover, completion and go-to-definition. Completion is registered
 * as language data so built-in language completions keep working alongside it.
 */
export function lspExtensions(handlers: EditorLspHandlers): Extension {
  return [
    EditorState.languageData.of(() => [
      { autocomplete: completionSource(handlers) },
    ]),
    hoverExtension(handlers),
    definitionKeymap(handlers),
  ];
}
