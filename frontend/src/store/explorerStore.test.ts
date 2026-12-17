import { createRoot } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createExplorerStore } from "./explorerStore";
import { createWorkspaceStore } from "./workspaceStore";

let disposeStore: (() => void) | undefined;
afterEach(() => disposeStore?.());

function setup() {
  const workspace = createRoot((dispose) => {
    disposeStore = dispose;
    return createWorkspaceStore(() => [
      { path: "/client", isDirty: false },
      { path: "/server", isDirty: false },
    ]);
  });
  const bridge = {
    listRepoDirectory: vi.fn(),
    readRepoFile: vi.fn(),
    indexWorkspaceFiles: vi.fn(),
  };
  return { bridge, workspace, store: createExplorerStore(bridge, workspace) };
}

describe("explorerStore", () => {
  it("reuses loaded directory contents when a folder is expanded again", async () => {
    const { bridge, store } = setup();
    const entries = [
      {
        name: "main.ts",
        relPath: "src/main.ts",
        isDir: false,
        size: 20,
        isIgnored: false,
      },
    ];
    bridge.listRepoDirectory.mockResolvedValue(entries);

    await store.toggleFolder("/client", "src");
    await store.toggleFolder("/client", "src");
    expect(store.directory("/client", "src").expanded).toBe(false);
    await store.toggleFolder("/client", "src");

    expect(store.directory("/client", "src")).toMatchObject({
      expanded: true,
      entries,
    });
    expect(bridge.listRepoDirectory.mock.calls).toEqual([
      ["/client", "src", false],
    ]);
  });

  it("opens and reactivates a single file tab with its loaded contents", async () => {
    const { bridge, store, workspace } = setup();
    const result = {
      relPath: "src/main.ts",
      repoPath: "/client",
      content: "export {}\n",
      lineCount: 1,
      sizeBytes: 10,
      isBinary: false,
      isTruncated: false,
    };
    bridge.readRepoFile.mockResolvedValue(result);

    await store.openFile("/client", "src/main.ts");
    const [tab] = workspace.openTabs();
    expect(tab).toMatchObject({
      kind: "file",
      title: "main.ts",
      repoPath: "/client",
      relPath: "src/main.ts",
    });
    workspace.openTab({ id: "history", kind: "history", title: "History" });
    await store.openFile("/client", "src/main.ts");

    expect(workspace.openTabs()).toHaveLength(2);
    expect(workspace.activeTabId()).toBe(tab.id);
    expect(store.openFileResult()).toEqual(result);
  });

  it("ranks an exact basename ahead of a deep path match across repositories", async () => {
    const { bridge, store } = setup();
    const pathMatch = {
      repoPath: "/client",
      repoName: "client",
      relPath: "src/modules/auth/router.ts",
    };
    const basenameMatch = {
      repoPath: "/server",
      repoName: "server",
      relPath: "lib/security/auth.ts",
    };
    bridge.indexWorkspaceFiles.mockResolvedValue([pathMatch, basenameMatch]);

    await store.refreshFileIndex(["/client", "/server"]);

    expect(store.searchFiles("auth")).toEqual([basenameMatch, pathMatch]);
    expect(store.searchFiles("atrtr")).toEqual([pathMatch]);
  });

  it("hydrates a session-restored file tab on demand without duplicating ready fetches", async () => {
    const { bridge, store } = setup();
    const result = {
      relPath: "README.md",
      repoPath: "/client",
      content: "# Hello\n",
      lineCount: 1,
      sizeBytes: 8,
      isBinary: false,
      isTruncated: false,
    };
    bridge.readRepoFile.mockResolvedValue(result);

    await store.ensureFileLoaded("/client", "README.md");
    await store.ensureFileLoaded("/client", "README.md");

    expect(bridge.readRepoFile).toHaveBeenCalledTimes(1);
    expect(
      store.fileState(`file:${JSON.stringify(["/client", "README.md"])}`),
    ).toEqual({ status: "ready", data: result });
  });
});
