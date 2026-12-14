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
