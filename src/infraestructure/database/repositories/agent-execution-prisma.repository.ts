import { createHash } from "node:crypto";
import { DomainErrors } from "../../../domain/errors/domain-errors";
import { DomainException } from "../../../domain/exceptions/domain.exception";
import type {
  AgentExecution,
  AgentExecutionRepository,
} from "../../../domain/interfaces/repositories/agent-execution.repository.interface";
import type {
  AgentRun,
  ChatExchange,
} from "../../../domain/interfaces/services/chat.service.interface";
import type { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../prisma";
import { exchangeDto, runsSchema } from "./chat.mapper";

const include = { usage: true, exchange: true } as const;
type Row = Prisma.agent_executionsGetPayload<{ include: typeof include }>;
const map = (row: Row): AgentExecution => {
  const usage = runsSchema.parse(row.usage.map((item) => item.data));
  const sum = (key: "inputTokens" | "outputTokens" | "totalTokens") =>
    usage.length > 0 && usage.every((item) => item[key] !== null)
      ? usage.reduce((total, item) => total + (item[key] ?? 0), 0)
      : null;
  return {
    id: row.id,
    requestId: row.request_id,
    sessionId: row.session_id,
    agentId: row.agent_id,
    status: row.status,
    errorCode: row.error_code,
    startedAt: row.started_at.toISOString(),
    finishedAt: row.finished_at?.toISOString() ?? null,
    usage,
    exchange: row.exchange ? exchangeDto(row.exchange) : null,
    inputTokens: sum("inputTokens"),
    outputTokens: sum("outputTokens"),
    totalTokens: sum("totalTokens"),
  };
};
export class AgentExecutionPrismaRepository implements AgentExecutionRepository {
  async acquire(
    user: string,
    session: string,
    requestId: string,
    question: string,
    agentId: string,
    timeoutMs: number,
  ) {
    const hash = createHash("sha256")
      .update(JSON.stringify({ question, agentId }))
      .digest("hex");
    return prisma.$transaction(
      async (tx) => {
        const now = new Date();
        const owner = await tx.chat_sessions.updateMany({
          where: { id: session, user: { document_number: user } },
          data: { updated_at: now },
        });
        if (!owner.count) throw DomainException.from(DomainErrors.CHAT_NOT_FOUND);
        await tx.agent_executions.updateMany({
          where: { session_id: session, status: "running", expires_at: { lte: now } },
          data: {
            status: "failed",
            error_code: DomainErrors.AGENT_TIMEOUT.code,
            finished_at: now,
          },
        });
        const existing = await tx.agent_executions.findUnique({
          where: {
            session_id_request_id: { session_id: session, request_id: requestId },
          },
          include,
        });
        if (existing) {
          if (existing.request_hash !== hash)
            throw DomainException.from(DomainErrors.IDEMPOTENCY_CONFLICT);
          return { execution: map(existing), acquired: false };
        }
        const active = await tx.agent_executions.findFirst({
          where: { session_id: session, status: "running" },
          select: { id: true },
        });
        if (active) throw DomainException.from(DomainErrors.EXECUTION_IN_PROGRESS);
        const row = await tx.agent_executions.create({
          data: {
            session_id: session,
            request_id: requestId,
            request_hash: hash,
            question: { text: question },
            agent_id: agentId,
            expires_at: new Date(now.getTime() + timeoutMs + 30000),
          },
          include,
        });
        return { execution: map(row), acquired: true };
      },
      { isolationLevel: "ReadCommitted" },
    );
  }
  async recordUsage(executionId: string, invocationId: string, usage: AgentRun) {
    const data: Prisma.InputJsonValue = { ...usage };
    await prisma.agent_execution_usage.upsert({
      where: {
        execution_id_invocation_id: {
          execution_id: executionId,
          invocation_id: invocationId,
        },
      },
      create: { execution_id: executionId, invocation_id: invocationId, data },
      update: { data },
    });
  }
  async succeed(
    user: string,
    executionId: string,
    exchange: Omit<ChatExchange, "id" | "createdAt">,
  ) {
    return prisma.$transaction(
      async (tx) => {
        const execution = await tx.agent_executions.findFirst({
          where: { id: executionId, session: { user: { document_number: user } } },
          select: { session_id: true },
        });
        if (!execution) throw DomainException.from(DomainErrors.EXECUTION_NOT_FOUND);
        const owned = await tx.chat_sessions.updateMany({
          where: { id: execution.session_id, user: { document_number: user } },
          data: { updated_at: new Date() },
        });
        if (!owned.count) throw DomainException.from(DomainErrors.CHAT_NOT_FOUND);
        const changed = await tx.agent_executions.updateMany({
          where: { id: executionId, status: "running", expires_at: { gt: new Date() } },
          data: { status: "succeeded", finished_at: new Date() },
        });
        if (!changed.count) throw DomainException.from(DomainErrors.AGENT_TIMEOUT);
        const runs: Prisma.InputJsonValue = exchange.runs.map((run) => ({ ...run }));
        const row = await tx.chat_exchanges.create({
          data: {
            session_id: execution.session_id,
            question: { text: exchange.question },
            answer: { text: exchange.answer },
            provider: exchange.provider,
            model: exchange.model,
            input_tokens: exchange.inputTokens,
            output_tokens: exchange.outputTokens,
            total_tokens: exchange.totalTokens,
            runs,
          },
        });
        await tx.agent_executions.update({
          where: { id: executionId },
          data: { exchange_id: row.id },
        });
        return exchangeDto(row);
      },
      { isolationLevel: "ReadCommitted" },
    );
  }
  async fail(executionId: string, code: string) {
    await prisma.agent_executions.updateMany({
      where: { id: executionId, status: "running" },
      data: { status: "failed", error_code: code, finished_at: new Date() },
    });
  }
  async find(user: string, session: string, requestId: string) {
    const where = {
      session_id: session,
      request_id: requestId,
      session: { user: { document_number: user } },
    };
    await prisma.agent_executions.updateMany({
      where: { ...where, status: "running", expires_at: { lte: new Date() } },
      data: {
        status: "failed",
        error_code: DomainErrors.AGENT_TIMEOUT.code,
        finished_at: new Date(),
      },
    });
    const row = await prisma.agent_executions.findFirst({ where, include });
    return row ? map(row) : null;
  }
}
