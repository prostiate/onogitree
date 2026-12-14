import { createMemo, createRoot, createSignal } from "solid-js";
import { workspaceManagerBridge } from "../services/workspaceManagerBridge";
import type { WorkspaceRecord } from "../types/git";
import { repoStore } from "./repoStore";
import { workspaceStore } from "./workspaceStore";

function createWorkspaceManagerStore() {
  const [workspaces, setWorkspaces] = createSignal<WorkspaceRecord[]>([]);
  const [isBusy, setIsBusy] = createSignal(false);
  const [statusMessage, setStatusMessage] = createSignal("");
  const [errorMessage, setErrorMessage] = createSignal("");

  const activeWorkspace = createMemo(
    () => workspaces().find((w) => w.isActive) ?? null,
  );

  async function refreshList() {
    try {
      const list = await workspaceManagerBridge.listWorkspaces();
      setWorkspaces(list);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load workspaces",
      );
    }
  }

  async function reloadWorkspaceView() {
    workspaceStore.resetToHistory();
    workspaceStore.clearRepoSelection();
    repoStore.clearFileDiff();
    await repoStore.loadWorkspace();
    await refreshList();
  }

  async function runAction(fn: () => Promise<void>, message = "") {
    setIsBusy(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      await fn();
      if (message) setStatusMessage(message);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBusy(false);
    }
  }

  return {
    workspaces,
    activeWorkspace,
    isBusy,
    statusMessage,
    errorMessage,
    clearMessages() {
      setStatusMessage("");
      setErrorMessage("");
    },
    refreshList,
    switchWorkspace(workspaceID: string) {
      return runAction(async () => {
        await workspaceManagerBridge.switchWorkspace(workspaceID);
        await reloadWorkspaceView();
      });
    },
    createWorkspace(name: string) {
      return runAction(async () => {
        await workspaceManagerBridge.createWorkspace(name);
        await reloadWorkspaceView();
      }, `Created workspace "${name.trim()}"`);
    },
    saveWorkspaceAs(name: string) {
      return runAction(async () => {
        await workspaceManagerBridge.saveWorkspaceAs(name);
        await reloadWorkspaceView();
      }, `Saved workspace "${name.trim()}"`);
    },
    renameWorkspace(workspaceID: string, newName: string) {
      return runAction(async () => {
        await workspaceManagerBridge.renameWorkspace(workspaceID, newName);
        await refreshList();
      });
    },
    deleteWorkspace(workspaceID: string) {
      return runAction(async () => {
        const wasActive = activeWorkspace()?.id === workspaceID;
        await workspaceManagerBridge.deleteWorkspace(workspaceID);
        if (wasActive) {
          await reloadWorkspaceView();
        } else {
          await refreshList();
        }
      });
    },
    closeWorkspace() {
      return runAction(async () => {
        await workspaceManagerBridge.closeWorkspace();
        await reloadWorkspaceView();
      });
    },
    exportWorkspaceFile(workspaceID = "") {
      return runAction(async () => {
        const path =
          await workspaceManagerBridge.exportWorkspaceFile(workspaceID);
        if (path) setStatusMessage(`Exported to ${path}`);
      });
    },
    importWorkspaceFile() {
      return runAction(async () => {
        const imported = await workspaceManagerBridge.importWorkspaceFile();
        if (imported) {
          await reloadWorkspaceView();
          setStatusMessage(`Opened "${imported.name}"`);
        }
      });
    },
  };
}

export const workspaceManagerStore = createRoot(createWorkspaceManagerStore);
