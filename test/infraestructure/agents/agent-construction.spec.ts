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
import {
  BUSINESS_QUESTION_PROMPT_METADATA,
  buildBusinessQuestionPrompt,
} from "../../../src/infraestructure/agents/prompts/business-question.system";
import { GRAPH_RESEARCH_PROMPT_METADATA } from "../../../src/infraestructure/agents/prompts/graph-example-research.system";
import { GRAPH_SUMMARIZE_PROMPT_METADATA } from "../../../src/infraestructure/agents/prompts/graph-example-summarize.system";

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
    expect(result.runs[0]).toMatchObject({
      promptId: BUSINESS_QUESTION_PROMPT_METADATA.id,
      promptVersion: BUSINESS_QUESTION_PROMPT_METADATA.version,
    });
  });
  it("interpolates the supplied schema in both the catalog and SQL instructions", () => {
    const prompt = buildBusinessQuestionPrompt({ schema: "agent_demo" });
    expect(prompt).toContain("agent_demo.customers(id UUID");
    expect(prompt).toContain("agent_demo.transactions(id UUID");
    const otherPrompt = buildBusinessQuestionPrompt({ schema: "otro_esquema" });
    expect(otherPrompt).toContain("otro_esquema.customers(id UUID");
    expect(otherPrompt).toContain("otro_esquema.transactions(id UUID");
    expect(otherPrompt).toContain("otro_esquema.customers y otro_esquema.transactions");
    expect(otherPrompt).not.toContain("agent_demo.customers");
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
      expect.objectContaining({
        inputTokens: 20,
        outputTokens: 10,
        totalTokens: 30,
        promptId: BUSINESS_QUESTION_PROMPT_METADATA.id,
        promptVersion: BUSINESS_QUESTION_PROMPT_METADATA.version,
      }),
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
  it("runs the research node and preserves its structured findings and model usage", async () => {
    fake.invoke.mockResolvedValue({
      structuredOutput: { findings: ["Hallazgo"] },
      metrics: {
        accumulatedUsage: { inputTokens: 4, outputTokens: 2, totalTokens: 6 },
      },
    });
    const signal = new AbortController().signal;
    const result = await new GraphExampleResearchAgent(config, logger, knowledge).run(
      "Pregunta",
      { signal },
    );
    expect(JSON.parse(result.answer)).toEqual({ findings: ["Hallazgo"] });
    expect(fake.invoke).toHaveBeenCalledWith("Pregunta", { cancelSignal: signal });
    expect(result.runs[0]).toMatchObject({
      role: "graph-research",
      totalTokens: 6,
      promptId: GRAPH_RESEARCH_PROMPT_METADATA.id,
      promptVersion: GRAPH_RESEARCH_PROMPT_METADATA.version,
    });
  });
  it("runs the summary node and maps invalid output to a safe error", async () => {
    const agent = new GraphExampleSummarizeAgent(config, logger);
    const result = await agent.run("Pregunta", {});
    expect(result.answer).toBe("El total es 250000 COP");
    expect(result.runs[0]).toMatchObject({
      promptId: GRAPH_SUMMARIZE_PROMPT_METADATA.id,
      promptVersion: GRAPH_SUMMARIZE_PROMPT_METADATA.version,
    });
    fake.invoke.mockResolvedValue({ structuredOutput: {} });
    await expect(agent.run("Pregunta", {})).rejects.toMatchObject({
      code: "AGENT_UNAVAILABLE",
    });
  });
});
