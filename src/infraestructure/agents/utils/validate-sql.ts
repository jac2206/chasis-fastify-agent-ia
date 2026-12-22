import { parse, toSql } from "pgsql-ast-parser";
import { DomainErrors } from "../../../domain/errors/domain-errors";
import { DomainException } from "../../../domain/exceptions/domain.exception";

const functions = new Set([
  "count",
  "sum",
  "avg",
  "min",
  "max",
  "round",
  "coalesce",
  "lower",
  "upper",
  "date_trunc",
]);
const types = new Set([
  "select",
  "table",
  "ref",
  "call",
  "binary",
  "unary",
  "integer",
  "numeric",
  "string",
  "boolean",
  "null",
  "list",
  "INNER JOIN",
  "LEFT JOIN",
  "RIGHT JOIN",
  "FULL JOIN",
]);
export function validateSql(sql: string): string {
  try {
    if (sql.length > 8000) throw new Error();
    const statements = parse(sql);
    const statement = statements[0];
    if (statements.length !== 1 || statement?.type !== "select") throw new Error();
    const allowed = new Set([
      "type",
      "columns",
      "from",
      "where",
      "groupBy",
      "orderBy",
      "limit",
      "distinct",
    ]);
    if (Object.keys(statement).some((key) => !allowed.has(key))) throw new Error();
    function visit(node: unknown, top = false): void {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const item of node) visit(item);
        return;
      }
      const value = node as Record<string, unknown>;
      if (
        typeof value.type === "string" &&
        (!types.has(value.type) || (value.type === "select" && !top))
      )
        throw new Error();
      if (value.type === "table") {
        const name = value.name as { schema?: string; name?: string };
        if (
          name.schema !== "agent_demo" ||
          !["customers", "transactions"].includes(name.name ?? "")
        )
          throw new Error();
      }
      if (value.type === "call") {
        const fn = value.function as { schema?: string; name?: string };
        if (fn.schema || !functions.has(fn.name ?? "")) throw new Error();
      }
      for (const child of Object.values(value)) visit(child);
    }
    visit(statement, true);
    return toSql.statement(statement);
  } catch {
    throw DomainException.from(DomainErrors.INVALID_AGENT_SQL);
  }
}
