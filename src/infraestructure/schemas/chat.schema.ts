import { z } from "zod";
import { AGENT_IDS } from "../../domain/agents/agent-ids";

export const chatSessionSchema = z.object({
  id: z.string().uuid(),
  title: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
const runSchema = z.object({
  cacheReadInputTokens: z.number().int().nullable().optional(),
  cacheWriteInputTokens: z.number().int().nullable().optional(),
  role: z.string(),
  promptId: z.string().optional(),
  promptVersion: z.string().optional(),
  provider: z.string(),
  model: z.string(),
  inputTokens: z.number().int().nullable(),
  outputTokens: z.number().int().nullable(),
  totalTokens: z.number().int().nullable(),
});
export const chatExchangeSchema = z.object({
  executionId: z.string().uuid().optional(),
  requestId: z.string().uuid().optional(),
  id: z.string().uuid(),
  question: z.string(),
  answer: z.string(),
  provider: z.string(),
  model: z.string(),
  inputTokens: z.number().int().nullable(),
  outputTokens: z.number().int().nullable(),
  totalTokens: z.number().int().nullable(),
  runs: z.array(runSchema),
  createdAt: z.string(),
});
export const chatParamsSchema = z.object({ sessionId: z.string().uuid() });
export const createChatSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
});
export const sendChatSchema = z.object({
  requestId: z.string().uuid().optional(),
  question: z.string().trim().min(1).max(16000),
  agentId: z.enum(Object.values(AGENT_IDS)).optional(),
});
export const executionParamsSchema = chatParamsSchema.extend({
  requestId: z.string().uuid(),
});
export const agentExecutionSchema = z.object({
  id: z.string().uuid(),
  requestId: z.string().uuid(),
  sessionId: z.string().uuid(),
  agentId: z.string(),
  status: z.enum(["running", "succeeded", "failed"]),
  errorCode: z.string().nullable(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  usage: z.array(runSchema),
  inputTokens: z.number().int().nullable(),
  outputTokens: z.number().int().nullable(),
  totalTokens: z.number().int().nullable(),
  exchange: chatExchangeSchema.nullable(),
});
