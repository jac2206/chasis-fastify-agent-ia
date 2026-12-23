import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  chat_sessions: { updateMany: vi.fn() },
  agent_executions: {
    updateMany: vi.fn(),
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  agent_execution_usage: { upsert: vi.fn() },
  chat_exchanges: { create: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("../../../src/infraestructure/database/prisma", () => ({ prisma: fake }));

import { AgentExecutionPrismaRepository } from "../../../src/infraestructure/database/repositories/agent-execution-prisma.repository";

describe("execution reservation and fencing", () => {
  const repository = new AgentExecutionPrismaRepository();
  const date = new Date("2026-12-01T00:00:00Z");
  const row = {
    id: "execution",
    session_id: "session",
    request_id: "request",
    request_hash: "hash",
    question: { text: "Pregunta" },
    agent_id: "business-question",
    status: "running",
    error_code: null,
    exchange_id: null,
    started_at: date,
    finished_at: null,
    expires_at: date,
    usage: [],
    exchange: null,
  };
  beforeEach(() => {
    vi.resetAllMocks();
    fake.$transaction.mockImplementation(
      (callback: (tx: typeof fake) => Promise<unknown>) => callback(fake),
    );
    fake.chat_sessions.updateMany.mockResolvedValue({ count: 1 });
    fake.agent_executions.updateMany.mockResolvedValue({ count: 1 });
    fake.agent_executions.findUnique.mockResolvedValue(null);
    fake.agent_executions.findFirst.mockResolvedValue(null);
    fake.agent_executions.create.mockResolvedValue(row);
  });
  it("locks the owned session before deciding whether a request may start", async () => {
    expect(
      (
        await repository.acquire(
          "owner",
          "session",
          "request",
          "Pregunta",
          "business-question",
          1000,
        )
      ).acquired,
    ).toBe(true);
    expect(fake.chat_sessions.updateMany.mock.calls[0][0].where).toEqual({
      id: "session",
      user: { document_number: "owner" },
    });
    expect(fake.chat_sessions.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      fake.agent_executions.findUnique.mock.invocationCallOrder[0],
    );
    expect(fake.agent_executions.create.mock.calls[0][0].data).toMatchObject({
      session_id: "session",
      request_id: "request",
      agent_id: "business-question",
    });
  });
  it("rejects another user without creating an execution", async () => {
    fake.chat_sessions.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      repository.acquire(
        "other",
        "session",
        "request",
        "Pregunta",
        "business-question",
        1000,
      ),
    ).rejects.toMatchObject({ code: "CHAT_NOT_FOUND" });
    expect(fake.agent_executions.create).not.toHaveBeenCalled();
  });
  it("reuses a matching request and rejects a changed question under the same key", async () => {
    await repository.acquire(
      "owner",
      "session",
      "request",
      "Pregunta",
      "business-question",
      1000,
    );
    const hash = fake.agent_executions.create.mock.calls[0][0].data.request_hash;
    fake.agent_executions.findUnique.mockResolvedValue({ ...row, request_hash: hash });
    fake.agent_executions.create.mockClear();
    expect(
      (
        await repository.acquire(
          "owner",
          "session",
          "request",
          "Pregunta",
          "business-question",
          1000,
        )
      ).acquired,
    ).toBe(false);
    await expect(
      repository.acquire(
        "owner",
        "session",
        "request",
        "Otra pregunta",
        "business-question",
        1000,
      ),
    ).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    expect(fake.agent_executions.create).not.toHaveBeenCalled();
  });
  it("rejects a different active request and marks expired reservations before acquisition", async () => {
    fake.agent_executions.findFirst.mockResolvedValue({ id: "active" });
    await expect(
      repository.acquire(
        "owner",
        "session",
        "another",
        "Pregunta",
        "business-question",
        1000,
      ),
    ).rejects.toMatchObject({ code: "EXECUTION_IN_PROGRESS" });
    expect(fake.agent_executions.updateMany.mock.calls[0][0]).toMatchObject({
      where: {
        session_id: "session",
        status: "running",
        expires_at: { lte: expect.any(Date) },
      },
      data: { status: "failed", error_code: "AGENT_TIMEOUT" },
    });
    expect(fake.agent_executions.create).not.toHaveBeenCalled();
  });
  it("upserts one usage snapshot per invocation instead of duplicating its tokens", async () => {
    const usage = {
      role: "business-tools",
      provider: "gemini",
      model: "demo",
      inputTokens: 3,
      outputTokens: 2,
      totalTokens: 5,
    };
    await repository.recordUsage("execution", "invocation", usage);
    expect(fake.agent_execution_usage.upsert).toHaveBeenCalledWith({
      where: {
        execution_id_invocation_id: {
          execution_id: "execution",
          invocation_id: "invocation",
        },
      },
      create: { execution_id: "execution", invocation_id: "invocation", data: usage },
      update: { data: usage },
    });
  });
  it("does not insert a late exchange after its execution has expired or failed", async () => {
    fake.agent_executions.findFirst.mockResolvedValue({ session_id: "session" });
    fake.agent_executions.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      repository.succeed("owner", "execution", {
        question: "Pregunta",
        answer: "Respuesta",
        provider: "gemini",
        model: "demo",
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        runs: [],
      }),
    ).rejects.toMatchObject({ code: "AGENT_TIMEOUT" });
    expect(fake.chat_exchanges.create).not.toHaveBeenCalled();
  });
  it("queries execution status with session ownership and does not expose another actor's data", async () => {
    fake.agent_executions.findFirst.mockResolvedValue(null);
    expect(await repository.find("owner", "session", "request")).toBeNull();
    expect(fake.agent_executions.findFirst.mock.calls[0][0].where).toEqual({
      session_id: "session",
      request_id: "request",
      session: { user: { document_number: "owner" } },
    });
  });
  it("records a successful exchange and links it to the owned execution", async () => {
    fake.agent_executions.findFirst.mockResolvedValue({ session_id: "session" });
    const exchange = {
      question: "Pregunta",
      answer: "Respuesta",
      provider: "gemini",
      model: "demo",
      inputTokens: 3,
      outputTokens: 2,
      totalTokens: 5,
      runs: [],
    };
    fake.chat_exchanges.create.mockResolvedValue({
      id: "exchange",
      session_id: "session",
      question: { text: "Pregunta" },
      answer: { text: "Respuesta" },
      provider: "gemini",
      model: "demo",
      input_tokens: 3,
      output_tokens: 2,
      total_tokens: 5,
      runs: [],
      created_at: date,
    });
    const result = await repository.succeed("owner", "execution", exchange);
    expect(result).toMatchObject({
      id: "exchange",
      question: "Pregunta",
      answer: "Respuesta",
      totalTokens: 5,
    });
    expect(fake.agent_executions.update).toHaveBeenCalledWith({
      where: { id: "execution" },
      data: { exchange_id: "exchange" },
    });
    expect(fake.$transaction.mock.calls[0][1]).toEqual({
      isolationLevel: "ReadCommitted",
    });
  });
  it("marks only running executions as failed and retrieves usage totals", async () => {
    await repository.fail("execution", "AGENT_TIMEOUT");
    expect(fake.agent_executions.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "execution", status: "running" },
        data: expect.objectContaining({
          status: "failed",
          error_code: "AGENT_TIMEOUT",
        }),
      }),
    );
    fake.agent_executions.findFirst.mockResolvedValue({
      ...row,
      usage: [
        {
          data: {
            role: "one",
            provider: "gemini",
            model: "demo",
            inputTokens: 3,
            outputTokens: 2,
            totalTokens: 5,
          },
        },
        {
          data: {
            role: "two",
            provider: "gemini",
            model: "demo",
            inputTokens: 4,
            outputTokens: 1,
            totalTokens: 5,
          },
        },
      ],
    });
    await expect(repository.find("owner", "session", "request")).resolves.toMatchObject(
      { inputTokens: 7, outputTokens: 3, totalTokens: 10 },
    );
  });
});
