import { createEffect, createSignal, onCleanup, type Accessor } from "solid-js";
import { lspBridge, type LspServerStatus } from "../../services/lspBridge";
import { explorerStore } from "../../store/explorerStore";
import type {
  EditorCompletionItem,
  EditorDiagnostic,
} from "./editorLsp";

interface UseEditorLspOptions {
  repoPath: Accessor<string>;
  relPath: Accessor<string>;
  isEditing: Accessor<boolean>;
  content: Accessor<string>;
}

export function useEditorLsp(opts: UseEditorLspOptions) {
  const [status, setStatus] = createSignal<LspServerStatus | null>(null);
  const [enabled, setEnabled] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const [diagnostics, setDiagnostics] = createSignal<EditorDiagnostic[]>([]);
  let docVersion = 1;
  let changeTimer: ReturnType<typeof setTimeout> | undefined;

  const stopIfRunning = async () => {
    clearTimeout(changeTimer);
    if (!enabled()) return;
    const repo = opts.repoPath();
    const rel = opts.relPath();
    setEnabled(false);
    setDiagnostics([]);
    setError("");
    try {
      await lspBridge.didClose(repo, rel);
      await lspBridge.stop();
    } catch {
      // Ignore shutdown errors.
    }
    try {
      setStatus(await lspBridge.probe(repo, rel));
    } catch {
      // Ignore probe errors.
    }
  };

  // Probe server availability when entering edit mode; stop LSP when leaving edit mode.
  createEffect(() => {
    const editing = opts.isEditing();
    const repo = opts.repoPath();
    const rel = opts.relPath();

    if (!editing) {
      void stopIfRunning();
      return;
    }

    let cancelled = false;
    void lspBridge
      .probe(repo, rel)
      .then((res) => {
        if (!cancelled) setStatus(res);
      })
      .catch(() => {
        if (!cancelled) setStatus(null);
      });

    onCleanup(() => {
      cancelled = true;
    });
  });

  // Debounced document sync while LSP is enabled.
  createEffect(() => {
    const text = opts.content();
    if (!opts.isEditing() || !enabled()) return;
    const repo = opts.repoPath();
    const rel = opts.relPath();
    clearTimeout(changeTimer);
    changeTimer = setTimeout(() => {
      const nextVersion = ++docVersion;
      void lspBridge
        .didChange(repo, rel, text, nextVersion)
        .then((diags) => {
          if (enabled()) setDiagnostics(diags);
        })
        .catch(() => {
          // Non-fatal while typing.
        });
    }, 300);
    onCleanup(() => clearTimeout(changeTimer));
  });

  // Reclaim LSP process immediately when the tab unmounts.
  onCleanup(() => {
    clearTimeout(changeTimer);
    if (enabled()) {
      const repo = opts.repoPath();
      const rel = opts.relPath();
      void lspBridge.didClose(repo, rel).finally(() => void lspBridge.stop());
    }
  });

  const toggle = async () => {
    if (busy()) return;
    if (enabled()) {
      setBusy(true);
      try {
        await stopIfRunning();
      } finally {
        setBusy(false);
      }
      return;
    }

    const repo = opts.repoPath();
    const rel = opts.relPath();
    setBusy(true);
    setError("");
    try {
      const nextStatus = await lspBridge.start(repo, rel);
      setStatus(nextStatus);
      docVersion = 1;
      const diags = await lspBridge.didOpen(repo, rel, opts.content());
      setEnabled(true);
      setDiagnostics(diags);
    } catch (err) {
      setEnabled(false);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const onHover = async (line: number, col: number): Promise<string | null> => {
    if (!enabled()) return null;
    try {
      return await lspBridge.hover(opts.repoPath(), opts.relPath(), line, col);
    } catch {
      return null;
    }
  };

  const onComplete = async (
    line: number,
    col: number,
  ): Promise<readonly EditorCompletionItem[]> => {
    if (!enabled()) return [];
    try {
      return await lspBridge.completions(
        opts.repoPath(),
        opts.relPath(),
        line,
        col,
      );
    } catch {
      return [];
    }
  };

  const onDefinition = async (line: number, col: number): Promise<void> => {
    if (!enabled()) return;
    try {
      const loc = await lspBridge.definition(
        opts.repoPath(),
        opts.relPath(),
        line,
        col,
      );
      if (loc) {
        await explorerStore.openFileAtLine(
          loc.repoPath,
          loc.relPath,
          loc.line + 1,
        );
      }
    } catch {
      // Ignore unresolved definition lookups.
    }
  };

  return {
    status,
    enabled,
    busy,
    error,
    diagnostics,
    toggle,
    onHover,
    onComplete,
    onDefinition,
  };
}
