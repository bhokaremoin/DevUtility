import BetterSqlite3 from 'better-sqlite3';
import type {Database, SqlValue} from '../database';
import {prepareDatabase} from '../schema';

/** An in-memory, prepared database for Jest that behaves like the apps' own. */
export async function createTestDatabase(): Promise<Database> {
  const sqlite = new BetterSqlite3(':memory:');
  sqlite.pragma('foreign_keys = ON');

  const database: Database = {
    async query<Row>(sql: string, params: SqlValue[] = []) {
      return sqlite.prepare(sql).all(...params) as Row[];
    },
    async runBatch(statements) {
      sqlite.transaction(() => {
        for (const {sql, params} of statements) {
          sqlite.prepare(sql).run(...params);
        }
      })();
    },
  };

  await prepareDatabase(database);
  return database;
}
