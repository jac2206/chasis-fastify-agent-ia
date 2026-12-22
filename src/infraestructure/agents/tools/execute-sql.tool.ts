import { tool } from "@strands-agents/sdk";
import { z } from "zod";
import type { SqlQueryRepository } from "../../../domain/interfaces/services/business-agent.interface";
export function buildExecuteSqlTool(repository: SqlQueryRepository) {
  return tool({
    name: "execute_sql",
    description:
      "Ejecuta un SELECT de solo lectura en PostgreSQL sobre agent_demo.customers y agent_demo.transactions. Devuelve como máximo 100 filas de datos sintéticos.",
    inputSchema: z.object({ sql: z.string().min(1).max(8000) }),
    callback: async ({ sql }) =>
      JSON.stringify({ rows: await repository.execute(sql) }),
  });
}
