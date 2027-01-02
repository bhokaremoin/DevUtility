import type {Database} from './database';

const lastWrites = new WeakMap<Database, Promise<unknown>>();

/**
 * Runs the writes to one database one at a time. Each action reads the old values before it writes
 * the change, so a second action must not read until the first has written. The queue belongs to the
 * database, not to an actions object, so that task and list actions wait for each other.
 * A queued write must not queue another one: it would wait for itself.
 */
export function queueWrite<Result>(database: Database, write: () => Promise<Result>): Promise<Result> {
  const result = (lastWrites.get(database) ?? Promise.resolve()).then(write);
  // A refused action is its caller's to report; the ones behind it still run.
  lastWrites.set(
    database,
    result.catch(() => undefined),
  );
  return result;
}
