import { open } from '@op-engineering/op-sqlite';
import type { Database, SqlExecutor, SqlValue } from './database';

export function openDatabase(): Database {
  const db = open({ name: 'nocturne.sqlite' });
  db.executeSync('PRAGMA journal_mode = WAL');
  db.executeSync('PRAGMA foreign_keys = ON');

  const wrap =
    (execute: typeof db.execute): SqlExecutor['query'] =>
    async <T>(sql: string, params: SqlValue[] = []) =>
      (await execute(sql, params)).rows as T[];

  return {
    query: wrap(db.execute),
    transaction: work => db.transaction(tx => work({ query: wrap(tx.execute) })),
  };
}
