import { beforeEach, describe, expect, it, vi } from "vitest";
import type { z } from "zod";

const fake = vi.hoisted(() => ({ tool: vi.fn() }));
vi.mock("@strands-agents/sdk", () => ({ tool: fake.tool }));

import { buildExecuteSqlTool } from "../../../src/infraestructure/agents/tools/execute-sql.tool";
import { buildSearchKbTool } from "../../../src/infraestructure/agents/tools/search-kb.tools";

interface ToolDefinition<T> {
  name: string;
  inputSchema: z.ZodType;
  callback: (input: T) => Promise<string>;
}

describe("agent tools", () => {
  beforeEach(() => vi.resetAllMocks());

  it("validates SQL input and returns the repository rows", async () => {
    const execute = vi.fn().mockResolvedValue([{ total: 20 }]);
    buildExecuteSqlTool({ execute });
    const definition = fake.tool.mock.calls[0][0] as ToolDefinition<{ sql: string }>;
    expect(definition.name).toBe("execute_sql");
    expect(definition.inputSchema.safeParse({ sql: "" }).success).toBe(false);
    await expect(definition.callback({ sql: "SELECT 1" })).resolves.toBe(
      '{"rows":[{"total":20}]}',
    );
    expect(execute).toHaveBeenCalledWith("SELECT 1");
  });

  it("validates knowledge input and returns retrieved snippets", async () => {
    const search = vi.fn().mockResolvedValue([{ text: "Definición", score: null }]);
    buildSearchKbTool({ search });
    const definition = fake.tool.mock.calls[0][0] as ToolDefinition<{ query: string }>;
    expect(definition.name).toBe("search_kb");
    expect(definition.inputSchema.safeParse({ query: "" }).success).toBe(false);
    await expect(definition.callback({ query: "Categoría" })).resolves.toBe(
      '[{"text":"Definición","score":null}]',
    );
    expect(search).toHaveBeenCalledWith("Categoría");
  });
});
