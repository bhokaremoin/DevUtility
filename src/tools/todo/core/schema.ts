import type {Database, Statement} from './database';
import {derivedId} from './ids';

const SYNCED_ROW_COLUMNS = `
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT`;

const STARTING_LISTS = [
  {key: 'work', name: 'Work', color: '#8CC4EE'},
  {key: 'personal', name: 'Personal', color: '#F0B58A'},
];

const schemaStatement = (sql: string): Statement => ({sql, params: []});

function createTables(): Statement[] {
  return [
    schemaStatement(`CREATE TABLE lists (${SYNCED_ROW_COLUMNS},
      name TEXT NOT NULL,
      color TEXT NOT NULL,
      position INTEGER NOT NULL
    )`),
    schemaStatement(`CREATE TABLE task_series (${SYNCED_ROW_COLUMNS},
      original_series_id TEXT NOT NULL REFERENCES task_series (id),
      repeat_rule TEXT NOT NULL,
      title TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      list_id TEXT NOT NULL REFERENCES lists (id),
      start_minute INTEGER,
      duration_minutes INTEGER,
      reminder TEXT,
      is_important INTEGER NOT NULL DEFAULT 0,
      first_day TEXT NOT NULL,
      last_day TEXT
    )`),
    schemaStatement(`CREATE TABLE tasks (${SYNCED_ROW_COLUMNS},
      title TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      list_id TEXT NOT NULL REFERENCES lists (id),
      day TEXT,
      start_minute INTEGER,
      duration_minutes INTEGER,
      reminder TEXT,
      is_important INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'open',
      status_before_delete TEXT,
      done_at TEXT,
      snoozed_until TEXT,
      series_id TEXT REFERENCES task_series (id),
      occurrence_day TEXT,
      times_moved INTEGER NOT NULL DEFAULT 0,
      CHECK (status IN ('open', 'done', 'skipped', 'deleted')),
      CHECK (start_minute IS NULL OR (start_minute BETWEEN 0 AND 1439 AND day IS NOT NULL)),
      CHECK (duration_minutes IS NULL OR (duration_minutes > 0 AND start_minute IS NOT NULL))
    )`),
    schemaStatement(`CREATE TABLE task_history (${SYNCED_ROW_COLUMNS},
      task_id TEXT NOT NULL REFERENCES tasks (id),
      kind TEXT NOT NULL,
      field TEXT,
      old_value TEXT,
      new_value TEXT,
      changed_at TEXT NOT NULL,
      device_name TEXT NOT NULL,
      is_automatic INTEGER NOT NULL DEFAULT 0
    )`),
    schemaStatement('CREATE INDEX tasks_day ON tasks (day)'),
    schemaStatement('CREATE INDEX tasks_status ON tasks (status)'),
    schemaStatement('CREATE INDEX tasks_series_occurrence_day ON tasks (series_id, occurrence_day)'),
    schemaStatement('CREATE INDEX task_history_task_changed_at ON task_history (task_id, changed_at)'),
  ];
}

function insertStartingLists(): Statement[] {
  const now = new Date().toISOString();
  return STARTING_LISTS.map((list, position) => ({
    sql: 'INSERT INTO lists (id, name, color, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
    params: [derivedId('list', list.key), list.name, list.color, position, now, now],
  }));
}

// Append only: an installed app runs the steps after its stored version, each exactly once.
const MIGRATIONS: Array<() => Statement[]> = [() => [...createTables(), ...insertStartingLists()]];

/** A newer app may have changed the tables in ways this one would damage. */
export class NewerDatabaseError extends Error {
  constructor() {
    super('The database was made by a newer version of the app.');
  }
}

export async function prepareDatabase(database: Database): Promise<void> {
  const [{user_version: storedVersion}] = await database.query<{user_version: number}>('PRAGMA user_version');
  if (storedVersion > MIGRATIONS.length) {
    throw new NewerDatabaseError();
  }

  for (let version = storedVersion; version < MIGRATIONS.length; version++) {
    await database.runBatch([...MIGRATIONS[version](), schemaStatement(`PRAGMA user_version = ${version + 1}`)]);
  }
}
