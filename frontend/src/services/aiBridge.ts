import * as App from "../../wailsjs/go/main/App";
import {
  isAIProviderId,
  type AIProviderStatus,
  type CommitPromptMode,
  type GenerateCommitRequest,
  type GenerateCommitResult,
} from "../types/ai";

export const aiBridge = {
  async detectProviders(): Promise<AIProviderStatus[]> {
    const statuses = (await App.DetectAIProviders()) ?? [];
    return statuses.flatMap((status) =>
      isAIProviderId(status.id) ? [{ ...status, id: status.id }] : [],
    );
  },
  async generateCommitMessage(
    request: GenerateCommitRequest,
  ): Promise<GenerateCommitResult> {
    return App.GenerateCommitMessage(request);
  },
  async getDefaultPrompts(): Promise<Record<CommitPromptMode, string>> {
    const { quick, indepth } = await App.GetDefaultAIPrompts();
    return { quick, indepth };
  },
};
