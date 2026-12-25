export type SqlValue = string | number | null;

export interface SqlExecutor {
  query<T = Record<string, SqlValue>>(sql: string, params?: SqlValue[]): Promise<T[]>;
}

/** The only view of SQLite the rest of the app has, so tests can run the same SQL on Node. */
export interface Database extends SqlExecutor {
  transaction(work: (tx: SqlExecutor) => Promise<void>): Promise<void>;
}
