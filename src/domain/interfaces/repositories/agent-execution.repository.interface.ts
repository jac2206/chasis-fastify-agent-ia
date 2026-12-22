import type { AgentRun, ChatExchange } from "../services/chat.service.interface";
export interface AgentExecution {
  id: string;
  requestId: string;
  sessionId: string;
  agentId: string;
  status: "running" | "succeeded" | "failed";
  errorCode: string | null;
  startedAt: string;
  finishedAt: string | null;
  usage: AgentRun[];
  exchange: ChatExchange | null;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
}
export interface AgentExecutionRepository {
  acquire(
    user: string,
    session: string,
    requestId: string,
    question: string,
    agentId: string,
    timeoutMs: number,
  ): Promise<{ execution: AgentExecution; acquired: boolean }>;
  recordUsage(
    executionId: string,
    invocationId: string,
    usage: AgentRun,
  ): Promise<void>;
  succeed(
    user: string,
    executionId: string,
    exchange: Omit<ChatExchange, "id" | "createdAt">,
  ): Promise<ChatExchange>;
  fail(executionId: string, code: string): Promise<void>;
  find(
    user: string,
    session: string,
    requestId: string,
  ): Promise<AgentExecution | null>;
}
