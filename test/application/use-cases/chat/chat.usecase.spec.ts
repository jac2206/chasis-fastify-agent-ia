import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatUseCase } from "../../../../src/application/use-cases/chat/chat.usecase";
import { DomainErrors } from "../../../../src/domain/errors/domain-errors";
import { DomainException } from "../../../../src/domain/exceptions/domain.exception";
import type { AgentRunContext } from "../../../../src/domain/interfaces/agents/agent.interface";

const usage = {
  role: "business-tools",
  provider: "gemini",
  model: "demo",
  inputTokens: 12,
  outputTokens: 4,
  totalTokens: 16,
};
const output = {
  answer: "Respuesta",
  provider: "gemini",
  model: "demo",
  inputTokens: 12,
  outputTokens: 4,
  totalTokens: 16,
  runs: [usage],
};
const exchange = { id: "exchange", createdAt: "now", question: "Pregunta", ...output };
const execution = {
  id: "execution",
  requestId: "request",
  sessionId: "session",
  agentId: "business-question",
  status: "running" as const,
  errorCode: null,
  startedAt: "now",
  finishedAt: null,
  usage: [],
  exchange: null,
};
function setup() {
  const chats = {
    create: vi.fn(),
    find: vi.fn(),
    rename: vi.fn(),
    remove: vi.fn(),
    list: vi.fn(),
    history: vi.fn().mockResolvedValue([]),
  };
  const process = { execute: vi.fn().mockResolvedValue(output) };
  const executions = {
    acquire: vi.fn().mockResolvedValue({ execution, acquired: true }),
    recordUsage: vi.fn().mockResolvedValue(undefined),
    succeed: vi.fn().mockResolvedValue(exchange),
    fail: vi.fn().mockResolvedValue(undefined),
    find: vi.fn(),
  };
  const config = {
    model: vi.fn(),
    defaultAgentId: () => "business-question",
    executionTimeoutMs: () => 20,
  };
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  return {
    chats,
    process,
    executions,
    case: new ChatUseCase(chats, process, executions, config, logger),
  };
}
describe("chat execution lifecycle", () => {
  afterEach(() => vi.useRealTimers());
  it("creates and lists sessions for the authenticated owner", async () => {
    const s = setup();
    const session = {
      id: "session",
      title: "Nuevo",
      createdAt: "now",
      updatedAt: "now",
    };
    s.chats.create.mockResolvedValue(session);
    s.chats.list.mockResolvedValue([session]);
    await expect(s.case.create("owner", "Nuevo")).resolves.toEqual(session);
    await expect(s.case.list("owner")).resolves.toEqual([session]);
    expect(s.chats.create).toHaveBeenCalledWith("owner", "Nuevo");
    expect(s.chats.list).toHaveBeenCalledWith("owner");
  });
  it("treats missing or foreign sessions as not found for each operation", async () => {
    const s = setup();
    s.chats.find.mockResolvedValue(null);
    s.chats.rename.mockResolvedValue(null);
    s.chats.remove.mockResolvedValue(false);
    s.chats.history.mockResolvedValue(null);
    await expect(s.case.find("owner", "foreign")).rejects.toMatchObject({
      code: "CHAT_NOT_FOUND",
    });
    await expect(s.case.rename("owner", "foreign", "Nombre")).rejects.toMatchObject({
      code: "CHAT_NOT_FOUND",
    });
    await expect(s.case.remove("owner", "foreign")).rejects.toMatchObject({
      code: "CHAT_NOT_FOUND",
    });
    await expect(s.case.history("owner", "foreign")).rejects.toMatchObject({
      code: "CHAT_NOT_FOUND",
    });
    expect(s.chats.find).toHaveBeenCalledWith("owner", "foreign");
    expect(s.chats.rename).toHaveBeenCalledWith("owner", "foreign", "Nombre");
    expect(s.chats.remove).toHaveBeenCalledWith("owner", "foreign");
    expect(s.chats.history).toHaveBeenCalledWith("owner", "foreign");
  });
  it("rejects inaccessible sessions before reading history or invoking a model", async () => {
    const s = setup();
    s.executions.acquire.mockRejectedValue(
      DomainException.from(DomainErrors.CHAT_NOT_FOUND),
    );
    await expect(s.case.send("owner", "other", "Pregunta")).rejects.toMatchObject({
      code: "CHAT_NOT_FOUND",
    });
    expect(s.process.execute).not.toHaveBeenCalled();
    expect(s.chats.history).not.toHaveBeenCalled();
  });
  it("acquires the turn, persists usage and completes with request identifiers", async () => {
    const s = setup(),
      progress = vi.fn();
    s.process.execute.mockImplementation(
      async (_question, _history, context: AgentRunContext) => {
        await context.onUsage?.("invocation", usage);
        context.onProgress?.({ type: "thinking", message: "Pensando..." });
        return output;
      },
    );
    const result = await s.case.send("owner", "session", "Pregunta", undefined, {
      requestId: "request",
      onProgress: progress,
    });
    expect(result).toMatchObject({
      executionId: "execution",
      requestId: "request",
      totalTokens: 16,
    });
    expect(s.executions.acquire.mock.invocationCallOrder[0]).toBeLessThan(
      s.chats.history.mock.invocationCallOrder[0],
    );
    expect(s.executions.recordUsage).toHaveBeenCalledWith(
      "execution",
      "invocation",
      usage,
    );
    expect(s.executions.succeed).toHaveBeenCalledWith("owner", "execution", {
      question: "Pregunta",
      ...output,
    });
    expect(progress).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "thinking",
        executionId: "execution",
        requestId: "request",
      }),
    );
  });
  it("replays a successful request without generating again", async () => {
    const s = setup();
    s.executions.acquire.mockResolvedValue({
      execution: { ...execution, status: "succeeded", exchange },
      acquired: false,
    });
    await expect(
      s.case.send("owner", "session", "Pregunta", undefined, { requestId: "request" }),
    ).resolves.toMatchObject({ id: "exchange" });
    expect(s.process.execute).not.toHaveBeenCalled();
    expect(s.chats.history).not.toHaveBeenCalled();
  });
  it("returns conflict for an active duplicate", async () => {
    const s = setup();
    s.executions.acquire.mockResolvedValue({ execution, acquired: false });
    await expect(s.case.send("owner", "session", "Pregunta")).rejects.toMatchObject({
      code: "EXECUTION_IN_PROGRESS",
      statusCode: 409,
    });
    expect(s.process.execute).not.toHaveBeenCalled();
  });
  it("does not regenerate a previously failed request", async () => {
    const s = setup();
    s.executions.acquire.mockResolvedValue({
      execution: { ...execution, status: "failed" },
      acquired: false,
    });
    await expect(s.case.send("owner", "session", "Pregunta")).rejects.toMatchObject({
      code: "EXECUTION_FAILED",
    });
    expect(s.process.execute).not.toHaveBeenCalled();
  });
  it("keeps reported token usage when output guardrails fail", async () => {
    const s = setup();
    s.process.execute.mockImplementation(
      async (_question, _history, context: AgentRunContext) => {
        await context.onUsage?.("invocation", usage);
        throw DomainException.from(DomainErrors.AGENT_OUTPUT_BLOCKED);
      },
    );
    await expect(s.case.send("owner", "session", "Pregunta")).rejects.toMatchObject({
      code: "AGENT_OUTPUT_BLOCKED",
    });
    expect(s.executions.recordUsage).toHaveBeenCalledWith(
      "execution",
      "invocation",
      usage,
    );
    expect(s.executions.fail).toHaveBeenCalledWith("execution", "AGENT_OUTPUT_BLOCKED");
    expect(s.executions.succeed).not.toHaveBeenCalled();
  });
  it("aborts timed-out generation and records a failed attempt", async () => {
    vi.useFakeTimers();
    const s = setup();
    let signal: AbortSignal | undefined;
    s.process.execute.mockImplementation(
      (_question, _history, context: AgentRunContext) => {
        signal = context.signal;
        return new Promise(() => {});
      },
    );
    const result = expect(
      s.case.send("owner", "session", "Pregunta"),
    ).rejects.toMatchObject({ code: "AGENT_TIMEOUT" });
    await vi.advanceTimersByTimeAsync(30);
    await result;
    expect(signal?.aborted).toBe(true);
    expect(s.executions.fail).toHaveBeenCalledWith("execution", "AGENT_TIMEOUT");
  });
  it("retains usage if the exchange transaction fails", async () => {
    const s = setup();
    s.executions.succeed.mockRejectedValue(new Error("database unavailable"));
    await expect(s.case.send("owner", "session", "Pregunta")).rejects.toMatchObject({
      code: "AGENT_UNAVAILABLE",
    });
    expect(s.executions.recordUsage).toHaveBeenCalledWith(
      "execution",
      "result:0",
      usage,
    );
    expect(s.executions.fail).toHaveBeenCalled();
  });
  it("does not return execution status for another user", async () => {
    const s = setup();
    s.executions.find.mockResolvedValue(null);
    await expect(s.case.execution("owner", "other", "request")).rejects.toMatchObject({
      code: "EXECUTION_NOT_FOUND",
    });
  });
});
