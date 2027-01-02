// What the history records about a task, and how those records are written.

import type {Database, Statement} from './database';
import {createId, derivedId} from './ids';
import {encodeRule} from './seriesRows';
import {encodeReminder} from './taskRows';
import type {HistoryField, HistoryKind, RepeatRule, Schedule, Task} from './types';

export interface TaskChange {
  kind: HistoryKind;
  field: HistoryField | null;
  oldValue: string | null;
  newValue: string | null;
}

export interface ChangeOrigin {
  changedAt: string;
  deviceName: string;
  /** Done by the app itself, such as skipping a missed occurrence. */
  isAutomatic?: boolean;
}

export const statusChange = (kind: HistoryKind): TaskChange => ({kind, field: null, oldValue: null, newValue: null});

export const fieldChange = (field: HistoryField, oldValue: string | null, newValue: string | null): TaskChange => ({
  kind: 'changed',
  field,
  oldValue,
  newValue,
});

/** `null` stands for a task that does not repeat. */
export const repeatChange = (oldRule: RepeatRule | null, newRule: RepeatRule | null): TaskChange =>
  fieldChange('repeat', oldRule && encodeRule(oldRule), newRule && encodeRule(newRule));

const encodeSchedule = ({day, startMinute}: Schedule) => JSON.stringify({day, startMinute});

/** The fields a task holds itself. Its repeat rule is in its series. */
type TaskField = Exclude<HistoryField, 'repeat'>;

const FIELD_VALUES: Record<TaskField, (task: Task) => string | null> = {
  title: task => task.title,
  notes: task => task.notes,
  listId: task => task.listId,
  durationMinutes: task => (task.durationMinutes === null ? null : String(task.durationMinutes)),
  reminder: task => encodeReminder(task.reminder),
  isImportant: task => (task.isImportant ? '1' : '0'),
};

export function changesBetween(before: Task, after: Task): TaskChange[] {
  const changes: TaskChange[] = [];
  if (before.day !== after.day || before.startMinute !== after.startMinute) {
    changes.push({kind: 'moved', field: null, oldValue: encodeSchedule(before), newValue: encodeSchedule(after)});
  }
  for (const [field, valueOf] of Object.entries(FIELD_VALUES) as Array<[TaskField, (task: Task) => string | null]>) {
    if (valueOf(before) !== valueOf(after)) {
      changes.push(fieldChange(field, valueOf(before), valueOf(after)));
    }
  }
  return changes;
}

export function recordChange(taskId: string, change: TaskChange, origin: ChangeOrigin, id = createId()): Statement {
  return {
    sql: `INSERT INTO task_history
      (id, task_id, kind, field, old_value, new_value, changed_at, device_name, is_automatic, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [
      id,
      taskId,
      change.kind,
      change.field,
      change.oldValue,
      change.newValue,
      origin.changedAt,
      origin.deviceName,
      origin.isAutomatic ? 1 : 0,
      origin.changedAt,
      origin.changedAt,
    ],
  };
}

/**
 * Saves of one editing session share an entry per thing they change: it keeps the first old value,
 * takes each new one, and goes away if they end where they started. That holds only while it is the
 * last entry written for that thing. After another change the session starts a new entry, so that the
 * entries always lead from one value to the next. The id derived from the session marks the entry a
 * later save may merge into.
 */
export async function recordSessionChange(
  database: Database,
  taskId: string,
  change: TaskChange,
  origin: ChangeOrigin,
  editSessionId: string,
): Promise<Statement[]> {
  const sessionEntryId = derivedId('edit', taskId, editSessionId, change.field ?? change.kind);
  // By rowid, which is the order of writing: entries can share a timestamp.
  const [latest] = await database.query<{id: string; old_value: string | null}>(
    'SELECT id, old_value FROM task_history WHERE task_id = ? AND kind = ? AND field IS ? ORDER BY rowid DESC LIMIT 1',
    [taskId, change.kind, change.field],
  );

  if (latest?.id !== sessionEntryId) {
    // An entry the session can no longer merge into gives up the id to the new one.
    return [
      {sql: 'UPDATE task_history SET id = ? WHERE id = ?', params: [createId(), sessionEntryId]},
      recordChange(taskId, change, origin, sessionEntryId),
    ];
  }
  if (latest.old_value === change.newValue) {
    return [{sql: 'DELETE FROM task_history WHERE id = ?', params: [sessionEntryId]}];
  }
  return [
    {
      sql: 'UPDATE task_history SET new_value = ?, changed_at = ?, updated_at = ? WHERE id = ?',
      params: [change.newValue, origin.changedAt, origin.changedAt, sessionEntryId],
    },
  ];
}
