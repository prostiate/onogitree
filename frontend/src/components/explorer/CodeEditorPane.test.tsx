// @vitest-environment jsdom
import { EditorView } from "@codemirror/view";
import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { describe, expect, it, vi } from "vitest";
import CodeEditorPane from "./CodeEditorPane";
import type { EditorDiagnostic } from "./editorLsp";

function mount() {
  const host = document.createElement("div");
  document.body.append(host);
  const onSave = vi.fn();
  const onChange = vi.fn((next: string) => setValue(next));
  const [value, setValue] = createSignal("package main\n");
  const [diagnostics, setDiagnostics] = createSignal<EditorDiagnostic[]>([]);
  const [disabled, setDisabled] = createSignal(false);
  const dispose = render(
    () => (
      <CodeEditorPane
        value={value()}
        filePath="main.go"
        diagnostics={diagnostics()}
        disabled={disabled()}
        onChange={onChange}
        onSave={onSave}
      />
    ),
    host,
  );
  const dom = host.querySelector<HTMLElement>(".cm-editor");
  if (!dom) throw new Error("editor did not mount");
  const view = EditorView.findFromDOM(dom);
  if (!view) throw new Error("no EditorView");
  return {
    host,
    view,
    onSave,
    onChange,
    setValue,
    setDiagnostics,
    setDisabled,
    dispose,
  };
}

describe("CodeEditorPane", () => {
  it("reports edits through onChange", () => {
    const { view, onChange, dispose } = mount();
    view.dispatch({ changes: { from: 0, insert: "// x\n" } });
    expect(onChange).toHaveBeenLastCalledWith("// x\npackage main\n");
    dispose();
  });

  it("adopts external value changes", () => {
    const { view, setValue, onChange, dispose } = mount();
    setValue("reset");
    expect(view.state.doc.toString()).toBe("reset");
    expect(onChange).toHaveBeenCalledTimes(1);
    dispose();
  });

  it("renders pushed diagnostics", () => {
    const { host, setDiagnostics, dispose } = mount();
    setDiagnostics([
      {
        line: 0,
        col: 0,
        endLine: 0,
        endCol: 7,
        severity: "error",
        message: "boom",
      },
    ]);
    expect(host.querySelector(".cm-lintRange-error")).not.toBeNull();
    dispose();
  });

  it("saves on Mod-s and toggles read-only", () => {
    const { view, onSave, setDisabled, dispose } = mount();
    view.contentDOM.dispatchEvent(
      new KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true }),
    );
    expect(onSave).toHaveBeenCalledTimes(1);
    setDisabled(true);
    expect(view.state.readOnly).toBe(true);
    dispose();
  });

  it("destroys the editor on cleanup", () => {
    const { host, dispose } = mount();
    dispose();
    expect(host.querySelector(".cm-editor")).toBeNull();
  });
});
