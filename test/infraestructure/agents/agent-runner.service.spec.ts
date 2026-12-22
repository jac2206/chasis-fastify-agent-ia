import { describe, expect, it, vi } from "vitest";
import { AgentRegistry } from "../../../src/infraestructure/agents/agent.registry";
import { AgentConfigService } from "../../../src/infraestructure/services/agent-config.service";
import { AgentRunnerService } from "../../../src/infraestructure/services/agent-runner.service";

describe("generic runner and registry", () => {
  it("forwards authenticated context and creates a correlation identifier", async () => {
    const output = {
      answer: "respuesta",
      provider: "gemini",
      model: "demo",
      inputTokens: 4,
      outputTokens: 2,
      totalTokens: 6,
      runs: [],
    };
    const run = vi.fn().mockResolvedValue(output);
    const runner = new AgentRunnerService(
      new AgentRegistry([{ agentIds: ["business-question"], run }]),
    );
    await expect(
      runner.run({
        agentId: "business-question",
        input: "pregunta",
        context: { actorId: "owner", sessionId: "session" },
      }),
    ).resolves.toEqual(output);
    expect(run).toHaveBeenCalledWith(
      "pregunta",
      expect.objectContaining({
        actorId: "owner",
        sessionId: "session",
        agentId: "business-question",
        correlationId: expect.any(String),
      }),
    );
  });
  it("rejects duplicate and removed identifiers", () => {
    const agent = { agentIds: ["business-question"], run: vi.fn() };
    expect(() => new AgentRegistry([agent, agent])).toThrow("Duplicate agentId");
    expect(() => new AgentRegistry([agent]).run("chat", "pregunta", {})).toThrow(
      "Agent is not registered",
    );
  });
  it("uses business-question by default", () => {
    expect(new AgentConfigService().defaultAgentId()).toBe("business-question");
  });
});
