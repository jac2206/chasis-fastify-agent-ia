import {
  AfterInvocationEvent,
  AfterToolCallEvent,
  BeforeInvocationEvent,
  BeforeToolCallEvent,
} from "@strands-agents/sdk";
import { AGENT_IDS } from "../../domain/agents/agent-ids";
import { DomainErrors } from "../../domain/errors/domain-errors";
import { DomainException } from "../../domain/exceptions/domain.exception";
import type {
  AgentRunContext,
  IAgent,
  IAgentConfiguration,
} from "../../domain/interfaces/agents/agent.interface";
import type { ILogger } from "../../domain/interfaces/logger.interface";
import type { KnowledgeBaseService } from "../../domain/interfaces/services/knowledge-base.service.interface";
import { AgentRuntimeHook } from "./hooks/agent-runtime.hook";
import { buildModel } from "./models/model.factory";
import {
  GRAPH_RESEARCH_PROMPT_METADATA,
  GRAPH_RESEARCH_SYSTEM_PROMPT,
} from "./prompts/graph-example-research.system";
import { researchOutputSchema } from "./schemas/agent-output.schema";
import { buildStrandsAgent } from "./shared/agent.factory";
import { agentOutput } from "./shared/agent-output.util";
import { historyMessages, tokenUsage } from "./shared/agents-response.util";
import { observeAgentUsage } from "./shared/usage-observer";
import { buildSearchKbTool } from "./tools/search-kb.tools";
export class GraphExampleResearchAgent implements IAgent {
  readonly agentIds = [AGENT_IDS.graphResearch];
  constructor(
    private readonly agentConfigService: IAgentConfiguration,
    private readonly logger: ILogger,
    private readonly knowledgeBaseService: KnowledgeBaseService,
  ) {}
  buildAgent(context: AgentRunContext) {
    const model = this.agentConfigService.model("graph-research");
    const agent = buildStrandsAgent(
      buildModel(model.provider, model.modelId),
      GRAPH_RESEARCH_SYSTEM_PROMPT,
      process.env.KNOWLEDGE_PROVIDER
        ? [buildSearchKbTool(this.knowledgeBaseService)]
        : [],
      {
        id: "graph-research",
        messages: historyMessages(context.history),
        structuredOutputSchema: researchOutputSchema,
      },
    );
    const hook = new AgentRuntimeHook(this.logger, context, "graph-research");
    agent.addHook(BeforeInvocationEvent, hook.before);
    agent.addHook(AfterInvocationEvent, hook.after);
    agent.addHook(BeforeToolCallEvent, hook.beforeTool);
    agent.addHook(AfterToolCallEvent, hook.afterTool);
    observeAgentUsage(
      agent,
      context,
      model.provider,
      model.modelId,
      "graph-research",
      GRAPH_RESEARCH_PROMPT_METADATA,
    );
    return { agent, model };
  }
  async run(input: string, context: AgentRunContext) {
    try {
      const { agent, model } = this.buildAgent(context);
      const result = await agent.invoke(input, { cancelSignal: context.signal });
      const output = researchOutputSchema.parse(result.structuredOutput);
      return agentOutput(JSON.stringify(output), [
        tokenUsage(
          model.provider,
          model.modelId,
          "graph-research",
          GRAPH_RESEARCH_PROMPT_METADATA,
          result.metrics?.accumulatedUsage,
        ),
      ]);
    } catch (error) {
      if (error instanceof DomainException) throw error;
      throw DomainException.from(DomainErrors.AGENT_UNAVAILABLE);
    }
  }
}
