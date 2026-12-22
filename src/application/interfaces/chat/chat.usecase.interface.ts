import type { AgentProgress } from "../../../domain/interfaces/agents/agent.interface";
import type { AgentExecution } from "../../../domain/interfaces/repositories/agent-execution.repository.interface";
import type {
  ChatExchange,
  ChatSession,
} from "../../../domain/interfaces/services/chat.service.interface";
export interface ChatSendOptions {
  requestId?: string;
  onProgress?: (event: AgentProgress) => void;
}
export interface ChatSendResult extends ChatExchange {
  executionId: string;
  requestId: string;
}
export interface IChatUseCase {
  create(user: string, title: string | null): Promise<ChatSession>;
  list(user: string): Promise<ChatSession[]>;
  find(user: string, session: string): Promise<ChatSession>;
  rename(user: string, session: string, title: string): Promise<ChatSession>;
  remove(user: string, session: string): Promise<void>;
  history(user: string, session: string): Promise<ChatExchange[]>;
  execution(user: string, session: string, requestId: string): Promise<AgentExecution>;
  send(
    user: string,
    session: string,
    question: string,
    agentId?: string,
    options?: ChatSendOptions,
  ): Promise<ChatSendResult>;
}
