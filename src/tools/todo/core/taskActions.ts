// Every change to a task goes through here, and is written together with its history.

import type {Database, Statement} from './database';
import {minuteOfDay, toDay} from './days';
import {createId} from './ids';
import {changesBetween, recordChange, recordSessionChange, statusChange} from './taskHistory';
import {encodeReminder, insertTask, saveTaskEdit, taskFromRow, TaskRow, updateTaskColumns} from './taskRows';
import type {Clock, HistoryKind, Status, Task} from './types';
import {queueWrite} from './writeQueue';

export type TaskFields = Pick<
  Task,
  'title' | 'notes' | 'listId' | 'day' | 'startMinute' | 'durationMinutes' | 'reminder' | 'isImportant'
>;

interface StatusTransition {
  from: Status[];
  kind: HistoryKind;
  columns: (row: TaskRow, now: string) => Partial<TaskRow>;
}

const COMPLETE: StatusTransition = {
  from: ['open', 'skipped'],
  kind: 'completed',
  columns: (_row, now) => ({status: 'done', done_at: now, snoozed_until: null}),
};

const REOPEN: StatusTransition = {
  from: ['done', 'skipped'],
  kind: 'reopened',
  columns: () => ({status: 'open', done_at: null}),
};

const REMOVE: StatusTransition = {
  from: ['open', 'done', 'skipped'],
  kind: 'deleted',
  columns: row => ({status: 'deleted', status_before_delete: row.status, snoozed_until: null}),
};

const RESTORE: StatusTransition = {
  from: ['deleted'],
  kind: 'restored',
  columns: row => ({status: row.status_before_delete ?? 'open', status_before_delete: null}),
};

/** An action that does not fit the task's status, such as a second click on Done, does nothing. */
export class TaskActions {
  constructor(
    private readonly database: Database,
    private readonly clock: Clock,
    private readonly deviceName: string,
  ) {}

  create(fields: Partial<TaskFields> & {title: string; listId: string}): Promise<Task> {
    return queueWrite(this.database, async () => {
      const origin = this.changeOrigin();
      const task = validated({
        id: createId(),
        notes: '',
        day: null,
        startMinute: null,
        durationMinutes: null,
        reminder: null,
        isImportant: false,
        ...fields,
        status: 'open',
        doneAt: null,
        snoozedUntil: null,
        seriesId: null,
        occurrenceDay: null,
        timesMoved: 0,
        createdAt: origin.changedAt,
        updatedAt: origin.changedAt,
      });

      await this.database.runBatch([insertTask(task), recordChange(task.id, statusChange('created'), origin)]);
      return task;
    });
  }

  /** Saves with the same `editSessionId` share their history entries, for text saved while typing. */
  update(id: string, changes: Partial<TaskFields>, editSessionId?: string): Promise<Task> {
    return queueWrite(this.database, async () => {
      const before = taskFromRow(await this.readRow(id));
      const {task, statements} = await this.planEdit(before, changes, editSessionId);

      if (statements.length > 0) {
        await this.database.runBatch(statements);
      }
      return task;
    });
  }

  /** Keeps a start time that is still ahead today, and drops one that has passed. */
  moveToToday(ids: string[]): Promise<void> {
    return queueWrite(this.database, async () => {
      const now = this.clock.now();
      const today = toDay(now);
      const statements: Statement[] = [];

      for (const id of ids) {
        const before = taskFromRow(await this.readRow(id));
        if (before.day === today) {
          continue;
        }
        const isStartAhead = before.startMinute !== null && before.startMinute > minuteOfDay(now);
        const edit = await this.planEdit(before, {day: today, startMinute: isStartAhead ? before.startMinute : null});
        statements.push(...edit.statements);
      }

      await this.database.runBatch(statements);
    });
  }

  complete(id: string): Promise<void> {
    return this.changeStatus(id, COMPLETE);
  }

  reopen(id: string): Promise<void> {
    return this.changeStatus(id, REOPEN);
  }

  remove(id: string): Promise<void> {
    return this.changeStatus(id, REMOVE);
  }

  restore(id: string): Promise<void> {
    return this.changeStatus(id, RESTORE);
  }

  /** "Remove for good": only an empty marker stays, so that sync cannot bring the task back. */
  purge(id: string): Promise<void> {
    return queueWrite(this.database, async () => {
      const row = await this.readRow(id);
      if (row.status !== 'deleted') {
        return;
      }
      const now = this.clock.now().toISOString();

      await this.database.runBatch([
        updateTaskColumns(id, {title: '', notes: '', reminder: null, updated_at: now, deleted_at: now}),
        {sql: 'DELETE FROM task_history WHERE task_id = ?', params: [id]},
      ]);
    });
  }

  /** Rings again later. The history does not record it: the task itself has not changed. */
  snooze(id: string, minutes: number): Promise<void> {
    return queueWrite(this.database, async () => {
      const row = await this.readRow(id);
      if (row.status !== 'open') {
        return;
      }
      const now = this.clock.now();
      const snoozedUntil = new Date(now.getTime() + minutes * 60_000).toISOString();

      await this.database.runBatch([updateTaskColumns(id, {snoozed_until: snoozedUntil, updated_at: now.toISOString()})]);
    });
  }

  private changeStatus(id: string, transition: StatusTransition): Promise<void> {
    return queueWrite(this.database, async () => {
      const row = await this.readRow(id);
      if (!transition.from.includes(row.status)) {
        return;
      }
      const origin = this.changeOrigin();

      await this.database.runBatch([
        updateTaskColumns(id, {...transition.columns(row, origin.changedAt), updated_at: origin.changedAt}),
        recordChange(id, statusChange(transition.kind), origin),
      ]);
    });
  }

  private async planEdit(
    before: Task,
    changes: Partial<TaskFields>,
    editSessionId?: string,
  ): Promise<{task: Task; statements: Statement[]}> {
    const origin = this.changeOrigin();
    const edited = validated(applyChanges(before, changes));
    const history = changesBetween(before, edited);

    if (history.length === 0) {
      return {task: before, statements: []};
    }

    const isRescheduled = history.some(change => change.kind === 'moved');
    const isReminderChanged = encodeReminder(before.reminder) !== encodeReminder(edited.reminder);
    const task: Task = {
      ...edited,
      snoozedUntil: isRescheduled || isReminderChanged ? null : before.snoozedUntil,
      timesMoved: before.day !== null && before.day !== edited.day ? before.timesMoved + 1 : before.timesMoved,
      updatedAt: origin.changedAt,
    };

    const statements = [saveTaskEdit(task)];
    for (const change of history) {
      if (editSessionId === undefined) {
        statements.push(recordChange(task.id, change, origin));
      } else {
        statements.push(...(await recordSessionChange(this.database, task.id, change, origin, editSessionId)));
      }
    }
    return {task, statements};
  }

  private async readRow(id: string): Promise<TaskRow> {
    const [row] = await this.database.query<TaskRow>('SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL', [id]);
    if (!row) {
      throw new Error('That task no longer exists.');
    }
    return row;
  }

  private changeOrigin() {
    return {changedAt: this.clock.now().toISOString(), deviceName: this.deviceName};
  }
}

/** Also clears what the change leaves without the day or start time it depends on. */
function applyChanges(before: Task, changes: Partial<TaskFields>): Task {
  const given = Object.fromEntries(
    Object.entries(changes).filter(([, value]) => value !== undefined),
  ) as Partial<TaskFields>;
  const task = {...before, ...given};

  if (given.day === null && given.startMinute === undefined) {
    task.startMinute = null;
  }
  if (task.startMinute === null) {
    if (given.durationMinutes === undefined) {
      task.durationMinutes = null;
    }
    if (given.reminder === undefined && task.reminder?.kind === 'beforeStart') {
      task.reminder = null;
    }
  }
  return task;
}

/** The task as it is to be stored, or an error whose message the screen shows. */
function validated(task: Task): Task {
  const title = task.title.trim();
  if (title === '') {
    throw new Error('A task needs a title.');
  }
  if (task.startMinute !== null && task.day === null) {
    throw new Error('Set a day first.');
  }
  const needsStartTime = task.durationMinutes !== null || task.reminder?.kind === 'beforeStart';
  if (needsStartTime && task.startMinute === null) {
    throw new Error('Set a start time first.');
  }
  return {...task, title};
}
