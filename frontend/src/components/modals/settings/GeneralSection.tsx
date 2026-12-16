import { Component, Show } from "solid-js";
import { Download, Loader2, RefreshCw, ShieldCheck } from "../../../icons";
import { settingsStore } from "../../../store/settingsStore";
import { updaterStore } from "../../../store/updaterStore";
import { CustomSelect, SelectOption } from "../../common/CustomSelect";

export const GeneralSection: Component = () => {
  const settings = () => settingsStore.settings();

  const autoFetchOptions: SelectOption[] = [
    {
      value: "2m",
      label: "Every 2 minutes",
      description: "Near real-time remote branch tracking",
    },
    {
      value: "5m",
      label: "Every 5 minutes",
      description: "Fast auto-discovery for active collaboration teams",
    },
    {
      value: "10m",
      label: "Every 10 minutes (Recommended)",
      description: "Balanced background tracking without disk contention",
    },
    {
      value: "15m",
      label: "Every 15 minutes",
      description: "Lightweight polling for large repositories",
    },
    {
      value: "30m",
      label: "Every 30 minutes",
      description: "Minimal network and battery consumption",
    },
    {
      value: "disabled",
      label: "Disabled",
      description: "Manual refresh only (no background fetch)",
    },
  ];

  return (
    <div class="space-y-6 select-none">
      <div>
        <h3 class="text-sm font-bold text-gray-100 mb-1">
          General & Git Operations
        </h3>
        <p class="text-[11.5px] text-gray-400">
          Configure background Git polling behavior and command runner defaults.
        </p>
      </div>

      <div class="space-y-4">
        {/* Background Auto-Fetch Interval */}
        <div class="bg-carbon-base border border-carbon-border rounded-xl p-4 space-y-2">
          <label class="block font-semibold text-gray-200">
            Background Auto-Fetch Interval
          </label>
          <p class="text-[11px] text-gray-400">
            Controls how frequently OnoGitTree quietly runs{" "}
            <code class="text-git-indigo">git fetch --prune</code> across all
            tracked repositories in your workspace.
          </p>
          <div class="pt-1 max-w-sm">
            <CustomSelect
              value={settings().autoFetchInterval}
              options={autoFetchOptions}
              onChange={(val) =>
                settingsStore.updateSetting("autoFetchInterval", val)
              }
            />
          </div>
        </div>

        {/* Software Updates */}
        <div class="bg-carbon-base border border-carbon-border rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span class="font-semibold text-gray-200 block">
              Software Updates
            </span>
            <span class="text-[11px] text-gray-400 font-mono">
              Current version: {updaterStore.appVersion() || "dev"}
              <Show when={updaterStore.info() && !updaterStore.info()?.hasUpdate}>
                {" "}· Up to date
              </Show>
            </span>
            <Show when={updaterStore.error()}>
              {(err) => (
                <span class="block text-[11px] text-theme-deleted mt-1">
                  {err()}
                </span>
              )}
            </Show>
          </div>
          <div class="flex items-center gap-2">
            <Show when={updaterStore.info()?.hasUpdate}>
              <button
                type="button"
                onClick={() => updaterStore.openModal()}
                class="flex cursor-pointer items-center gap-1.5 rounded bg-theme-accent px-2.5 py-1.5 text-[11px] font-semibold text-theme-on-accent hover:opacity-90"
              >
                <Download class="w-3.5 h-3.5" />
                <span>Install {updaterStore.info()?.latestVersion}</span>
              </button>
            </Show>
            <button
              type="button"
              disabled={updaterStore.isChecking()}
              onClick={() => void updaterStore.checkForUpdate(false)}
              class="flex cursor-pointer items-center gap-1.5 rounded border border-carbon-border bg-carbon-elevated px-2.5 py-1.5 text-[11px] font-medium text-gray-200 hover:bg-carbon-hover disabled:opacity-50"
            >
              <Show
                when={updaterStore.isChecking()}
                fallback={<RefreshCw class="w-3.5 h-3.5" />}
              >
                <Loader2 class="w-3.5 h-3.5 animate-spin" />
              </Show>
              <span>
                {updaterStore.isChecking() ? "Checking..." : "Check for Updates"}
              </span>
            </button>
          </div>
        </div>

        {/* Binary Engine Info */}
        <div class="bg-carbon-base border border-carbon-border rounded-xl p-4 flex items-center justify-between">
          <div>
            <span class="font-semibold text-gray-200 block">
              Git Executable Engine
            </span>
            <span class="text-[11px] text-gray-400 font-mono">
              /usr/bin/git (System PATH)
            </span>
          </div>
          <span class="flex items-center gap-1 text-[11px] text-git-emerald font-semibold bg-git-emerald/10 border border-git-emerald/30 px-2.5 py-1 rounded-full">
            <ShieldCheck class="w-3.5 h-3.5" />
            <span>Operational</span>
          </span>
        </div>
      </div>
    </div>
  );
};
