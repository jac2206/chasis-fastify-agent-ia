import type {
  AgentRunContext,
  IAgentConfiguration,
  IAgentRunnerService,
} from "../../../domain/interfaces/agents/agent.interface";
import type { ChatExchange } from "../../../domain/interfaces/services/chat.service.interface";
import type { IProcessBusinessQuestionUseCase } from "../../interfaces/agents/process-business-question.usecase.interface";
export class ProcessBusinessQuestionUseCase implements IProcessBusinessQuestionUseCase {
  constructor(
    private readonly agentRunner: IAgentRunnerService,
    private readonly agentConfigService: IAgentConfiguration,
  ) {}
  execute(question: string, history: ChatExchange[], context: AgentRunContext = {}) {
    return this.agentRunner.run({
      agentId: context.agentId ?? this.agentConfigService.defaultAgentId(),
      input: question,
      context: { ...context, history },
    });
  }
}
