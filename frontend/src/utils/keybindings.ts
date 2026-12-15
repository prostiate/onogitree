export type KeybindingCategory =
  | "Workspace"
  | "Views & Graph"
  | "Git"
  | "Tabs";

export type KeybindingId =
  | "openRepo"
  | "toggleSidebar"
  | "toggleTheme"
  | "quickOpen"
  | "searchWorkspace"
  | "toggleConsole"
  | "openSettings"
  | "viewTimeline"
  | "viewGrouped"
  | "viewGraph"
  | "openBranchAudit"
  | "switchBranch"
  | "refreshAll"
  | "fetchAll"
  | "pullAll"
  | "closeTab"
  | "nextTab"
  | "prevTab";

export interface KeybindingDef {
  id: KeybindingId;
  label: string;
  description: string;
  category: KeybindingCategory;
  defaultCombo: string;
}

export const KEYBINDING_DEFS: readonly KeybindingDef[] = [
  {
    id: "openRepo",
    label: "Open / Scan Repository",
    description: "Open or scan folders to add repositories",
    category: "Workspace",
    defaultCombo: "Mod+O",
  },
  {
    id: "toggleSidebar",
    label: "Toggle Sidebar",
    description: "Show or collapse the workspace sidebar",
    category: "Workspace",
    defaultCombo: "Mod+B",
  },
  {
    id: "toggleTheme",
    label: "Toggle Dark / Light Theme",
    description: "Switch between Warm Dark and Focus Light themes",
    category: "Workspace",
    defaultCombo: "Mod+Shift+L",
  },
  {
    id: "quickOpen",
    label: "Quick Open File",
    description: "Fuzzy-find and open any file across repositories",
    category: "Workspace",
    defaultCombo: "Mod+P",
  },
  {
    id: "searchWorkspace",
    label: "Search & Replace",
    description: "Search and replace text across workspace repositories",
    category: "Workspace",
    defaultCombo: "Mod+Shift+F",
  },
  {
    id: "toggleConsole",
    label: "Toggle Output Console",
    description: "Open or close the bottom Git Output Console drawer",
    category: "Workspace",
    defaultCombo: "Mod+`",
  },
  {
    id: "openSettings",
    label: "Open Settings",
    description: "Open Settings & Preferences modal",
    category: "Workspace",
    defaultCombo: "Mod+,",
  },
  {
    id: "viewTimeline",
    label: "History: Timeline View",
    description: "Switch History pane to unified chronological timeline",
    category: "Views & Graph",
    defaultCombo: "Mod+Alt+1",
  },
  {
    id: "viewGrouped",
    label: "History: Grouped View",
    description: "Switch History pane to repository-grouped commits",
    category: "Views & Graph",
    defaultCombo: "Mod+Alt+2",
  },
  {
    id: "viewGraph",
    label: "History: Visual Git Graph",
    description: "Switch History pane to multi-lane SVG Git Graph",
    category: "Views & Graph",
    defaultCombo: "Mod+Alt+3",
  },
  {
    id: "openBranchAudit",
    label: "Open Branch Audit",
    description: "Open Branch Audit tab for the active repository",
    category: "Views & Graph",
    defaultCombo: "Mod+Shift+B",
  },
  {
    id: "switchBranch",
    label: "Switch Branch",
    description: "Open Switch Branch picker for the active repository",
    category: "Git",
    defaultCombo: "Mod+Shift+G",
  },
  {
    id: "refreshAll",
    label: "Refresh All Repositories",
    description: "Refresh Git status across all open repositories",
    category: "Git",
    defaultCombo: "Mod+Shift+R",
  },
  {
    id: "fetchAll",
    label: "Fetch All Repositories",
    description: "Run parallel git fetch across all repositories",
    category: "Git",
    defaultCombo: "Mod+Shift+E",
  },
  {
    id: "pullAll",
    label: "Pull All Repositories",
    description: "Run parallel git pull across all repositories",
    category: "Git",
    defaultCombo: "Mod+Shift+U",
  },
  {
    id: "closeTab",
    label: "Close Active Tab",
    description: "Close the currently focused workspace tab",
    category: "Tabs",
    defaultCombo: "Mod+W",
  },
  {
    id: "nextTab",
    label: "Next Tab",
    description: "Cycle to the next tab in the active pane",
    category: "Tabs",
    defaultCombo: "Ctrl+Tab",
  },
  {
    id: "prevTab",
    label: "Previous Tab",
    description: "Cycle to the previous tab in the active pane",
    category: "Tabs",
    defaultCombo: "Ctrl+Shift+Tab",
  },
];

const DEF_BY_ID = new Map<KeybindingId, KeybindingDef>(
  KEYBINDING_DEFS.map((d) => [d.id, d]),
);

const MODIFIER_KEYS = new Set(["Control", "Meta", "Alt", "Shift"]);

export function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  return /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);
}

function normalizeKeyName(key: string): string {
  if (key === " ") return "Space";
  if (key.length === 1) return key.toUpperCase();
  if (key === "Escape") return "Esc";
  return key;
}

export function eventToCombo(
  event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">,
  isMac = isMacPlatform(),
): string | null {
  if (MODIFIER_KEYS.has(event.key)) return null;
  const parts: string[] = [];
  const hasMod = isMac ? event.metaKey : event.ctrlKey;
  if (hasMod) {
    parts.push("Mod");
  } else if (event.ctrlKey) {
    parts.push("Ctrl");
  }
  if (isMac && event.ctrlKey && hasMod) {
    parts.push("Ctrl");
  }
  if (event.altKey) parts.push("Alt");
  if (event.shiftKey) parts.push("Shift");
  if (parts.length === 0) return null;
  parts.push(normalizeKeyName(event.key));
  return parts.join("+");
}

export function getEffectiveCombo(
  id: KeybindingId,
  overrides?: Readonly<Record<string, string>>,
): string {
  if (overrides && id in overrides) {
    return overrides[id] ?? "";
  }
  return DEF_BY_ID.get(id)?.defaultCombo ?? "";
}

export function matchesShortcut(
  event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">,
  combo: string,
  isMac = isMacPlatform(),
): boolean {
  if (!combo.trim()) return false;
  const tokens = combo.split("+").map((t) => t.trim());
  const keyToken = tokens[tokens.length - 1];
  if (!keyToken) return false;

  const mods = new Set(tokens.slice(0, -1));
  const wantMod = mods.has("Mod");
  const wantCtrl = mods.has("Ctrl");
  const wantAlt = mods.has("Alt");
  const wantShift = mods.has("Shift");

  const expectedCtrl = wantCtrl || (!isMac && wantMod);
  const expectedMeta = isMac && wantMod;

  if (
    event.ctrlKey !== expectedCtrl ||
    event.metaKey !== expectedMeta ||
    event.altKey !== wantAlt ||
    event.shiftKey !== wantShift
  ) {
    return false;
  }

  return normalizeKeyName(event.key).toLowerCase() === keyToken.toLowerCase();
}

export function formatComboForDisplay(
  combo: string,
  isMac = isMacPlatform(),
): string {
  if (!combo.trim()) return "Unbound";
  return combo
    .split("+")
    .map((part) => {
      if (part === "Mod") return isMac ? "⌘" : "Ctrl";
      if (part === "Alt") return isMac ? "⌥" : "Alt";
      if (part === "Shift") return isMac ? "⇧" : "Shift";
      return part;
    })
    .join(isMac ? "" : "+");
}

export function findKeybindingConflicts(
  overrides: Readonly<Record<string, string>>,
  targetId: KeybindingId,
  combo: string,
): KeybindingDef[] {
  if (!combo.trim()) return [];
  const normalized = combo.trim().toLowerCase();
  return KEYBINDING_DEFS.filter(
    (def) =>
      def.id !== targetId &&
      getEffectiveCombo(def.id, overrides).toLowerCase() === normalized,
  );
}
