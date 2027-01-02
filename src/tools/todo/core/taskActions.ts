// Every change to a task goes through here, and is written together with its history.

import type {Database, Statement} from './database';
import {minuteOfDay, toDay} from './days';
import {newTask, TaskFields, withChanges} from './taskFields';
import {changesBetween, recordChange, recordSessionChange, statusChange} from './taskHistory';
import {encodeReminder, insertTask, saveTaskEdit, taskFromRow, TaskRow, updateTaskColumns} from './taskRows';
import {COMPLETE, planStatusChange, REMOVE, REOPEN, RESTORE, StatusTransition} from './taskStatus';
import type {Clock, Task} from './types';
import {queueWrite} from './writeQueue';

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
      const task = newTask(fields, origin.changedAt);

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
      const statements = planStatusChange(row, transition, this.changeOrigin());

      if (statements.length > 0) {
        await this.database.runBatch(statements);
      }
    });
  }

  /** What `update` would write. Not queued, for use inside a queued write. */
  async planEdit(
    before: Task,
    changes: Partial<TaskFields>,
    editSessionId?: string,
  ): Promise<{task: Task; statements: Statement[]}> {
    const origin = this.changeOrigin();
    const edited = withChanges(before, changes);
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

  /** Not queued, for use inside a queued write. */
  async readRow(id: string): Promise<TaskRow> {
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
