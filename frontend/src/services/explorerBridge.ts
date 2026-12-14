import * as App from "../../wailsjs/go/main/App";
import type {
  FileContentResult,
  FileEntry,
  IndexedFile,
} from "../types/explorer";

export const explorerBridge = {
  async listRepoDirectory(
    repoPath: string,
    relDir: string,
    showHidden: boolean,
  ): Promise<FileEntry[]> {
    return (await App.ListRepoDirectory(repoPath, relDir, showHidden)) ?? [];
  },
  readRepoFile(repoPath: string, relPath: string): Promise<FileContentResult> {
    return App.ReadRepoFile(repoPath, relPath, 1024 * 1024);
  },
  async indexWorkspaceFiles(repoPaths: string[]): Promise<IndexedFile[]> {
    return (await App.IndexWorkspaceFiles(repoPaths, 10_000)) ?? [];
  },
  openFileInExternalEditor: App.OpenFileInExternalEditor,
};
