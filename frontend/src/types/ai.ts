export const AI_PROVIDER_IDS = ["claude", "codex", "agy"] as const;

export type AIProviderId = (typeof AI_PROVIDER_IDS)[number];
export type AIProviderSelection = "auto" | AIProviderId;
export type CommitPromptMode = "quick" | "indepth";

export interface AIProviderStatus {
  id: AIProviderId;
  name: string;
  installed: boolean;
  binaryPath: string;
}

export interface GenerateCommitRequest {
  repoPath: string;
  provider: AIProviderSelection;
  enabledProviders: Record<AIProviderId, boolean>;
  models: Record<AIProviderId, string>;
  mode: CommitPromptMode;
  customPrompt: string;
  maxDiffBytes: number;
}

export interface GenerateCommitResult {
  message: string;
  providerUsed: string;
  modelUsed: string;
  scope: string;
}

export interface AISettings {
  enabled: boolean;
  provider: AIProviderSelection;
  enabledProviders: Record<AIProviderId, boolean>;
  models: Record<AIProviderId, string>;
  defaultMode: CommitPromptMode;
  maxDiffBytes: number;
  quickPrompt: string;
  inDepthPrompt: string;
}

export function isAIProviderId(value: unknown): value is AIProviderId {
  return AI_PROVIDER_IDS.some((id) => id === value);
}

export const PROMPT_SETTING = {
  quick: "quickPrompt",
  indepth: "inDepthPrompt",
} as const satisfies Record<CommitPromptMode, keyof AISettings>;
