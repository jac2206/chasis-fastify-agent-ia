import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  $transaction: vi.fn(),
  $executeRawUnsafe: vi.fn(),
  $queryRawUnsafe: vi.fn(),
}));
vi.mock("../../../src/infraestructure/database/prisma", () => ({ prisma: fake }));

import { PostgresAgentSqlRepository } from "../../../src/infraestructure/database/repositories/agent-sql.repository";

describe("read-only agent SQL repository", () => {
  const repository = new PostgresAgentSqlRepository();
  beforeEach(() => {
    vi.resetAllMocks();
    fake.$transaction.mockImplementation(
      (callback: (tx: typeof fake) => Promise<unknown>) => callback(fake),
    );
    fake.$executeRawUnsafe.mockResolvedValue(0);
  });

  it("uses a read-only transaction with time and row limits and serializes bigint", async () => {
    fake.$queryRawUnsafe.mockResolvedValue([{ total: 42n }]);
    await expect(
      repository.execute("SELECT id FROM agent_demo.customers"),
    ).resolves.toEqual([{ total: "42" }]);
    expect(fake.$transaction.mock.calls[0][1]).toEqual({ timeout: 5000 });
    expect(fake.$executeRawUnsafe.mock.calls.map(([value]) => value)).toEqual([
      "SET TRANSACTION READ ONLY",
      "SET LOCAL statement_timeout = '3000ms'",
      "SET LOCAL search_path = pg_catalog",
    ]);
    expect(fake.$queryRawUnsafe.mock.calls[0][0]).toMatch(
      /^SELECT \* FROM \(SELECT .*agent_demo\.customers.*\) AS agent_result LIMIT 100$/i,
    );
  });

  it("rejects a write before opening a transaction", async () => {
    await expect(
      repository.execute("DELETE FROM agent_demo.customers"),
    ).rejects.toThrow();
    expect(fake.$transaction).not.toHaveBeenCalled();
  });

  it("maps database failures to a safe error without leaking details", async () => {
    fake.$queryRawUnsafe.mockRejectedValue(new Error("sensitive database detail"));
    await expect(
      repository.execute("SELECT id FROM agent_demo.customers"),
    ).rejects.toMatchObject({
      code: "AGENT_QUERY_FAILED",
      message: "The demo query could not be executed",
    });
  });
});
