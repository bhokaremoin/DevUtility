// How a task is laid out in the `tasks` table.

import type {SqlValue, Statement} from './database';
import type {Reminder, Status, Task} from './types';

export interface TaskRow {
  id: string;
  title: string;
  notes: string;
  list_id: string;
  day: string | null;
  start_minute: number | null;
  duration_minutes: number | null;
  reminder: string | null;
  is_important: number;
  status: Status;
  status_before_delete: Status | null;
  done_at: string | null;
  snoozed_until: string | null;
  series_id: string | null;
  occurrence_day: string | null;
  times_moved: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

/** Always writes the keys in one order, so that equal reminders are equal text. */
export function encodeReminder(reminder: Reminder): string | null {
  if (reminder === null) {
    return null;
  }
  return JSON.stringify(
    reminder.kind === 'beforeStart'
      ? {kind: reminder.kind, minutes: reminder.minutes}
      : {kind: reminder.kind, day: reminder.day, minute: reminder.minute},
  );
}

export function decodeReminder(text: string | null): Reminder {
  return text === null ? null : (JSON.parse(text) as Reminder);
}

export function taskFromRow(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    listId: row.list_id,
    day: row.day,
    startMinute: row.start_minute,
    durationMinutes: row.duration_minutes,
    reminder: decodeReminder(row.reminder),
    isImportant: row.is_important === 1,
    status: row.status,
    doneAt: row.done_at,
    snoozedUntil: row.snoozed_until,
    seriesId: row.series_id,
    occurrenceDay: row.occurrence_day,
    timesMoved: row.times_moved,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function insertTask(task: Task): Statement {
  const columns = {
    id: task.id,
    ...editableColumns(task),
    status: task.status,
    series_id: task.seriesId,
    occurrence_day: task.occurrenceDay,
    created_at: task.createdAt,
    updated_at: task.updatedAt,
  };
  const names = Object.keys(columns);
  return {
    sql: `INSERT INTO tasks (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
    params: Object.values(columns),
  };
}

/** Writes what an edit can change. Status and done time change through their own actions. */
export function saveTaskEdit(task: Task): Statement {
  return updateTaskColumns(task.id, {...editableColumns(task), updated_at: task.updatedAt});
}

export function updateTaskColumns(id: string, columns: Partial<TaskRow>): Statement {
  const names = Object.keys(columns);
  return {
    sql: `UPDATE tasks SET ${names.map(name => `${name} = ?`).join(', ')} WHERE id = ?`,
    params: [...(Object.values(columns) as SqlValue[]), id],
  };
}

function editableColumns(task: Task) {
  return {
    title: task.title,
    notes: task.notes,
    list_id: task.listId,
    day: task.day,
    start_minute: task.startMinute,
    duration_minutes: task.durationMinutes,
    reminder: encodeReminder(task.reminder),
    is_important: task.isImportant ? 1 : 0,
    snoozed_until: task.snoozedUntil,
    times_moved: task.timesMoved,
  };
}
