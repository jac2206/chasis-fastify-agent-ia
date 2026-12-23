import { randomUUID } from "node:crypto";
import { AfterInvocationEvent, type Agent } from "@strands-agents/sdk";
import type { AgentRunContext } from "../../../domain/interfaces/agents/agent.interface";
import { type PromptMetadata, tokenUsage } from "./agents-response.util";
export function observeAgentUsage(
  agent: Agent,
  context: AgentRunContext,
  provider: string,
  model: string,
  role: string,
  prompt: PromptMetadata,
) {
  if (!context.onUsage) return;
  const invocationId = randomUUID();
  // SDK emits this hook on successful and exceptional exits, before Graph restores a snapshot.
  agent.addHook(AfterInvocationEvent, async () => {
    await context.onUsage?.(
      invocationId,
      tokenUsage(provider, model, role, prompt, agent.metrics.accumulatedUsage),
    );
  });
}
