import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from "@codemirror/autocomplete";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
} from "@codemirror/language";
import { lintGutter, lintKeymap, setDiagnostics } from "@codemirror/lint";
import {
  highlightSelectionMatches,
  openSearchPanel,
  search,
  searchKeymap,
} from "@codemirror/search";
import { Compartment, EditorState, Prec } from "@codemirror/state";
import {
  drawSelection,
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  rectangularSelection,
} from "@codemirror/view";
import { createEffect, on, onCleanup, onMount, type Component } from "solid-js";
import { settingsStore } from "../../store/settingsStore";
import { languageExtensionForPath } from "./editorLanguages";
import {
  lspExtensions,
  toCodeMirrorDiagnostics,
  type CompletionHandler,
  type DefinitionHandler,
  type EditorDiagnostic,
  type HoverHandler,
} from "./editorLsp";
import { onoEditorTheme } from "./editorTheme";

export interface CodeEditorPaneProps {
  value: string;
  filePath: string;
  onChange: (next: string) => void;
  onSave: () => void;
  disabled?: boolean;
  /** 0-based LSP positions; see `editorLsp.ts`. */
  diagnostics?: readonly EditorDiagnostic[];
  onHover?: HoverHandler;
  onComplete?: CompletionHandler;
  onDefinition?: DefinitionHandler;
}

export const CodeEditorPane: Component<CodeEditorPaneProps> = (props) => {
  let host: HTMLDivElement | undefined;
  let view: EditorView | undefined;
  const wrap = new Compartment();
  const readOnly = new Compartment();
  const language = new Compartment();

  const wrapExtension = (enabled: boolean) =>
    enabled ? EditorView.lineWrapping : [];
  const readOnlyExtension = (disabled: boolean) => [
    EditorState.readOnly.of(disabled),
    EditorView.editable.of(!disabled),
  ];

  onMount(() => {
    if (!host) return;
    const state = EditorState.create({
      doc: props.value,
      extensions: [
        Prec.highest(
          keymap.of([
            {
              key: "Mod-s",
              preventDefault: true,
              run: () => {
                props.onSave();
                return true;
              },
            },
            { key: "Mod-h", run: openSearchPanel },
          ]),
        ),
        lineNumbers(),
        highlightActiveLineGutter(),
        foldGutter(),
        lintGutter(),
        highlightSpecialChars(),
        history(),
        drawSelection(),
        dropCursor(),
        EditorState.allowMultipleSelections.of(true),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        autocompletion(),
        rectangularSelection(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        search({ top: true }),
        keymap.of([
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...foldKeymap,
          ...completionKeymap,
          ...lintKeymap,
          indentWithTab,
        ]),
        lspExtensions({
          hover: () => props.onHover,
          complete: () => props.onComplete,
          definition: () => props.onDefinition,
        }),
        onoEditorTheme,
        wrap.of(wrapExtension(settingsStore.settings().wordWrap)),
        readOnly.of(readOnlyExtension(Boolean(props.disabled))),
        language.of(languageExtensionForPath(props.filePath)),
        EditorView.contentAttributes.of({ "aria-label": "File editor" }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) props.onChange(update.state.doc.toString());
        }),
      ],
    });
    view = new EditorView({ state, parent: host });
    view.focus();
  });

  onCleanup(() => {
    view?.destroy();
    view = undefined;
  });

  createEffect(
    on(
      () => settingsStore.settings().wordWrap,
      (enabled) =>
        view?.dispatch({ effects: wrap.reconfigure(wrapExtension(enabled)) }),
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => Boolean(props.disabled),
      (disabled) =>
        view?.dispatch({
          effects: readOnly.reconfigure(readOnlyExtension(disabled)),
        }),
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => props.filePath,
      (path) =>
        view?.dispatch({
          effects: language.reconfigure(languageExtensionForPath(path)),
        }),
      { defer: true },
    ),
  );

  // Adopt external value changes (e.g. a reset draft) without echoing edits.
  createEffect(() => {
    const next = props.value;
    if (!view) return;
    const current = view.state.doc.toString();
    if (next !== current) {
      view.dispatch({ changes: { from: 0, to: current.length, insert: next } });
    }
  });

  createEffect(() => {
    const diagnostics = props.diagnostics ?? [];
    if (!view) return;
    view.dispatch(
      setDiagnostics(
        view.state,
        toCodeMirrorDiagnostics(view.state.doc, diagnostics),
      ),
    );
  });

  return (
    <div
      ref={host}
      class="relative min-h-0 flex-1 overflow-hidden bg-theme-canvas"
    />
  );
};

export default CodeEditorPane;
