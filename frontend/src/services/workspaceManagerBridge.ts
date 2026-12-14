import * as App from "../../wailsjs/go/main/App";
import type { WorkspaceRecord } from "../types/git";

function toWorkspaceRecord(raw: unknown): WorkspaceRecord {
  const rec = raw as WorkspaceRecord;
  return {
    id: rec?.id ?? "",
    name: rec?.name ?? "",
    isActive: Boolean(rec?.isActive),
    repos: Array.isArray(rec?.repos) ? rec.repos : [],
  };
}

export const workspaceManagerBridge = {
  async listWorkspaces(): Promise<WorkspaceRecord[]> {
    const list = await App.ListWorkspaces();
    return (list ?? []).map(toWorkspaceRecord);
  },
  async createWorkspace(name: string): Promise<WorkspaceRecord> {
    return toWorkspaceRecord(await App.CreateWorkspace(name));
  },
  async saveWorkspaceAs(name: string): Promise<WorkspaceRecord> {
    return toWorkspaceRecord(await App.SaveWorkspaceAs(name));
  },
  async switchWorkspace(workspaceID: string): Promise<WorkspaceRecord> {
    return toWorkspaceRecord(await App.SwitchWorkspace(workspaceID));
  },
  renameWorkspace(workspaceID: string, newName: string): Promise<void> {
    return App.RenameWorkspace(workspaceID, newName);
  },
  deleteWorkspace(workspaceID: string): Promise<void> {
    return App.DeleteWorkspace(workspaceID);
  },
  closeWorkspace(): Promise<void> {
    return App.CloseWorkspace();
  },
  exportWorkspaceFile(workspaceID: string): Promise<string> {
    return App.ExportWorkspaceFile(workspaceID);
  },
  async importWorkspaceFile(): Promise<WorkspaceRecord | null> {
    const res = await App.ImportWorkspaceFile();
    return res ? toWorkspaceRecord(res) : null;
  },
};
