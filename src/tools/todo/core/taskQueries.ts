// Every read of tasks, lists and history. Rows marked with `deleted_at` are gone and never returned.

import type {Database, SqlValue} from './database';
import {taskFromRow, TaskRow} from './taskRows';
import type {HistoryEntry, Task, TaskList} from './types';

interface HistoryRow {
  id: string;
  task_id: string;
  kind: HistoryEntry['kind'];
  field: HistoryEntry['field'];
  old_value: string | null;
  new_value: string | null;
  changed_at: string;
  device_name: string;
  is_automatic: number;
}

/** Skipped and deleted tasks are not part of any day. */
const PLANNED_STATUSES = "status IN ('open', 'done')";

async function selectTasks(database: Database, clauses: string, params: SqlValue[] = []): Promise<Task[]> {
  const rows = await database.query<TaskRow>(`SELECT * FROM tasks WHERE deleted_at IS NULL AND ${clauses}`, params);
  return rows.map(taskFromRow);
}

export async function getTask(database: Database, id: string): Promise<Task | null> {
  const [task] = await selectTasks(database, 'id = ?', [id]);
  return task ?? null;
}

export function getTasksBetween(database: Database, firstDay: string, lastDay: string): Promise<Task[]> {
  return selectTasks(database, `${PLANNED_STATUSES} AND day BETWEEN ? AND ? ORDER BY day, start_minute, created_at`, [
    firstDay,
    lastDay,
  ]);
}

export function getOverdue(database: Database, today: string): Promise<Task[]> {
  return selectTasks(database, "status = 'open' AND day < ? ORDER BY day, start_minute, created_at", [today]);
}

export function getUndated(database: Database): Promise<Task[]> {
  return selectTasks(database, `${PLANNED_STATUSES} AND day IS NULL ORDER BY created_at, rowid`);
}

/** Done tasks whose title or notes contain `text`, the latest done first. */
export async function searchCompleted(database: Database, text: string): Promise<Task[]> {
  const doneTasks = await selectTasks(database, "status = 'done' ORDER BY done_at DESC");
  // Matched here because SQLite's LIKE ignores case for English letters only, and reads % and _ as wildcards.
  const wanted = text.toLocaleLowerCase();
  return doneTasks.filter(task => [task.title, task.notes].some(each => each.toLocaleLowerCase().includes(wanted)));
}

export function getDeleted(database: Database): Promise<Task[]> {
  return selectTasks(database, "status = 'deleted' ORDER BY updated_at DESC");
}

/** Newest first. */
export async function getHistory(database: Database, taskId: string): Promise<HistoryEntry[]> {
  const rows = await database.query<HistoryRow>(
    'SELECT * FROM task_history WHERE task_id = ? AND deleted_at IS NULL ORDER BY changed_at DESC, rowid DESC',
    [taskId],
  );
  return rows.map(row => ({
    id: row.id,
    taskId: row.task_id,
    kind: row.kind,
    field: row.field,
    oldValue: row.old_value,
    newValue: row.new_value,
    changedAt: row.changed_at,
    deviceName: row.device_name,
    isAutomatic: row.is_automatic === 1,
  }));
}

export function getLists(database: Database): Promise<TaskList[]> {
  return database.query<TaskList>('SELECT id, name, color, position FROM lists WHERE deleted_at IS NULL ORDER BY position');
}

/** For naming lists in history entries written before a list was deleted. */
export function getListsIncludingDeleted(database: Database): Promise<TaskList[]> {
  return database.query<TaskList>('SELECT id, name, color, position FROM lists ORDER BY position');
}
