const EXTERNAL_SCHEME_RE = /^(?:https?:|data:|blob:|mailto:|#)/i;

function normalizePosixPath(path: string): string | null {
  const parts = path.split("/");
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (stack.length === 0) return null;
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.join("/");
}

export function resolveMarkdownImageSrc(
  rawSrc: string,
  repoPath?: string,
  baseFilePath?: string,
): string {
  const trimmed = rawSrc.trim();
  if (!trimmed || !repoPath) return rawSrc;
  if (
    EXTERNAL_SCHEME_RE.test(trimmed) ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/__repo_asset")
  ) {
    return rawSrc;
  }

  // Strip query/hash fragments before resolving the repo file path.
  const withoutFrag = trimmed.split(/[?#]/, 1)[0];
  if (!withoutFrag) return rawSrc;

  let combined: string;
  if (withoutFrag.startsWith("/")) {
    combined = withoutFrag.slice(1);
  } else {
    const baseDir = (baseFilePath ?? "")
      .replace(/\\/g, "/")
      .split("/")
      .slice(0, -1)
      .join("/");
    combined = baseDir ? `${baseDir}/${withoutFrag}` : withoutFrag;
  }

  const normalized = normalizePosixPath(combined.replace(/\\/g, "/"));
  if (!normalized) return rawSrc;

  return `/__repo_asset?repo=${encodeURIComponent(repoPath)}&path=${encodeURIComponent(normalized)}`;
}

export function rewriteRelativeMarkdownImages(
  html: string,
  repoPath?: string,
  baseFilePath?: string,
): string {
  if (!repoPath || !html.includes("<img")) return html;
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const imgs = tpl.content.querySelectorAll("img[src]");
  for (const img of imgs) {
    const src = img.getAttribute("src");
    if (!src) continue;
    const resolved = resolveMarkdownImageSrc(src, repoPath, baseFilePath);
    if (resolved !== src) img.setAttribute("src", resolved);
  }
  return tpl.innerHTML;
}
