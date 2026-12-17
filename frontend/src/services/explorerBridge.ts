import * as App from "../../wailsjs/go/main/App";
import { workspace } from "../../wailsjs/go/models";
import type {
  FileContentResult,
  FileEntry,
  IndexedFile,
  ReplaceRequest,
  ReplaceResult,
  SearchRequest,
  SearchResult,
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
  writeRepoFile(
    repoPath: string,
    relPath: string,
    content: string,
  ): Promise<FileContentResult> {
    return App.WriteRepoFile(repoPath, relPath, content);
  },
  createRepoFile(repoPath: string, relPath: string): Promise<void> {
    return App.CreateRepoFile(repoPath, relPath);
  },
  createRepoDirectory(repoPath: string, relPath: string): Promise<void> {
    return App.CreateRepoDirectory(repoPath, relPath);
  },
  renameRepoPath(
    repoPath: string,
    oldRelPath: string,
    newRelPath: string,
  ): Promise<void> {
    return App.RenameRepoPath(repoPath, oldRelPath, newRelPath);
  },
  deleteRepoPath(repoPath: string, relPath: string): Promise<void> {
    return App.DeleteRepoPath(repoPath, relPath);
  },
  async indexWorkspaceFiles(repoPaths: string[]): Promise<IndexedFile[]> {
    return (await App.IndexWorkspaceFiles(repoPaths, 10_000)) ?? [];
  },
  async searchWorkspaceFiles(req: SearchRequest): Promise<SearchResult> {
    const result = await App.SearchWorkspaceFiles(
      new workspace.SearchRequest({
        ...req,
        maxMatches: req.maxMatches ?? 500,
      }),
    );
    return {
      matches: result?.matches ?? [],
      truncated: Boolean(result?.truncated),
    };
  },
  async replaceInWorkspaceFiles(req: ReplaceRequest): Promise<ReplaceResult> {
    const result = await App.ReplaceInWorkspaceFiles(
      new workspace.ReplaceRequest(req),
    );
    return {
      filesModified: result?.filesModified ?? 0,
      replacementsCount: result?.replacementsCount ?? 0,
    };
  },
  openFileInExternalEditor: App.OpenFileInExternalEditor,
};
