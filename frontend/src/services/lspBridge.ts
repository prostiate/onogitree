import * as App from "../../wailsjs/go/main/App";
import type {
  EditorCompletionItem,
  EditorDiagnostic,
  EditorDiagnosticSeverity,
} from "../components/explorer/editorLsp";

export interface LspServerStatus {
  running: boolean;
  language: string;
  serverName: string;
  repoPath: string;
  available: boolean;
  installHint: string;
  error: string;
}

export interface LspLocation {
  repoPath: string;
  relPath: string;
  line: number;
  col: number;
}

function normalizeSeverity(raw: string): EditorDiagnosticSeverity {
  if (raw === "error" || raw === "warning" || raw === "info" || raw === "hint") {
    return raw;
  }
  return "info";
}

export const lspBridge = {
  async probe(repoPath: string, relPath: string): Promise<LspServerStatus> {
    const res = await App.LSPProbe(repoPath, relPath);
    return {
      running: Boolean(res?.running),
      language: res?.language ?? "",
      serverName: res?.serverName ?? "",
      repoPath: res?.repoPath ?? "",
      available: Boolean(res?.available),
      installHint: res?.installHint ?? "",
      error: res?.error ?? "",
    };
  },

  async start(repoPath: string, relPath: string): Promise<LspServerStatus> {
    const res = await App.LSPStart(repoPath, relPath);
    return {
      running: Boolean(res?.running),
      language: res?.language ?? "",
      serverName: res?.serverName ?? "",
      repoPath: res?.repoPath ?? "",
      available: Boolean(res?.available),
      installHint: res?.installHint ?? "",
      error: res?.error ?? "",
    };
  },

  stop(): Promise<void> {
    return App.LSPStop();
  },

  async didOpen(
    repoPath: string,
    relPath: string,
    text: string,
  ): Promise<EditorDiagnostic[]> {
    const list = (await App.LSPDidOpen(repoPath, relPath, text)) ?? [];
    return list.map((d) => ({
      line: d.line,
      col: d.col,
      endLine: d.endLine,
      endCol: d.endCol,
      severity: normalizeSeverity(d.severity),
      message: d.message,
      source: d.source || undefined,
    }));
  },

  async didChange(
    repoPath: string,
    relPath: string,
    text: string,
    version: number,
  ): Promise<EditorDiagnostic[]> {
    const list =
      (await App.LSPDidChange(repoPath, relPath, text, version)) ?? [];
    return list.map((d) => ({
      line: d.line,
      col: d.col,
      endLine: d.endLine,
      endCol: d.endCol,
      severity: normalizeSeverity(d.severity),
      message: d.message,
      source: d.source || undefined,
    }));
  },

  didClose(repoPath: string, relPath: string): Promise<void> {
    return App.LSPDidClose(repoPath, relPath);
  },

  async hover(
    repoPath: string,
    relPath: string,
    line: number,
    col: number,
  ): Promise<string | null> {
    const res = await App.LSPHover(repoPath, relPath, line, col);
    const text = res?.contents?.trim() ?? "";
    return text ? text : null;
  },

  async completions(
    repoPath: string,
    relPath: string,
    line: number,
    col: number,
  ): Promise<EditorCompletionItem[]> {
    const list = (await App.LSPCompletions(repoPath, relPath, line, col)) ?? [];
    return list.map((item) => ({
      label: item.label,
      kind: item.kind || undefined,
      detail: item.detail || undefined,
      insertText: item.insertText || undefined,
    }));
  },

  async definition(
    repoPath: string,
    relPath: string,
    line: number,
    col: number,
  ): Promise<LspLocation | null> {
    const loc = await App.LSPDefinition(repoPath, relPath, line, col);
    if (!loc || !loc.relPath) return null;
    return {
      repoPath: loc.repoPath,
      relPath: loc.relPath,
      line: loc.line,
      col: loc.col,
    };
  },
};
