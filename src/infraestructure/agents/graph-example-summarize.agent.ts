import { AfterInvocationEvent, BeforeInvocationEvent } from "@strands-agents/sdk";
import { AGENT_IDS } from "../../domain/agents/agent-ids";
import { DomainErrors } from "../../domain/errors/domain-errors";
import { DomainException } from "../../domain/exceptions/domain.exception";
import type {
  AgentRunContext,
  IAgent,
  IAgentConfiguration,
} from "../../domain/interfaces/agents/agent.interface";
import type { ILogger } from "../../domain/interfaces/logger.interface";
import { AgentRuntimeHook } from "./hooks/agent-runtime.hook";
import { buildModel } from "./models/model.factory";
import {
  GRAPH_SUMMARIZE_PROMPT_METADATA,
  GRAPH_SUMMARIZE_SYSTEM_PROMPT,
} from "./prompts/graph-example-summarize.system";
import { summarizeResultsOutputSchema } from "./schemas/agent-output.schema";
import { buildStrandsAgent } from "./shared/agent.factory";
import { agentOutput } from "./shared/agent-output.util";
import { historyMessages, tokenUsage } from "./shared/agents-response.util";
import { observeAgentUsage } from "./shared/usage-observer";
export class GraphExampleSummarizeAgent implements IAgent {
  readonly agentIds = [AGENT_IDS.graphSummarize];
  constructor(
    private readonly agentConfigService: IAgentConfiguration,
    private readonly logger: ILogger,
  ) {}
  buildAgent(context: AgentRunContext) {
    const model = this.agentConfigService.model("graph-summarize");
    const agent = buildStrandsAgent(
      buildModel(model.provider, model.modelId),
      GRAPH_SUMMARIZE_SYSTEM_PROMPT,
      [],
      {
        id: "graph-summarize",
        messages: historyMessages(context.history),
        structuredOutputSchema: summarizeResultsOutputSchema,
      },
    );
    const hook = new AgentRuntimeHook(this.logger, context, "graph-summarize");
    agent.addHook(BeforeInvocationEvent, hook.before);
    agent.addHook(AfterInvocationEvent, hook.after);

    observeAgentUsage(
      agent,
      context,
      model.provider,
      model.modelId,
      "graph-summarize",
      GRAPH_SUMMARIZE_PROMPT_METADATA,
    );
    return { agent, model };
  }
  async run(input: string, context: AgentRunContext) {
    try {
      const { agent, model } = this.buildAgent(context);
      const result = await agent.invoke(input, { cancelSignal: context.signal });
      const output = summarizeResultsOutputSchema.parse(result.structuredOutput);
      return agentOutput(output.message, [
        tokenUsage(
          model.provider,
          model.modelId,
          "graph-summarize",
          GRAPH_SUMMARIZE_PROMPT_METADATA,
          result.metrics?.accumulatedUsage,
        ),
      ]);
    } catch (error) {
      if (error instanceof DomainException) throw error;
      throw DomainException.from(DomainErrors.AGENT_UNAVAILABLE);
    }
  }
}
