export interface ChatSession {
  id: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatExchange {
  id: string;
  question: string;
  answer: string;
  provider: string;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  runs: AgentRun[];
  createdAt: string;
}

export interface AgentRun {
  cacheReadInputTokens?: number | null;
  cacheWriteInputTokens?: number | null;
  role: string;
  promptId?: string;
  promptVersion?: string;
  provider: string;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
}

export interface ChatRepository {
  find(user: string, session: string): Promise<ChatSession | null>;
  rename(user: string, session: string, title: string): Promise<ChatSession | null>;
  remove(user: string, session: string): Promise<boolean>;
  create(user: string, title: string | null): Promise<ChatSession>;
  list(user: string): Promise<ChatSession[]>;
  history(user: string, session: string): Promise<ChatExchange[] | null>;
}
