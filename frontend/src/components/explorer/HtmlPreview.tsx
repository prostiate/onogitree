import { createSignal, Show, type Component } from "solid-js";
import { ExternalLink, RefreshCw } from "../../icons";
import { repoStore } from "../../store/repoStore";
import { joinFullPath } from "../../utils/pathHelpers";

interface HtmlPreviewProps {
  content: string;
  repoPath: string;
  relPath: string;
  useAssetUrl?: boolean;
}

export const HtmlPreview: Component<HtmlPreviewProps> = (props) => {
  const [reloadSeq, setReloadSeq] = createSignal(1);

  const assetUrl = () =>
    `/__repo_asset?repo=${encodeURIComponent(props.repoPath)}&path=${encodeURIComponent(props.relPath)}&v=${reloadSeq()}`;

  const openInBrowser = () => {
    const fullPath = joinFullPath(props.repoPath, props.relPath);
    void repoStore.openPath(fullPath);
  };

  return (
    <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-theme-canvas">
      <div class="flex shrink-0 items-center justify-between gap-2 border-b border-theme-border bg-theme-surface/70 px-3 py-1 text-meta text-theme-muted">
        <span class="truncate">
          {props.useAssetUrl
            ? "Sandboxed HTML Preview (streamed — file > 1 MiB)"
            : "Sandboxed HTML Preview"}
        </span>
        <div class="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setReloadSeq((n) => n + 1)}
            title="Reload HTML preview"
            class="inline-flex items-center gap-1 rounded px-2 py-0.5 text-meta text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
          >
            <RefreshCw class="size-3" aria-hidden="true" />
            <span>Reload</span>
          </button>
          <button
            type="button"
            onClick={openInBrowser}
            title="Open HTML file in system default browser"
            class="inline-flex items-center gap-1 rounded px-2 py-0.5 text-meta text-theme-muted hover:bg-theme-hover hover:text-theme-text cursor-pointer"
          >
            <ExternalLink class="size-3" aria-hidden="true" />
            <span>Open in Browser</span>
          </button>
        </div>
      </div>
      <div class="relative min-h-0 flex-1 overflow-hidden bg-white">
        <Show when={reloadSeq()} keyed>
          <iframe
            title={props.relPath}
            src={props.useAssetUrl ? assetUrl() : undefined}
            srcdoc={props.useAssetUrl ? undefined : props.content}
            sandbox="allow-scripts allow-forms allow-popups"
            referrerpolicy="no-referrer"
            class="h-full w-full border-0"
          />
        </Show>
      </div>
    </div>
  );
};

export default HtmlPreview;
