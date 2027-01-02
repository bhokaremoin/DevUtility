import type {Database} from './core/database';
import {NewerDatabaseError, prepareDatabase} from './core/schema';

const preparations = new WeakMap<Database, Promise<void>>();

/** Two roots or a remount share one preparation, as two running at once would both create the tables. */
export function prepareOnce(database: Database): Promise<void> {
  const startedPreparation = preparations.get(database);
  if (startedPreparation) {
    return startedPreparation;
  }
  const preparation = prepareDatabase(database).catch(error => {
    preparations.delete(database);
    throw error instanceof NewerDatabaseError
      ? new Error('This todo list was made by a newer version of DevUtility.')
      : error;
  });
  preparations.set(database, preparation);
  return preparation;
}
