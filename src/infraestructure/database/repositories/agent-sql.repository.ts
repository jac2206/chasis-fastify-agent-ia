import { DomainException } from "../../../domain/exceptions/domain.exception";
import type { SqlQueryRepository } from "../../../domain/interfaces/services/business-agent.interface";
import { validateSql } from "../../agents/utils/validate-sql";
import { prisma } from "../prisma";
export class PostgresAgentSqlRepository implements SqlQueryRepository {
  async execute(sql: string): Promise<Record<string, unknown>[]> {
    const validated = validateSql(sql);
    try {
      return await prisma.$transaction(
        async (tx) => {
          await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
          await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '3000ms'");
          await tx.$executeRawUnsafe("SET LOCAL search_path = pg_catalog");
          // SQL structure is reconstructed from a restricted AST; no user SQL reaches this boundary directly.
          const rows = await tx.$queryRawUnsafe<Record<string, unknown>[]>(
            `SELECT * FROM (${validated}) AS agent_result LIMIT 100`,
          );
          return JSON.parse(
            JSON.stringify(rows, (_key, value: unknown) =>
              typeof value === "bigint" ? value.toString() : value,
            ),
          ) as Record<string, unknown>[];
        },
        { timeout: 5000 },
      );
    } catch {
      throw new DomainException(
        "AGENT_QUERY_FAILED",
        "The demo query could not be executed",
        422,
      );
    }
  }
}
