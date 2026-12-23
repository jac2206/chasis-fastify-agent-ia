import {
  AfterInvocationEvent,
  AfterToolCallEvent,
  BeforeInvocationEvent,
  BeforeToolCallEvent,
  type Model,
  type Tool,
} from "@strands-agents/sdk";
import { AGENT_IDS } from "../../domain/agents/agent-ids";
import { DomainErrors } from "../../domain/errors/domain-errors";
import { DomainException } from "../../domain/exceptions/domain.exception";
import type {
  AgentDefinition,
  AgentRunContext,
  IAgent,
  IAgentConfiguration,
} from "../../domain/interfaces/agents/agent.interface";
import type { ILogger } from "../../domain/interfaces/logger.interface";
import type { SqlQueryRepository } from "../../domain/interfaces/services/business-agent.interface";
import type { GuardrailService } from "../../domain/interfaces/services/guardrail.service.interface";
import type { KnowledgeBaseService } from "../../domain/interfaces/services/knowledge-base.service.interface";
import { AgentRuntimeHook } from "./hooks/agent-runtime.hook";
import { buildModel } from "./models/model.factory";
import {
  BUSINESS_QUESTION_PROMPT_METADATA,
  buildBusinessQuestionPrompt,
} from "./prompts/business-question.system";
import { summarizeResultsOutputSchema } from "./schemas/agent-output.schema";
import { buildStrandsAgent } from "./shared/agent.factory";
import { agentOutput } from "./shared/agent-output.util";
import { historyMessages, tokenUsage } from "./shared/agents-response.util";
import { observeAgentUsage } from "./shared/usage-observer";
import { buildExecuteSqlTool } from "./tools/execute-sql.tool";
import { buildSearchKbTool } from "./tools/search-kb.tools";

export class InsightsBusinessAgent implements IAgent {
  readonly agentIds = [AGENT_IDS.businessQuestion];
  readonly definition: AgentDefinition = {
    tools: ["execute_sql", "search_kb"],
    hooks: true,
    guardrails: true,
  };
  constructor(
    private readonly sqlQueryRepository: SqlQueryRepository,
    private readonly knowledgeBaseService: KnowledgeBaseService,
    private readonly agentConfigService: IAgentConfiguration,
    private readonly guardrailService: GuardrailService,
    private readonly logger: ILogger,
  ) {}
  private buildAgent(
    model: Model,
    context: AgentRunContext,
    provider: string,
    modelId: string,
  ) {
    const tools: Tool[] = [];
    if (this.definition.tools.includes("execute_sql"))
      tools.push(buildExecuteSqlTool(this.sqlQueryRepository));
    if (this.definition.tools.includes("search_kb") && process.env.KNOWLEDGE_PROVIDER)
      tools.push(buildSearchKbTool(this.knowledgeBaseService));
    const agent = buildStrandsAgent(
      model,
      buildBusinessQuestionPrompt({ schema: "agent_demo" }),
      tools,
      {
        id: AGENT_IDS.businessQuestion,
        messages: historyMessages(context.history),
        structuredOutputSchema: summarizeResultsOutputSchema,
      },
    );
    if (this.definition.hooks) {
      const hook = new AgentRuntimeHook(
        this.logger,
        context,
        AGENT_IDS.businessQuestion,
      );
      agent.addHook(BeforeInvocationEvent, hook.before);
      agent.addHook(AfterInvocationEvent, hook.after);
      agent.addHook(BeforeToolCallEvent, hook.beforeTool);
      agent.addHook(AfterToolCallEvent, hook.afterTool);
    }
    observeAgentUsage(
      agent,
      context,
      provider,
      modelId,
      "business-tools",
      BUSINESS_QUESTION_PROMPT_METADATA,
    );
    return agent;
  }
  async run(input: string, context: AgentRunContext) {
    const model = this.agentConfigService.model("business-tools");
    if (
      this.definition.guardrails &&
      !(await this.guardrailService.assessInput(input, model.provider))
    )
      throw DomainException.from(DomainErrors.AGENT_INPUT_BLOCKED);
    try {
      const result = await this.buildAgent(
        buildModel(model.provider, model.modelId),
        context,
        model.provider,
        model.modelId,
      ).invoke(input, { cancelSignal: context.signal });
      const output = summarizeResultsOutputSchema.parse(result.structuredOutput);
      if (
        this.definition.guardrails &&
        !(await this.guardrailService.assessOutput(output.message, model.provider))
      )
        throw DomainException.from(DomainErrors.AGENT_OUTPUT_BLOCKED);
      return agentOutput(output.message, [
        tokenUsage(
          model.provider,
          model.modelId,
          "business-tools",
          BUSINESS_QUESTION_PROMPT_METADATA,
          result.metrics?.accumulatedUsage,
        ),
      ]);
    } catch (error) {
      if (error instanceof DomainException) throw error;
      this.logger.warn("agent", "business_question_failed", {
        correlationId: context.correlationId,
        agentId: context.agentId,
      });
      throw DomainException.from(DomainErrors.AGENT_UNAVAILABLE);
    }
  }
}
