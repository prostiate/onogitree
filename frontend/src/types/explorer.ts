import type { workspace } from "../../wailsjs/go/models";

export type FileEntry = Pick<
  workspace.FileEntry,
  "name" | "relPath" | "isDir" | "size" | "isIgnored"
>;
export type FileContentResult = Pick<
  workspace.FileContentResult,
  | "repoPath"
  | "relPath"
  | "content"
  | "lineCount"
  | "sizeBytes"
  | "isBinary"
  | "isTruncated"
>;
export type IndexedFile = Pick<
  workspace.IndexedFile,
  "repoPath" | "repoName" | "relPath"
>;

export interface SearchRequest {
  repoPaths: string[];
  query: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  useRegex: boolean;
  includeGlob: string;
  excludeGlob: string;
  maxMatches?: number;
}

export interface SearchMatch {
  repoPath: string;
  repoName: string;
  relPath: string;
  line: number;
  column: number;
  lineText: string;
  matchText: string;
}

export interface SearchResult {
  matches: SearchMatch[];
  truncated: boolean;
}

export interface ReplaceRequest {
  repoPaths: string[];
  relPath?: string;
  query: string;
  replacement: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  useRegex: boolean;
  includeGlob: string;
  excludeGlob: string;
}

export interface ReplaceResult {
  filesModified: number;
  replacementsCount: number;
}
