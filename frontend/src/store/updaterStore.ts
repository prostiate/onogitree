import { createRoot, createSignal } from "solid-js";
import { UpdaterBridge } from "../services/updaterBridge";
import type { UpdateInfo } from "../types/updater";

function createUpdaterStore() {
  const [appVersion, setAppVersion] = createSignal<string>("");
  const [info, setInfo] = createSignal<UpdateInfo | null>(null);
  const [isChecking, setIsChecking] = createSignal(false);
  const [isInstalling, setIsInstalling] = createSignal(false);
  const [isInstalled, setIsInstalled] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [isModalOpen, setIsModalOpen] = createSignal(false);

  return {
    appVersion,
    info,
    isChecking,
    isInstalling,
    isInstalled,
    error,
    isModalOpen,
    openModal: () => setIsModalOpen(true),
    closeModal: () => setIsModalOpen(false),

    async loadVersion() {
      const v = await UpdaterBridge.getAppVersion();
      setAppVersion(v);
    },

    async checkForUpdate(silent = false) {
      if (isChecking()) return;
      setIsChecking(true);
      setError(null);
      try {
        const result = await UpdaterBridge.checkForUpdate();
        setInfo(result);
        if (result.currentVersion) {
          setAppVersion(result.currentVersion);
        }
        if (!silent && result.hasUpdate) {
          setIsModalOpen(true);
        }
      } catch (err: unknown) {
        if (!silent) {
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        setIsChecking(false);
      }
    },

    async installUpdate() {
      if (isInstalling()) return;
      setIsInstalling(true);
      setError(null);
      try {
        await UpdaterBridge.installUpdate();
        setIsInstalled(true);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsInstalling(false);
      }
    },

    async restartApp() {
      try {
        await UpdaterBridge.restartApp();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
  };
}

export const updaterStore = createRoot(createUpdaterStore);
