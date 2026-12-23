import type { MessageData } from "@strands-agents/sdk";
import type { ChatExchange } from "../../../domain/interfaces/services/chat.service.interface";
export interface PromptMetadata {
  readonly id: string;
  readonly version: string;
}
export function historyMessages(history: ChatExchange[] = []): MessageData[] {
  return history.slice(-20).flatMap((entry) => [
    {
      role: "user" as const,
      content: [{ type: "textBlock" as const, text: entry.question }],
    },
    {
      role: "assistant" as const,
      content: [{ type: "textBlock" as const, text: entry.answer }],
    },
  ]);
}
export function tokenUsage(
  provider: string,
  model: string,
  role: string,
  prompt: PromptMetadata,
  measured?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    cacheReadInputTokens?: number;
    cacheWriteInputTokens?: number;
  },
) {
  const usage = measured && measured.totalTokens > 0 ? measured : undefined;
  return {
    role,
    promptId: prompt.id,
    promptVersion: prompt.version,
    provider,
    model,
    inputTokens: usage?.inputTokens ?? null,
    outputTokens: usage?.outputTokens ?? null,
    totalTokens: usage?.totalTokens ?? null,
    cacheReadInputTokens: usage?.cacheReadInputTokens ?? null,
    cacheWriteInputTokens: usage?.cacheWriteInputTokens ?? null,
  };
}
