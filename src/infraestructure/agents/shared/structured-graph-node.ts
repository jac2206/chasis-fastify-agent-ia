import { type Agent, TextBlock } from "@strands-agents/sdk";
import { AgentNode } from "@strands-agents/sdk/multiagent";
export function structuredGraphNode(agent: Agent) {
  class StructuredGraphNode extends AgentNode {
    async *handle(...args: Parameters<InstanceType<typeof AgentNode>["handle"]>) {
      const result = yield* super.handle(...args);
      // Transfer only validated JSON to the next node, never an orphan tool-use block.
      return result.structuredOutput === undefined
        ? result
        : {
            ...result,
            content: [new TextBlock(JSON.stringify(result.structuredOutput))],
          };
    }
  }
  return new StructuredGraphNode({ agent });
}
