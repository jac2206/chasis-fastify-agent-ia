import type {
  AgentOutput,
  AgentRunContext,
} from "../../../domain/interfaces/agents/agent.interface";
import type { ChatExchange } from "../../../domain/interfaces/services/chat.service.interface";
export interface IProcessBusinessQuestionUseCase {
  execute(
    question: string,
    history: ChatExchange[],
    context?: AgentRunContext,
  ): Promise<AgentOutput>;
}
