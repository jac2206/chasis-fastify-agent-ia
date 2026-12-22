import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  invoke: vi.fn(),
  build: vi.fn(),
  addHook: vi.fn(),
  sql: vi.fn(),
  kb: vi.fn(),
}));
vi.mock("@strands-agents/sdk", () => ({
  BeforeInvocationEvent: class {},
  AfterInvocationEvent: class {},
  BeforeToolCallEvent: class {},
  AfterToolCallEvent: class {},
}));
vi.mock("../../../src/infraestructure/agents/models/model.factory", () => ({
  buildModel: vi.fn().mockReturnValue({}),
}));
vi.mock("../../../src/infraestructure/agents/shared/agent.factory", () => ({
  buildStrandsAgent: fake.build,
}));
vi.mock("../../../src/infraestructure/agents/tools/execute-sql.tool", () => ({
  buildExecuteSqlTool: fake.sql,
}));
vi.mock("../../../src/infraestructure/agents/tools/search-kb.tools", () => ({
  buildSearchKbTool: fake.kb,
}));

import { AfterInvocationEvent } from "@strands-agents/sdk";
import { GraphExampleResearchAgent } from "../../../src/infraestructure/agents/graph-example-research.agent";
import { GraphExampleSummarizeAgent } from "../../../src/infraestructure/agents/graph-example-summarize.agent";
import { InsightsBusinessAgent } from "../../../src/infraestructure/agents/insights-business.agent";

describe("construction owned by each agent", () => {
  const config = {
    model: () => ({ provider: "gemini", modelId: "demo" }),
    defaultAgentId: () => "business-question",
  };
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const guards = { assessInput: vi.fn(), assessOutput: vi.fn() };
  const repository = { execute: vi.fn() };
  const knowledge = { search: vi.fn() };
  const principal = () =>
    new InsightsBusinessAgent(repository, knowledge, config, guards, logger);
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("KNOWLEDGE_PROVIDER", "pgvector");
    fake.build.mockReturnValue({ invoke: fake.invoke, addHook: fake.addHook });
    fake.sql.mockReturnValue({ name: "execute_sql" });
    fake.kb.mockReturnValue({ name: "search_kb" });
    fake.invoke.mockResolvedValue({
      structuredOutput: { message: "El total es 250000 COP" },
      metrics: {
        accumulatedUsage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 },
      },
    });
    guards.assessInput.mockResolvedValue(true);
    guards.assessOutput.mockResolvedValue(true);
  });
  afterEach(() => vi.unstubAllEnvs());
  it("builds SQL and knowledge tools, its Spanish prompt, schema and four hooks", async () => {
    const result = await principal().run("Total de compras", { sessionId: "session" });
    expect(fake.sql).toHaveBeenCalledWith(repository);
    expect(fake.kb).toHaveBeenCalledWith(knowledge);
    expect(fake.build.mock.calls[0][1]).toContain("Responde en español");
    expect(fake.build.mock.calls[0][2]).toEqual([
      { name: "execute_sql" },
      { name: "search_kb" },
    ]);
    expect(fake.build.mock.calls[0][3].id).toBe("business-question");
    expect(fake.addHook).toHaveBeenCalledTimes(4);
    expect(guards.assessOutput).toHaveBeenCalledWith(result.answer, "gemini");
    expect(result.totalTokens).toBe(30);
  });
  it("does not build or invoke a model when guardrails block the question", async () => {
    guards.assessInput.mockResolvedValue(false);
    await expect(principal().run("Pregunta", {})).rejects.toMatchObject({
      code: "AGENT_INPUT_BLOCKED",
    });
    expect(fake.build).not.toHaveBeenCalled();
  });
  it("does not return blocked output", async () => {
    guards.assessOutput.mockResolvedValue(false);
    await expect(principal().run("Pregunta", {})).rejects.toMatchObject({
      code: "AGENT_OUTPUT_BLOCKED",
    });
  });
  it("reports observed usage before an output guardrail rejects the answer", async () => {
    const onUsage = vi.fn();
    const metrics = {
      accumulatedUsage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 },
    };
    fake.build.mockReturnValue({ invoke: fake.invoke, addHook: fake.addHook, metrics });
    fake.invoke.mockImplementation(async () => {
      for (const [event, callback] of fake.addHook.mock.calls)
        if (event === AfterInvocationEvent) await callback();
      return { structuredOutput: { message: "Respuesta bloqueada" }, metrics };
    });
    guards.assessOutput.mockResolvedValue(false);
    await expect(principal().run("Pregunta", { onUsage })).rejects.toMatchObject({
      code: "AGENT_OUTPUT_BLOCKED",
    });
    expect(onUsage).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ inputTokens: 20, outputTokens: 10, totalTokens: 30 }),
    );
    expect(onUsage.mock.invocationCallOrder[0]).toBeLessThan(
      guards.assessOutput.mock.invocationCallOrder[0],
    );
  });
  it("rejects invalid structured model output", async () => {
    fake.invoke.mockResolvedValue({ structuredOutput: { invalid: true } });
    await expect(principal().run("Pregunta", {})).rejects.toMatchObject({
      code: "AGENT_UNAVAILABLE",
    });
  });
  it("can disable its own hooks without changing other agents", async () => {
    const agent = principal();
    agent.definition.hooks = false;
    await agent.run("Pregunta", {});
    expect(fake.addHook).not.toHaveBeenCalled();
  });
  it("the research node owns knowledge tools and tool hooks", () => {
    new GraphExampleResearchAgent(config, logger, knowledge).buildAgent({});
    expect(fake.sql).not.toHaveBeenCalled();
    expect(fake.kb).toHaveBeenCalledWith(knowledge);
    expect(fake.build.mock.calls[0][2]).toEqual([{ name: "search_kb" }]);
    expect(fake.addHook).toHaveBeenCalledTimes(4);
  });
  it("the summary node builds with no tools and only invocation hooks", () => {
    new GraphExampleSummarizeAgent(config, logger).buildAgent({});
    expect(fake.sql).not.toHaveBeenCalled();
    expect(fake.kb).not.toHaveBeenCalled();
    expect(fake.build.mock.calls[0][2]).toEqual([]);
    expect(fake.addHook).toHaveBeenCalledTimes(2);
  });
});
