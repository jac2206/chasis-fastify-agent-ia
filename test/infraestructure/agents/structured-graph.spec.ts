import { type Agent, Graph, TextBlock } from "@strands-agents/sdk";
import { describe, expect, it, vi } from "vitest";
import { structuredGraphNode } from "../../../src/infraestructure/agents/shared/structured-graph-node";

describe("native Strands graph", () => {
  it("passes validated research JSON downstream and preserves structured output and token usage", async () => {
    const capture = vi.fn();
    function node(id: string, output: unknown) {
      return {
        id,
        async *stream(input: unknown) {
          yield* [];
          capture(id, input);
          return {
            stopReason: "endTurn",
            lastMessage: { content: [new TextBlock("unvalidated provider text")] },
            structuredOutput: output,
            metrics: {
              accumulatedUsage: { inputTokens: 4, outputTokens: 2, totalTokens: 6 },
            },
          };
        },
      } as unknown as Agent;
    }
    const graph = new Graph({
      nodes: [
        await structuredGraphNode(
          node("research", { findings: ["synthetic finding"] }),
        ),
        await structuredGraphNode(node("summary", { message: "Summary" })),
      ],
      edges: [["research", "summary"]],
      maxSteps: 2,
    });
    const result = await graph.invoke("Question");
    expect(result.status).toBe("COMPLETED");
    expect(
      result.results.find((item) => item.nodeId === "summary")?.structuredOutput,
    ).toEqual({ message: "Summary" });
    expect(JSON.stringify(capture.mock.calls[1][1])).toContain("synthetic finding");
    expect(JSON.stringify(capture.mock.calls[1][1])).not.toContain(
      "unvalidated provider text",
    );
    expect(result.usage.totalTokens).toBe(12);
  });
});
