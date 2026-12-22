import { describe, expect, it } from "vitest";
import { validateSql } from "../../../src/infraestructure/agents/utils/validate-sql";

describe("demo SQL validation", () => {
  it("allows joins and aggregates over the demo catalog", () => {
    expect(
      validateSql(
        "SELECT c.name, sum(t.amount) FROM agent_demo.customers c JOIN agent_demo.transactions t ON t.customer_id = c.id GROUP BY c.name",
      ),
    ).toContain("SELECT");
  });
  it.each([
    "DELETE FROM agent_demo.transactions",
    "SELECT * FROM test.users",
    "SELECT * FROM test.chat_sessions",
    "SELECT * FROM agent_demo.customers; SELECT * FROM test.users",
    "SELECT pg_sleep(100)",
    "SELECT * FROM pg_catalog.pg_authid",
    "SELECT * FROM (SELECT * FROM test.users) x",
    "WITH x AS (DELETE FROM agent_demo.transactions RETURNING *) SELECT * FROM x",
    "SELECT public.sum(amount) FROM agent_demo.transactions",
    "SELECT * FROM customers",
    "SELECT current_user",
  ])("rejects unsupported SQL: %s", (sql) => {
    expect(() => validateSql(sql)).toThrow();
  });
});
