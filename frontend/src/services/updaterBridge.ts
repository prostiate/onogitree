import * as App from "../../wailsjs/go/main/App";
import type { UpdateInfo } from "../types/updater";

export const UpdaterBridge = {
  async getAppVersion(): Promise<string> {
    try {
      return (await App.GetAppVersion()) || "dev";
    } catch {
      return "dev";
    }
  },

  async checkForUpdate(): Promise<UpdateInfo> {
    const res = await App.CheckForUpdate();
    return {
      currentVersion: res?.currentVersion ?? "",
      latestVersion: res?.latestVersion ?? "",
      hasUpdate: Boolean(res?.hasUpdate),
      releaseName: res?.releaseName ?? "",
      releaseNotes: res?.releaseNotes ?? "",
      releaseUrl: res?.releaseUrl ?? "",
      assetName: res?.assetName ?? "",
      assetUrl: res?.assetUrl ?? "",
      checksumUrl: res?.checksumUrl ?? "",
      publishedAt: res?.publishedAt ?? "",
      canAutoInstall: Boolean(res?.canAutoInstall),
    };
  },

  async installUpdate(): Promise<void> {
    await App.InstallUpdate();
  },

  async restartApp(): Promise<void> {
    await App.RestartApp();
  },
};
