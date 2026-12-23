import { Graph } from "@strands-agents/sdk";
import { AGENT_IDS } from "../../domain/agents/agent-ids";
import { DomainErrors } from "../../domain/errors/domain-errors";
import { DomainException } from "../../domain/exceptions/domain.exception";
import type {
  AgentRunContext,
  IAgent,
} from "../../domain/interfaces/agents/agent.interface";
import type { GraphExampleResearchAgent } from "./graph-example-research.agent";
import type { GraphExampleSummarizeAgent } from "./graph-example-summarize.agent";
import { GRAPH_RESEARCH_PROMPT_METADATA } from "./prompts/graph-example-research.system";
import { GRAPH_SUMMARIZE_PROMPT_METADATA } from "./prompts/graph-example-summarize.system";
import { summarizeResultsOutputSchema } from "./schemas/agent-output.schema";
import { agentOutput } from "./shared/agent-output.util";
import { tokenUsage } from "./shared/agents-response.util";
import { structuredGraphNode } from "./shared/structured-graph-node";
export class GraphExampleAgent implements IAgent {
  readonly agentIds = [AGENT_IDS.graph];
  constructor(
    private readonly graphResearchAgent: GraphExampleResearchAgent,
    private readonly graphSummarizeAgent: GraphExampleSummarizeAgent,
  ) {}
  async run(input: string, context: AgentRunContext) {
    try {
      const research = await this.graphResearchAgent.buildAgent(context);
      const summary = await this.graphSummarizeAgent.buildAgent(context);
      const graph = new Graph({
        nodes: [
          await structuredGraphNode(research.agent),
          await structuredGraphNode(summary.agent),
        ],
        edges: [[research.agent.id, summary.agent.id]],
        maxSteps: 2,
        timeout: 120000,
      });
      const result = await graph.invoke(input, { cancelSignal: context.signal });
      if (result.status !== "COMPLETED") throw new Error("Graph did not complete");
      const summaryResult = result.results.find(
        (node) => node.nodeId === summary.agent.id,
      );
      const researchResult = result.results.find(
        (node) => node.nodeId === research.agent.id,
      );
      const output = summarizeResultsOutputSchema.parse(
        summaryResult?.structuredOutput,
      );
      return agentOutput(output.message, [
        tokenUsage(
          research.model.provider,
          research.model.modelId,
          "graph-research",
          GRAPH_RESEARCH_PROMPT_METADATA,
          researchResult?.usage,
        ),
        tokenUsage(
          summary.model.provider,
          summary.model.modelId,
          "graph-summarize",
          GRAPH_SUMMARIZE_PROMPT_METADATA,
          summaryResult?.usage,
        ),
      ]);
    } catch (error) {
      if (error instanceof DomainException) throw error;
      throw DomainException.from(DomainErrors.AGENT_UNAVAILABLE);
    }
  }
}
