export type SqlValue = string | number | null;

export interface Statement {
  sql: string;
  params: SqlValue[];
}

/**
 * The storage each platform provides. There are no open transactions on purpose: a batch applies
 * fully or not at all, so an app that is ended mid-change cannot leave half of one behind.
 */
export interface Database {
  query<Row>(sql: string, params?: SqlValue[]): Promise<Row[]>;
  runBatch(statements: Statement[]): Promise<void>;
}
