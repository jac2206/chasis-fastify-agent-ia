export interface SqlQueryRepository {
  execute(sql: string): Promise<Record<string, unknown>[]>;
}
