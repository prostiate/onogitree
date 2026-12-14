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
