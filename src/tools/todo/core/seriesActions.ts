// Every change to a repeating task as a whole. Changing one occurrence is `TaskActions.update`.

import type {Database, Statement} from './database';
import {toDay} from './days';
import {insertOccurrence, newOccurrence, newSeries} from './occurrences';
import {firstOccurrenceDay, occurrenceDays, validatedRule} from './repeatRules';
import {planRollForward} from './rollForward';
import {movedReminder, reminderOn, seriesReminderFrom} from './seriesReminder';
import {insertSeries} from './seriesRows';
import {
  changesForOther,
  changesKeepingDay,
  endSeriesBefore,
  OccurrenceRow,
  planDetach,
  planDetachAndRemove,
  planMoveToNewPart,
  planSplit,
  SeriesSplit,
  SharedChanges,
  splitSeries,
} from './seriesSplit';
import type {TaskActions} from './taskActions';
import {newTask, TaskFields} from './taskFields';
import {recordChange, repeatChange} from './taskHistory';
import {getAllSeries, getRepeatingTask} from './taskQueries';
import {encodeReminder, taskFromRow, TaskRow, updateTaskColumns} from './taskRows';
import type {Clock, RepeatingTask, RepeatRule, Task, TaskSeries} from './types';
import {queueWrite} from './writeQueue';

/** An occurrence whose repeat has ended counts as an ordinary task here: see `getRepeatingTask`. */
export class SeriesActions {
  constructor(
    private readonly database: Database,
    private readonly clock: Clock,
    private readonly deviceName: string,
    private readonly tasks: TaskActions,
  ) {}

  /** The first occurrence falls on the first day from `fields.day` on that the rule hits. */
  createRepeating(
    fields: Partial<TaskFields> & {title: string; listId: string; day: string},
    rule: RepeatRule,
  ): Promise<Task> {
    return queueWrite(this.database, async () => {
      const origin = this.changeOrigin();
      const repeatRule = validatedRule(rule);
      const day = firstOccurrenceDay(repeatRule, fields.day);
      // The reminder was chosen for the day asked for, and goes along to the day the rule hits.
      const task = newTask(fields, origin.changedAt);
      const series = {...newSeries(task, fields.day, repeatRule, origin.changedAt), firstDay: day};
      const firstOccurrence = newOccurrence(series, day, origin.changedAt);

      await this.database.runBatch([insertSeries(series), ...insertOccurrence(firstOccurrence, origin)]);
      return firstOccurrence;
    });
  }

  /** The task becomes the first occurrence and keeps its day, even if the rule does not hit it. */
  startRepeating(taskId: string, rule: RepeatRule): Promise<void> {
    return queueWrite(this.database, async () => {
      const task = taskFromRow(await this.tasks.readRow(taskId));
      const repeatRule = validatedRule(rule);
      if ((await getRepeatingTask(this.database, task, this.today())) !== null) {
        throw new Error('This task already repeats.');
      }
      if (task.day === null) {
        throw new Error('Set a day first.');
      }
      const origin = this.changeOrigin();
      const series = newSeries(task, task.day, repeatRule, origin.changedAt);

      const statements: Statement[] = [];
      if (task.seriesId !== null && task.occurrenceDay !== null) {
        // The ended repeat would take the day for a missing one and create it again.
        statements.push(endSeriesBefore(task.seriesId, task.occurrenceDay, origin));
      }
      await this.database.runBatch([
        ...statements,
        insertSeries(series),
        updateTaskColumns(taskId, {series_id: series.id, occurrence_day: task.day, updated_at: origin.changedAt}),
        recordChange(taskId, repeatChange(null, repeatRule), origin),
      ]);
    });
  }

  /** The task stays as one that does not repeat. Open occurrences after it go to Deleted. */
  stopRepeating(taskId: string): Promise<void> {
    return queueWrite(this.database, async () => {
      const row = await this.readOccurrence(taskId);
      await this.database.runBatch(await this.planStop(row, await this.readRepeatingTask(row)));
    });
  }

  rollForward(today: string): Promise<void> {
    return queueWrite(this.database, async () => {
      const statements = await planRollForward(this.database, today, this.changeOrigin());
      if (statements.length > 0) {
        await this.database.runBatch(statements);
      }
    });
  }

  /**
   * Only what `changes` holds is passed on, not what this occurrence had of its own. A new day moves the
   * rule along with it; clearing the day stops the repeat. A done or skipped occurrence keeps its own day.
   */
  updateThisAndFuture(taskId: string, {rule, ...changes}: Partial<TaskFields> & {rule?: RepeatRule}): Promise<void> {
    return queueWrite(this.database, async () => {
      const row = await this.readOccurrence(taskId);
      const occurrence = {...taskFromRow(row), occurrenceDay: row.occurrence_day};
      const repeatingTask = await this.readRepeatingTask(row);
      const origin = this.changeOrigin();
      const newDay = changes.day === occurrence.day ? undefined : changes.day;
      const ownChanges =
        occurrence.status === 'open'
          ? withMovedReminder(occurrence, repeatingTask.current, changes, newDay)
          : changesKeepingDay(occurrence, changes);
      const {statements} = await this.tasks.planEdit(occurrence, ownChanges);

      if (newDay === null) {
        if (rule !== undefined) {
          throw new Error('Set a day first.');
        }
        await this.database.runBatch([...statements, ...(await this.planStop(row, repeatingTask))]);
        return;
      }

      const sharedChanges = sharedChangesFrom(changes, changes.day ?? occurrence.day ?? occurrence.occurrenceDay);
      const futureChange = {changes: sharedChanges, rule: rule && validatedRule(rule), newDay: newDay ?? null};
      const split = splitSeries(repeatingTask, occurrence, futureChange, origin.changedAt);
      if (split !== null) {
        statements.push(...planSplit(split, repeatingTask, occurrence, origin));
      }
      const isMovedBack = split !== null && split.from < row.occurrence_day;
      for (const later of await this.readOpenOccurrences(repeatingTask, isMovedBack ? split.from : row.occurrence_day, taskId)) {
        statements.push(...(await this.planLaterChange(later, repeatingTask, sharedChanges, split)));
      }

      if (statements.length > 0) {
        await this.database.runBatch(statements);
      }
    });
  }

  /** Later occurrences that are already done or skipped stay. */
  removeThisAndFuture(taskId: string): Promise<void> {
    return queueWrite(this.database, async () => {
      const row = await this.readOccurrence(taskId);
      const repeatingTask = await this.readRepeatingTask(row);
      const origin = this.changeOrigin();

      await this.database.runBatch([
        ...planDetachAndRemove(row, repeatingTask.current.repeatRule, origin),
        ...(await this.planEnd(row, repeatingTask)),
      ]);
    });
  }

  /** Returns the occurrence if that day has one already, as after a second click on the preview. */
  createFromPreview(seriesId: string, day: string): Promise<Task> {
    return queueWrite(this.database, async () => {
      const [existing] = await this.database.query<TaskRow>(
        'SELECT * FROM tasks WHERE series_id = ? AND occurrence_day = ?',
        [seriesId, day],
      );
      if (existing?.status === 'deleted') {
        throw new Error('That task no longer exists.');
      }
      if (existing) {
        return taskFromRow(existing);
      }

      const series = (await getAllSeries(this.database)).find(each => each.id === seriesId);
      const lastDay = series?.lastDay ?? day;
      if (!series || day > lastDay || occurrenceDays(series.repeatRule, series.firstDay, day, day).length === 0) {
        throw new Error('The task does not repeat on that day.');
      }
      const origin = this.changeOrigin();
      const occurrence = newOccurrence(series, day, origin.changedAt);
      await this.database.runBatch(insertOccurrence(occurrence, origin));
      return occurrence;
    });
  }

  private async planLaterChange(
    later: OccurrenceRow,
    repeatingTask: RepeatingTask,
    changes: SharedChanges,
    split: SeriesSplit | null,
  ): Promise<Statement[]> {
    const task = taskFromRow(later);
    const edit = await this.tasks.planEdit(task, changesForOther(task, changes));
    if (split === null || later.occurrence_day < split.from) {
      return edit.statements;
    }
    const move = planMoveToNewPart(split, later, ruleOf(repeatingTask, later.series_id), this.changeOrigin());
    return move.isStillHit ? [...edit.statements, ...move.statements] : move.statements;
  }

  private async planStop(row: OccurrenceRow, repeatingTask: RepeatingTask): Promise<Statement[]> {
    return [
      ...planDetach(row.id, repeatingTask.current.repeatRule, this.changeOrigin()),
      ...(await this.planEnd(row, repeatingTask)),
    ];
  }

  /** Ends the repeat before this occurrence and removes the open ones after it. */
  private async planEnd(row: OccurrenceRow, repeatingTask: RepeatingTask): Promise<Statement[]> {
    const origin = this.changeOrigin();
    const laterOccurrences = await this.readOpenOccurrences(repeatingTask, row.occurrence_day, row.id);

    return [
      endSeriesBefore(row.series_id, row.occurrence_day, origin),
      ...laterOccurrences.flatMap(later => planDetachAndRemove(later, ruleOf(repeatingTask, later.series_id), origin)),
    ];
  }

  private async readOccurrence(taskId: string): Promise<OccurrenceRow> {
    const row = await this.tasks.readRow(taskId);
    if (row.series_id === null || row.occurrence_day === null) {
      throw new Error('This task does not repeat.');
    }
    return {...row, series_id: row.series_id, occurrence_day: row.occurrence_day};
  }

  private async readRepeatingTask(row: OccurrenceRow): Promise<RepeatingTask> {
    const occurrence = {seriesId: row.series_id, occurrenceDay: row.occurrence_day};
    const repeatingTask = await getRepeatingTask(this.database, occurrence, this.today());
    if (repeatingTask === null) {
      throw new Error('This task no longer repeats.');
    }
    return repeatingTask;
  }

  private readOpenOccurrences(repeatingTask: RepeatingTask, from: string, exceptId: string): Promise<OccurrenceRow[]> {
    return this.database.query<OccurrenceRow>(
      `SELECT tasks.* FROM tasks JOIN task_series ON task_series.id = tasks.series_id
        WHERE task_series.original_series_id = ? AND tasks.occurrence_day >= ? AND tasks.status = 'open' AND tasks.id <> ?
        ORDER BY tasks.occurrence_day`,
      [repeatingTask.current.originalSeriesId, from, exceptId],
    );
  }

  private today(): string {
    return toDay(this.clock.now());
  }

  private changeOrigin() {
    return {changedAt: this.clock.now().toISOString(), deviceName: this.deviceName};
  }
}

const ruleOf = (repeatingTask: RepeatingTask, seriesId: string) =>
  repeatingTask.parts.find(part => part.id === seriesId)!.repeatRule;

/** `day` is the day of the changed occurrence, which its new reminder is counted from. */
function sharedChangesFrom({day: _day, reminder, ...changes}: Partial<TaskFields>, day: string): SharedChanges {
  return {...changes, reminder: reminder && seriesReminderFrom(reminder, day)};
}

/** When all future ones move to another day, the reminder of the changed occurrence moves with it. */
function withMovedReminder(
  occurrence: Task & {occurrenceDay: string},
  series: TaskSeries,
  changes: Partial<TaskFields>,
  newDay: string | null | undefined,
): Partial<TaskFields> {
  const {reminder, day, occurrenceDay} = occurrence;
  if (!newDay || changes.reminder !== undefined || reminder?.kind !== 'at') {
    return changes;
  }
  // The reminder of the series stayed where it was if only this occurrence had moved before.
  const isOfSeries = encodeReminder(reminder) === encodeReminder(reminderOn(occurrenceDay, series.reminder));
  return {...changes, reminder: movedReminder(reminder, isOfSeries ? occurrenceDay : day ?? occurrenceDay, newDay)};
}
