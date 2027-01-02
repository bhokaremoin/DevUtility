// Every change to a repeating task as a whole. Changing one occurrence is `TaskActions.update`.

import type {Database, Statement} from './database';
import {insertOccurrence, newOccurrence, newSeries} from './occurrences';
import {firstOccurrenceDay, occurrenceDays, validatedRule} from './repeatRules';
import {planRollForward} from './rollForward';
import {insertSeries} from './seriesRows';
import {
  changesForOther,
  endSeriesBefore,
  isStillHit,
  OccurrenceRow,
  planDetach,
  planDetachAndRemove,
  planRuleChange,
  planSplit,
  RepeatingTask,
  replacementOf,
  SeriesSplit,
  splitSeries,
} from './seriesSplit';
import type {TaskActions} from './taskActions';
import {newTask, TaskFields} from './taskFields';
import {recordChange, repeatChange} from './taskHistory';
import {getAllSeries} from './taskQueries';
import {taskFromRow, TaskRow, updateTaskColumns} from './taskRows';
import type {Clock, RepeatRule, Task} from './types';
import {queueWrite} from './writeQueue';

/** A task belongs to a series exactly as long as it repeats: one whose repeat ended is an ordinary task. */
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
      const task = newTask({...fields, day}, origin.changedAt);
      const series = newSeries(task, day, repeatRule, origin.changedAt);
      const firstOccurrence = {...newOccurrence(series, day, origin.changedAt), reminder: task.reminder};

      await this.database.runBatch([insertSeries(series), ...insertOccurrence(firstOccurrence, origin)]);
      return firstOccurrence;
    });
  }

  /** The task becomes the first occurrence and keeps its day, even if the rule does not hit it. */
  startRepeating(taskId: string, rule: RepeatRule): Promise<void> {
    return queueWrite(this.database, async () => {
      const task = taskFromRow(await this.tasks.readRow(taskId));
      const repeatRule = validatedRule(rule);
      if (task.seriesId !== null) {
        throw new Error('This task already repeats.');
      }
      if (task.day === null) {
        throw new Error('Set a day first.');
      }
      const origin = this.changeOrigin();
      const series = newSeries(task, task.day, repeatRule, origin.changedAt);

      await this.database.runBatch([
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
   * rule along with it; clearing the day stops the repeat.
   */
  updateThisAndFuture(taskId: string, {rule, ...changes}: Partial<TaskFields> & {rule?: RepeatRule}): Promise<void> {
    return queueWrite(this.database, async () => {
      const row = await this.readOccurrence(taskId);
      const occurrence = {...taskFromRow(row), occurrenceDay: row.occurrence_day};
      const repeatingTask = await this.readRepeatingTask(row);
      const origin = this.changeOrigin();
      const edit = await this.tasks.planEdit(occurrence, changes);
      const isDayChanged = edit.task.day !== occurrence.day;

      if (isDayChanged && edit.task.day === null) {
        if (rule !== undefined) {
          throw new Error('Set a day first.');
        }
        await this.database.runBatch([...edit.statements, ...(await this.planStop(row, repeatingTask))]);
        return;
      }

      const futureChange = {changes, rule: rule && validatedRule(rule), newDay: isDayChanged ? edit.task.day : null};
      const split = splitSeries(repeatingTask, occurrence, futureChange, origin.changedAt);
      const statements = [...edit.statements];
      if (split !== null) {
        statements.push(...planSplit(split, repeatingTask.parts, occurrence, origin));
      }
      for (const later of await this.readOpenOccurrences(repeatingTask, split?.from ?? row.occurrence_day, taskId)) {
        statements.push(...(await this.planLaterChange(later, changes, split)));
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
    changes: Partial<TaskFields>,
    split: SeriesSplit | null,
  ): Promise<Statement[]> {
    const origin = this.changeOrigin();
    if (split !== null && !isStillHit(split, later)) {
      return planDetachAndRemove(later, replacementOf(split, later.series_id).old.repeatRule, origin);
    }
    const task = taskFromRow(later);
    const edit = await this.tasks.planEdit(task, changesForOther(task, changes));
    const ruleChange = split === null ? [] : planRuleChange(later.id, replacementOf(split, later.series_id), origin);
    return [...edit.statements, ...ruleChange];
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
    const ruleOf = (seriesId: string) => repeatingTask.parts.find(part => part.id === seriesId)!.repeatRule;
    const laterOccurrences = await this.readOpenOccurrences(repeatingTask, row.occurrence_day, row.id);

    return [
      endSeriesBefore(repeatingTask.current, row.occurrence_day, origin),
      ...laterOccurrences.flatMap(later => planDetachAndRemove(later, ruleOf(later.series_id), origin)),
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
    const allSeries = await getAllSeries(this.database);
    const current = allSeries.find(series => series.id === row.series_id)!;
    return {current, parts: allSeries.filter(series => series.originalSeriesId === current.originalSeriesId)};
  }

  private readOpenOccurrences(repeatingTask: RepeatingTask, from: string, exceptId: string): Promise<OccurrenceRow[]> {
    return this.database.query<OccurrenceRow>(
      `SELECT tasks.* FROM tasks JOIN task_series ON task_series.id = tasks.series_id
        WHERE task_series.original_series_id = ? AND tasks.occurrence_day >= ? AND tasks.status = 'open' AND tasks.id <> ?
        ORDER BY tasks.occurrence_day`,
      [repeatingTask.current.originalSeriesId, from, exceptId],
    );
  }

  private changeOrigin() {
    return {changedAt: this.clock.now().toISOString(), deviceName: this.deviceName};
  }
}
