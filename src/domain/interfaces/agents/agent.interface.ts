import type { AgentRun, ChatExchange } from "../services/chat.service.interface";
export interface AgentProgress {
  type: "execution_started" | "thinking" | "tool_started" | "tool_finished";
  message: string;
  tool?: string;
  agentId?: string;
  executionId?: string;
  requestId?: string;
}
export interface AgentRunContext {
  agentId?: string;
  correlationId?: string;
  actorId?: string;
  sessionId?: string;
  history?: ChatExchange[];
  signal?: AbortSignal;
  onProgress?: (event: AgentProgress) => void;
  onUsage?: (invocationId: string, usage: AgentRun) => Promise<void>;
}
export type AgentToolId = "execute_sql" | "search_kb";
export interface AgentDefinition {
  tools: readonly AgentToolId[];
  hooks: boolean;
  guardrails: boolean;
}
export type AgentOutput = Omit<ChatExchange, "id" | "createdAt" | "question">;
export interface IAgent {
  readonly agentIds: readonly string[];
  run(input: string, context: AgentRunContext): Promise<AgentOutput>;
}
export interface IAgentRegistry {
  run(agentId: string, input: string, context: AgentRunContext): Promise<AgentOutput>;
  list(): string[];
}
export interface IAgentConfiguration {
  model(role: string): { provider: string; modelId: string };
  defaultAgentId(): string;
  executionTimeoutMs(): number;
}
export interface AgentRunRequest {
  agentId: string;
  input: string;
  context?: AgentRunContext;
}
export interface IAgentRunnerService {
  run(request: AgentRunRequest): Promise<AgentOutput>;
}
