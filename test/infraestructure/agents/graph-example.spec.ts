import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({ graph: vi.fn(), invoke: vi.fn(), node: vi.fn() }));
vi.mock("@strands-agents/sdk", () => ({
  Graph: class {
    constructor(options: unknown) {
      fake.graph(options);
    }
    invoke = fake.invoke;
  },
}));
vi.mock("../../../src/infraestructure/agents/shared/structured-graph-node", () => ({
  structuredGraphNode: fake.node,
}));

import { GraphExampleAgent } from "../../../src/infraestructure/agents/graph-example.agent";
import type { GraphExampleResearchAgent } from "../../../src/infraestructure/agents/graph-example-research.agent";
import type { GraphExampleSummarizeAgent } from "../../../src/infraestructure/agents/graph-example-summarize.agent";
import { GRAPH_RESEARCH_PROMPT_METADATA } from "../../../src/infraestructure/agents/prompts/graph-example-research.system";
import { GRAPH_SUMMARIZE_PROMPT_METADATA } from "../../../src/infraestructure/agents/prompts/graph-example-summarize.system";

describe("multi-agent graph", () => {
  const research = { buildAgent: vi.fn() };
  const summary = { buildAgent: vi.fn() };
  const agent = new GraphExampleAgent(
    research as unknown as GraphExampleResearchAgent,
    summary as unknown as GraphExampleSummarizeAgent,
  );
  beforeEach(() => {
    vi.resetAllMocks();
    research.buildAgent.mockReturnValue({
      agent: { id: "research" },
      model: { provider: "gemini", modelId: "research-model" },
    });
    summary.buildAgent.mockReturnValue({
      agent: { id: "summary" },
      model: { provider: "openai", modelId: "summary-model" },
    });
    fake.node.mockImplementation(async (node: unknown) => node);
  });

  it("connects both agents, propagates cancellation and returns the summary with usage per model", async () => {
    fake.invoke.mockResolvedValue({
      status: "COMPLETED",
      results: [
        {
          nodeId: "research",
          usage: { inputTokens: 4, outputTokens: 2, totalTokens: 6 },
        },
        {
          nodeId: "summary",
          structuredOutput: { message: "Respuesta" },
          usage: { inputTokens: 3, outputTokens: 1, totalTokens: 4 },
        },
      ],
    });
    const signal = new AbortController().signal;
    const result = await agent.run("Pregunta", { signal });
    expect(fake.graph).toHaveBeenCalledWith(
      expect.objectContaining({
        nodes: [{ id: "research" }, { id: "summary" }],
        edges: [["research", "summary"]],
        maxSteps: 2,
      }),
    );
    expect(fake.invoke).toHaveBeenCalledWith("Pregunta", { cancelSignal: signal });
    expect(result.answer).toBe("Respuesta");
    expect(result.runs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          role: "graph-research",
          promptId: GRAPH_RESEARCH_PROMPT_METADATA.id,
          promptVersion: GRAPH_RESEARCH_PROMPT_METADATA.version,
          provider: "gemini",
          totalTokens: 6,
        }),
        expect.objectContaining({
          role: "graph-summarize",
          promptId: GRAPH_SUMMARIZE_PROMPT_METADATA.id,
          promptVersion: GRAPH_SUMMARIZE_PROMPT_METADATA.version,
          provider: "openai",
          totalTokens: 4,
        }),
      ]),
    );
  });

  it.each([
    ["incomplete graph", { status: "FAILED", results: [] }],
    ["missing summary", { status: "COMPLETED", results: [] }],
    [
      "invalid summary",
      { status: "COMPLETED", results: [{ nodeId: "summary", structuredOutput: {} }] },
    ],
  ])("reports a safe failure for %s", async (_case, result) => {
    fake.invoke.mockResolvedValue(result);
    await expect(agent.run("Pregunta", {})).rejects.toMatchObject({
      code: "AGENT_UNAVAILABLE",
    });
  });
});
