import { z } from "zod";
import type {
  ChatExchange,
  ChatSession,
} from "../../../domain/interfaces/services/chat.service.interface";
import type { chat_exchanges, chat_sessions } from "../../../generated/prisma/client";

const textSchema = z.object({ text: z.string() });
export const runsSchema = z.array(
  z.object({
    cacheReadInputTokens: z.number().int().nullable().optional(),
    cacheWriteInputTokens: z.number().int().nullable().optional(),
    role: z.string(),
    provider: z.string(),
    model: z.string(),
    promptId: z.string().optional(),
    promptVersion: z.string().optional(),
    inputTokens: z.number().int().nullable(),
    outputTokens: z.number().int().nullable(),
    totalTokens: z.number().int().nullable(),
  }),
);
export const sessionDto = (row: chat_sessions): ChatSession => ({
  id: row.id,
  title: row.title,
  createdAt: row.created_at.toISOString(),
  updatedAt: row.updated_at.toISOString(),
});
export const exchangeDto = (row: chat_exchanges): ChatExchange => ({
  id: row.id,
  question: textSchema.parse(row.question).text,
  answer: textSchema.parse(row.answer).text,
  provider: row.provider,
  model: row.model,
  inputTokens: row.input_tokens,
  outputTokens: row.output_tokens,
  totalTokens: row.total_tokens,
  runs: runsSchema.parse(row.runs),
  createdAt: row.created_at.toISOString(),
});
