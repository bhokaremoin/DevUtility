// Every read of tasks, lists and history. Rows marked with `deleted_at` are gone and never returned.

import type {Database, SqlValue} from './database';
import {addDays} from './days';
import {occurrenceDays} from './repeatRules';
import {reminderOn} from './seriesReminder';
import {seriesFromRow, SeriesRow} from './seriesRows';
import {taskFromRow, TaskRow} from './taskRows';
import type {HistoryEntry, PreviewOccurrence, RepeatingTask, Task, TaskList, TaskSeries} from './types';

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

export async function getAllSeries(database: Database): Promise<TaskSeries[]> {
  const rows = await database.query<SeriesRow>('SELECT * FROM task_series WHERE deleted_at IS NULL ORDER BY first_day, id');
  return rows.map(seriesFromRow);
}

export async function getRepeatingTask(
  database: Database,
  occurrence: Pick<Task, 'seriesId' | 'occurrenceDay'>,
  today: string,
): Promise<RepeatingTask | null> {
  return findRepeatingTask(await getAllSeries(database), occurrence, today);
}

/**
 * The repeat an occurrence belongs to, or `null` once no part of it reaches both today and that
 * occurrence. What is left of an ended repeat are ordinary tasks, even though they still name their series.
 */
export function findRepeatingTask(
  allSeries: TaskSeries[],
  {seriesId, occurrenceDay}: Pick<Task, 'seriesId' | 'occurrenceDay'>,
  today: string,
): RepeatingTask | null {
  const current = allSeries.find(series => series.id === seriesId);
  if (!current || occurrenceDay === null) {
    return null;
  }
  const parts = allSeries.filter(series => series.originalSeriesId === current.originalSeriesId);
  // A part can hold no days at all: one whose first day was moved past its last.
  const isRunning = parts.some(
    ({firstDay, lastDay}) =>
      lastDay === null || (lastDay >= firstDay && lastDay >= today && lastDay >= occurrenceDay),
  );
  return isRunning ? {current, parts} : null;
}

/** Whether a change has to ask "Only this one" or "This and future ones". */
export async function isStillRepeating(
  database: Database,
  task: Pick<Task, 'seriesId' | 'occurrenceDay'>,
  today: string,
): Promise<boolean> {
  return (await getRepeatingTask(database, task, today)) !== null;
}

/** Days after today on which a repeating task will come, unless it has a task for that day already. */
export async function previewsBetween(
  database: Database,
  firstDay: string,
  lastDay: string,
  today: string,
): Promise<PreviewOccurrence[]> {
  // Of any state: an occurrence that was deleted or removed for good does not come back as a preview.
  const takenDays = await database.query<{original_series_id: string; occurrence_day: string}>(
    `SELECT task_series.original_series_id, tasks.occurrence_day
      FROM tasks JOIN task_series ON task_series.id = tasks.series_id
      WHERE tasks.occurrence_day BETWEEN ? AND ?`,
    [firstDay, lastDay],
  );
  const taken = new Set(takenDays.map(each => `${each.original_series_id} ${each.occurrence_day}`));
  const from = firstDay > today ? firstDay : addDays(today, 1);

  const previews = (await getAllSeries(database)).flatMap(series => {
    const to = series.lastDay !== null && series.lastDay < lastDay ? series.lastDay : lastDay;
    return occurrenceDays(series.repeatRule, series.firstDay, from, to)
      .filter(day => !taken.has(`${series.originalSeriesId} ${day}`))
      .map(day => ({
        seriesId: series.id,
        day,
        title: series.title,
        listId: series.listId,
        startMinute: series.startMinute,
        durationMinutes: series.durationMinutes,
        reminder: reminderOn(day, series.reminder),
      }));
  });
  // Tasks without a start time come first in their day, as in the other reads.
  return previews.sort(
    (one, other) => one.day.localeCompare(other.day) || (one.startMinute ?? -1) - (other.startMinute ?? -1),
  );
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
