import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  agent_executions: { count: vi.fn() },
  users: { findUnique: vi.fn() },
  chat_sessions: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    updateMany: vi.fn(),
    updateManyAndReturn: vi.fn(),
    deleteMany: vi.fn(),
  },
  chat_exchanges: { create: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("../../../src/infraestructure/database/prisma", () => ({ prisma: fake }));

import { ChatPrismaRepository } from "../../../src/infraestructure/database/repositories/chat-prisma.repository";

describe("ChatPrismaRepository", () => {
  const repository = new ChatPrismaRepository();
  const date = new Date("2026-12-01T00:00:00Z");
  const session = {
    id: "session",
    user_id: "owner-id",
    title: "Chat",
    created_at: date,
    updated_at: date,
  };
  beforeEach(() => {
    vi.resetAllMocks();
    fake.chat_sessions.updateMany.mockResolvedValue({ count: 1 });
    fake.agent_executions.count.mockResolvedValue(0);
    fake.$transaction.mockImplementation(
      (callback: (tx: typeof fake) => Promise<unknown>) => callback(fake),
    );
  });
  it("queries the session with an ownership filter and maps the Prisma row explicitly", async () => {
    fake.chat_sessions.findFirst.mockResolvedValue(session);
    expect(await repository.find("owner", "session")).toEqual({
      id: "session",
      title: "Chat",
      createdAt: date.toISOString(),
      updatedAt: date.toISOString(),
    });
    expect(fake.chat_sessions.findFirst).toHaveBeenCalledWith({
      where: { id: "session", user: { document_number: "owner" } },
    });
  });
  it("renames and deletes only sessions belonging to the actor", async () => {
    fake.chat_sessions.updateManyAndReturn.mockResolvedValue([]);
    fake.chat_sessions.deleteMany.mockResolvedValue({ count: 0 });
    expect(await repository.rename("owner", "foreign", "Name")).toBeNull();
    expect(await repository.remove("owner", "foreign")).toBe(false);
    expect(fake.chat_sessions.updateManyAndReturn.mock.calls[0][0].where).toEqual({
      id: "foreign",
      user: { document_number: "owner" },
    });
    expect(fake.chat_sessions.deleteMany.mock.calls[0][0].where).toEqual({
      id: "foreign",
      user: { document_number: "owner" },
    });
  });
  it("does not delete the session while a question is running", async () => {
    fake.agent_executions.count.mockResolvedValue(1);
    await expect(repository.remove("owner", "session")).rejects.toMatchObject({
      code: "EXECUTION_IN_PROGRESS",
    });
    expect(fake.chat_sessions.deleteMany).not.toHaveBeenCalled();
  });
  it("creates a session for the resolved owner and rejects unknown users", async () => {
    fake.users.findUnique
      .mockResolvedValueOnce({ id: "owner-id" })
      .mockResolvedValueOnce(null);
    fake.chat_sessions.create.mockResolvedValue(session);
    await expect(repository.create("owner", "Chat")).resolves.toMatchObject({
      id: "session",
      title: "Chat",
    });
    expect(fake.users.findUnique).toHaveBeenCalledWith({
      where: { document_number: "owner" },
      select: { id: true },
    });
    expect(fake.chat_sessions.create).toHaveBeenCalledWith({
      data: { user_id: "owner-id", title: "Chat" },
    });
    await expect(repository.create("unknown", null)).rejects.toMatchObject({
      code: "USER_NOT_FOUND",
    });
    expect(fake.chat_sessions.create).toHaveBeenCalledTimes(1);
  });
  it("lists only the owner's sessions in the configured order", async () => {
    fake.chat_sessions.findMany.mockResolvedValue([session]);
    await expect(repository.list("owner")).resolves.toEqual([
      {
        id: "session",
        title: "Chat",
        createdAt: date.toISOString(),
        updatedAt: date.toISOString(),
      },
    ]);
    expect(fake.chat_sessions.findMany).toHaveBeenCalledWith({
      where: { user: { document_number: "owner" } },
      orderBy: [{ updated_at: "desc" }, { id: "desc" }],
      take: 100,
    });
  });
  it("does not delete a session that is not owned by the actor", async () => {
    fake.chat_sessions.updateMany.mockResolvedValue({ count: 0 });
    await expect(repository.remove("other", "session")).resolves.toBe(false);
    expect(fake.agent_executions.count).not.toHaveBeenCalled();
    expect(fake.chat_sessions.deleteMany).not.toHaveBeenCalled();
  });
  it("loads only the owned session and returns its latest exchanges in chronological order", async () => {
    fake.chat_sessions.findFirst.mockResolvedValue(null);
    expect(await repository.history("owner", "foreign")).toBeNull();
    expect(fake.chat_sessions.findFirst.mock.calls[0][0]).toMatchObject({
      where: { id: "foreign", user: { document_number: "owner" } },
      select: {
        exchanges: { take: 100, orderBy: [{ created_at: "desc" }, { id: "desc" }] },
      },
    });
  });
  it("maps the newest-first ORM page back to chronological history", async () => {
    const row = {
      session_id: "session",
      question: { text: "Pregunta" },
      answer: { text: "Respuesta" },
      provider: "gemini",
      model: "demo",
      input_tokens: 1,
      output_tokens: 1,
      total_tokens: 2,
      runs: [],
    };
    fake.chat_sessions.findFirst.mockResolvedValue({
      exchanges: [
        { ...row, id: "newer", created_at: new Date("2026-12-02T00:00:00Z") },
        { ...row, id: "older", created_at: date },
      ],
    });
    expect(
      (await repository.history("owner", "session"))?.map((exchange) => exchange.id),
    ).toEqual(["older", "newer"]);
  });
});
