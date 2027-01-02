// What "this and future ones" writes: the series ends before the changed occurrence, and a new one
// with the changed values goes on from there, so that past occurrences stay as they were.

import type {Statement} from './database';
import {addDays} from './days';
import {createId} from './ids';
import {newOccurrence, repeatableReminder, seriesValuesOf} from './occurrences';
import {isHit, ruleMovedTo} from './repeatRules';
import {encodeRule, hasSameContent, insertSeries, isTextCleared} from './seriesRows';
import {TaskFields, withChanges} from './taskFields';
import {ChangeOrigin, recordChange, repeatChange} from './taskHistory';
import {TaskRow, updateTaskColumns} from './taskRows';
import {planStatusChange, REMOVE} from './taskStatus';
import type {RepeatRule, Task, TaskSeries} from './types';

export type OccurrenceRow = TaskRow & {series_id: string; occurrence_day: string};

/** A repeating task as one line of series: a change to "this and future ones" adds the next part. */
export interface RepeatingTask {
  current: TaskSeries;
  parts: TaskSeries[];
}

export interface FutureChange {
  changes: Partial<TaskFields>;
  rule: RepeatRule | undefined;
  /** The day all of them move to, if the change moves them. */
  newDay: string | null;
}

interface SeriesReplacement {
  old: TaskSeries;
  new: TaskSeries;
}

export interface SeriesSplit {
  /** Parts from this day on are replaced. */
  from: string;
  firstDay: string;
  current: SeriesReplacement;
  following: SeriesReplacement[];
}

/**
 * A part that ended has no text any more and takes that of the changed occurrence.
 * `null` if the change leaves the series as they are, so there is nothing to split.
 */
export function splitSeries(
  repeatingTask: RepeatingTask,
  occurrence: Task & {occurrenceDay: string},
  change: FutureChange,
  now: string,
): SeriesSplit | null {
  const {occurrenceDay} = occurrence;
  const withText = (part: TaskSeries): TaskSeries =>
    isTextCleared(part) ? {...part, title: occurrence.title, notes: occurrence.notes} : part;
  const current = withText(repeatingTask.current);
  const following = repeatingTask.parts.map(withText).filter(
    part => part.id !== current.id && part.firstDay >= occurrenceDay && (part.lastDay ?? part.firstDay) >= part.firstDay,
  );

  const newRuleFor = (part: TaskSeries) =>
    change.rule ?? (change.newDay === null ? part.repeatRule : ruleMovedTo(part.repeatRule, change.newDay));
  const isRuleChanged = [current, ...following].some(part => encodeRule(newRuleFor(part)) !== encodeRule(part.repeatRule));
  // A new rule counts from where the occurrence is now, which may not be the day it was created for.
  const firstDay = change.newDay ?? (isRuleChanged ? occurrence.day ?? occurrenceDay : occurrenceDay);

  const replace = (part: TaskSeries, partFirstDay: string): SeriesReplacement => ({
    old: part,
    new: {
      ...part,
      ...changedValues(part, change.changes),
      id: createId(),
      repeatRule: newRuleFor(part),
      firstDay: partFirstDay,
      createdAt: now,
      updatedAt: now,
    },
  });
  const split: SeriesSplit = {
    from: firstDay < occurrenceDay ? firstDay : occurrenceDay,
    firstDay,
    current: replace(current, firstDay),
    following: following.map(part => replace(part, part.firstDay > firstDay ? part.firstDay : firstDay)),
  };

  const isSame = [split.current, ...split.following].every(each => hasSameContent(each.old, each.new));
  return change.newDay === null && isSame ? null : split;
}

export function planSplit(split: SeriesSplit, parts: TaskSeries[], occurrence: Task, origin: ChangeOrigin): Statement[] {
  return [
    endSeriesBefore(split.current.old, split.from, origin),
    insertSeries(split.current.new),
    ...split.following.map(each => insertSeries(each.new)),
    ...parts.map(part => ({
      sql: 'UPDATE tasks SET series_id = ?, updated_at = ? WHERE series_id = ? AND occurrence_day >= ?',
      params: [replacementOf(split, part.id).new.id, origin.changedAt, part.id, split.from],
    })),
    updateTaskColumns(occurrence.id, {series_id: split.current.new.id, occurrence_day: split.firstDay}),
    ...planRuleChange(occurrence.id, split.current, origin),
  ];
}

/** Parts that only the new first day reaches into belong to the changed series from there on. */
export function replacementOf(split: SeriesSplit, seriesId: string): SeriesReplacement {
  return split.following.find(each => each.old.id === seriesId) ?? split.current;
}

/** Whether a later occurrence still falls on a day of its new series. */
export function isStillHit(split: SeriesSplit, later: OccurrenceRow): boolean {
  const replacement = replacementOf(split, later.series_id);
  const isRuleKept = encodeRule(replacement.old.repeatRule) === encodeRule(replacement.new.repeatRule);
  return later.occurrence_day > split.firstDay && (isRuleKept || isHit(replacement.new.repeatRule, later.occurrence_day));
}

export function planRuleChange(taskId: string, {old, new: changed}: SeriesReplacement, origin: ChangeOrigin): Statement[] {
  const isChanged = encodeRule(old.repeatRule) !== encodeRule(changed.repeatRule);
  return isChanged ? [recordChange(taskId, repeatChange(old.repeatRule, changed.repeatRule), origin)] : [];
}

/** Ends every part of the repeating task that reaches the day. */
export function endSeriesBefore(series: TaskSeries, day: string, origin: ChangeOrigin): Statement {
  const lastDay = addDays(day, -1);
  return {
    sql: `UPDATE task_series SET last_day = ?, updated_at = ?
      WHERE original_series_id = ? AND (last_day IS NULL OR last_day > ?)`,
    params: [lastDay, origin.changedAt, series.originalSeriesId, lastDay],
  };
}

/** Makes an occurrence a task of its own that does not repeat. */
export function planDetach(taskId: string, rule: RepeatRule, origin: ChangeOrigin): Statement[] {
  return [
    updateTaskColumns(taskId, {series_id: null, occurrence_day: null, updated_at: origin.changedAt}),
    recordChange(taskId, repeatChange(rule, null), origin),
  ];
}

export function planDetachAndRemove(row: TaskRow, rule: RepeatRule, origin: ChangeOrigin): Statement[] {
  return [...planDetach(row.id, rule, origin), ...planStatusChange(row, REMOVE, origin)];
}

function changedValues(series: TaskSeries, changes: Partial<TaskFields>) {
  const occurrence = newOccurrence(series, series.firstDay, series.createdAt);
  return seriesValuesOf(withChanges(occurrence, changesForOther(occurrence, changes)));
}

/**
 * The changes as far as they fit another occurrence. It keeps its own day, and one without a day or
 * start time of its own cannot take what depends on them.
 */
export function changesForOther(other: Task, changes: Partial<TaskFields>): Partial<TaskFields> {
  const startMinute = other.day === null ? undefined : changes.startMinute;
  const hasStartTime = (startMinute === undefined ? other.startMinute : startMinute) !== null;
  const reminder = changes.reminder && repeatableReminder(changes.reminder);

  return {
    ...changes,
    day: undefined,
    startMinute,
    durationMinutes: hasStartTime ? changes.durationMinutes : undefined,
    reminder: hasStartTime || reminder?.kind !== 'beforeStart' ? reminder : undefined,
  };
}
