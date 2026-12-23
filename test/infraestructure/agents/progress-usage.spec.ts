import { AfterInvocationEvent, type Agent } from "@strands-agents/sdk";
import { describe, expect, it, vi } from "vitest";
import { AgentRuntimeHook } from "../../../src/infraestructure/agents/hooks/agent-runtime.hook";
import { BUSINESS_QUESTION_PROMPT_METADATA } from "../../../src/infraestructure/agents/prompts/business-question.system";
import { observeAgentUsage } from "../../../src/infraestructure/agents/shared/usage-observer";

describe("progress and usage observers", () => {
  it("publishes safe thinking and tool events without SQL arguments or rows", () => {
    const onProgress = vi.fn();
    const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const hook = new AgentRuntimeHook(
      logger,
      { onProgress, agentId: "business-question" },
      "business-tools",
    );
    hook.before();
    hook.beforeTool({ toolUse: { name: "execute_sql" } });
    hook.afterTool({ toolUse: { name: "execute_sql" } });
    expect(onProgress.mock.calls.map((call) => call[0].type)).toEqual([
      "thinking",
      "tool_started",
      "tool_finished",
    ]);
    expect(onProgress.mock.calls[1][0]).toEqual({
      type: "tool_started",
      message: "Ejecutando execute_sql...",
      tool: "execute_sql",
      agentId: "business-question",
    });
    hook.beforeTool({ toolUse: { name: "structured_output" } });
    expect(onProgress).toHaveBeenCalledTimes(3);
  });
  it("keeps the same usage identity when the SDK reports cumulative metrics again", async () => {
    const addHook = vi.fn();
    const onUsage = vi.fn();
    const agent = {
      addHook,
      metrics: {
        accumulatedUsage: { inputTokens: 7, outputTokens: 3, totalTokens: 10 },
      },
    } as unknown as Agent;
    observeAgentUsage(
      agent,
      { onUsage },
      "gemini",
      "demo",
      "business-tools",
      BUSINESS_QUESTION_PROMPT_METADATA,
    );
    expect(addHook.mock.calls[0][0]).toBe(AfterInvocationEvent);
    const report = addHook.mock.calls[0][1] as () => Promise<void>;
    await report();
    await report();
    expect(onUsage.mock.calls[0][0]).toBe(onUsage.mock.calls[1][0]);
    expect(onUsage.mock.calls[0][1]).toMatchObject({
      inputTokens: 7,
      outputTokens: 3,
      totalTokens: 10,
      promptId: BUSINESS_QUESTION_PROMPT_METADATA.id,
      promptVersion: BUSINESS_QUESTION_PROMPT_METADATA.version,
    });
  });
});
