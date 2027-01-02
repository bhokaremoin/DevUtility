// What "this and future ones" writes: the series ends before the changed occurrence, and a new one
// with the changed values goes on from there, so that past occurrences stay as they were.

import type {Statement} from './database';
import {addDays} from './days';
import {createId} from './ids';
import {newOccurrence, seriesValuesOf} from './occurrences';
import {firstOccurrenceDay, isHit, ruleMovedTo} from './repeatRules';
import {reminderOn} from './seriesReminder';
import {encodeRule, hasSameContent, insertSeries, isTextCleared} from './seriesRows';
import {TaskFields, withChanges} from './taskFields';
import {ChangeOrigin, recordChange, repeatChange} from './taskHistory';
import {TaskRow, updateTaskColumns} from './taskRows';
import {planStatusChange, REMOVE} from './taskStatus';
import type {RepeatingTask, RepeatRule, SeriesReminder, Task, TaskSeries} from './types';

export type OccurrenceRow = TaskRow & {series_id: string; occurrence_day: string};

/** Changes that go to every occurrence, each keeping its own day. */
export type SharedChanges = Partial<Omit<TaskFields, 'day' | 'reminder'> & {reminder: SeriesReminder}>;

export interface FutureChange {
  changes: SharedChanges;
  rule: RepeatRule | undefined;
  /** The day all of them move to, if the change moves them. */
  newDay: string | null;
}

/** Which days go over to the new parts. */
interface SplitDays {
  /** The old parts end before this day. */
  from: string;
  /** The day the changed occurrence takes in the new part, or `null` if it stays in its old one. */
  occurrenceDay: string | null;
  /** From here on the new parts can have other occurrences. */
  othersFrom: string;
}

export interface SeriesSplit extends SplitDays {
  current: TaskSeries;
  /** New parts by the id of the part split off earlier that each one replaces. */
  following: Map<string, TaskSeries>;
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
  const withText = (part: TaskSeries): TaskSeries =>
    isTextCleared(part) ? {...part, title: occurrence.title, notes: occurrence.notes} : part;
  const current = withText(repeatingTask.current);
  const following = repeatingTask.parts
    .map(withText)
    .filter(
      part =>
        part.id !== current.id &&
        part.firstDay >= occurrence.occurrenceDay &&
        (part.lastDay ?? part.firstDay) >= part.firstDay,
    );

  const withChange = (part: TaskSeries): TaskSeries => ({
    ...part,
    ...changedValues(part, change.changes),
    id: createId(),
    repeatRule: change.rule ?? (change.newDay === null ? part.repeatRule : ruleMovedTo(part.repeatRule, change.newDay)),
    createdAt: now,
    updatedAt: now,
  });
  const replaced = [current, ...following].map(part => ({old: part, new: withChange(part)}));
  const isMoved = occurrence.status === 'open' && change.newDay !== null;
  if (!isMoved && replaced.every(each => hasSameContent(each.old, each.new))) {
    return null;
  }

  const isRuleChanged = replaced.some(each => !isSameRule(each.old.repeatRule, each.new.repeatRule));
  const days = splitDays(occurrence, change.newDay, isRuleChanged);
  const [newCurrent, ...newFollowing] = replaced;
  return {
    ...days,
    current: {
      ...newCurrent.new,
      firstDay: days.occurrenceDay ?? firstOccurrenceDay(newCurrent.new.repeatRule, days.othersFrom),
    },
    following: new Map(
      newFollowing.map(each => [
        each.old.id,
        {...each.new, firstDay: laterOf(each.old.firstDay, days.occurrenceDay ?? days.othersFrom)},
      ]),
    ),
  };
}

function splitDays(
  {status, day, occurrenceDay}: Task & {occurrenceDay: string},
  newDay: string | null,
  isRuleChanged: boolean,
): SplitDays {
  // Done or skipped is done or skipped: new days only count for what comes after it.
  if (status !== 'open' && isRuleChanged) {
    const nextDay = addDays(laterOf(day ?? occurrenceDay, occurrenceDay), 1);
    return {from: nextDay, occurrenceDay: null, othersFrom: nextDay};
  }
  let firstDay = occurrenceDay;
  if (status === 'open' && newDay !== null) {
    firstDay = newDay;
  } else if (isRuleChanged && day !== null) {
    // A new rule counts from where the occurrence is now, which may not be the day it was created for.
    firstDay = day;
  }
  return {
    from: firstDay < occurrenceDay ? firstDay : occurrenceDay,
    occurrenceDay: firstDay,
    othersFrom: addDays(firstDay, 1),
  };
}

export function planSplit(
  split: SeriesSplit,
  {current, parts}: RepeatingTask,
  occurrence: Task,
  origin: ChangeOrigin,
): Statement[] {
  const statements = [
    endSeriesBefore(current.id, split.from, origin),
    insertSeries(split.current),
    ...[...split.following.values()].map(insertSeries),
    ...parts.map(part => ({
      sql: 'UPDATE tasks SET series_id = ?, updated_at = ? WHERE series_id = ? AND occurrence_day >= ?',
      params: [newPartOf(split, part.id).id, origin.changedAt, part.id, split.from],
    })),
  ];
  if (split.occurrenceDay !== null) {
    statements.push(updateTaskColumns(occurrence.id, {series_id: split.current.id, occurrence_day: split.occurrenceDay}));
  }
  return [...statements, ...planRuleChange(occurrence.id, current.repeatRule, split.current.repeatRule, origin)];
}

/** What the split means for another open occurrence that goes over to a new part. `oldRule` is that of its own part. */
export function planMoveToNewPart(
  split: SeriesSplit,
  later: OccurrenceRow,
  oldRule: RepeatRule,
  origin: ChangeOrigin,
): {isStillHit: boolean; statements: Statement[]} {
  const newRule = newPartOf(split, later.series_id).repeatRule;
  const isHitByNewRule = isSameRule(oldRule, newRule) || isHit(newRule, later.occurrence_day);

  return later.occurrence_day >= split.othersFrom && isHitByNewRule
    ? {isStillHit: true, statements: planRuleChange(later.id, oldRule, newRule, origin)}
    : {isStillHit: false, statements: planDetachAndRemove(later, oldRule, origin)};
}

/** Parts that only the new first day reaches into belong to the changed series from there on. */
const newPartOf = (split: SeriesSplit, oldSeriesId: string) => split.following.get(oldSeriesId) ?? split.current;

const isSameRule = (one: RepeatRule, other: RepeatRule) => encodeRule(one) === encodeRule(other);

const laterOf = (day: string, otherDay: string) => (day > otherDay ? day : otherDay);

function planRuleChange(taskId: string, oldRule: RepeatRule, newRule: RepeatRule, origin: ChangeOrigin): Statement[] {
  return isSameRule(oldRule, newRule) ? [] : [recordChange(taskId, repeatChange(oldRule, newRule), origin)];
}

/** Ends every part of the repeating task that reaches the day. */
export function endSeriesBefore(seriesId: string, day: string, origin: ChangeOrigin): Statement {
  const lastDay = addDays(day, -1);
  return {
    sql: `UPDATE task_series SET last_day = ?, updated_at = ?
      WHERE original_series_id = (SELECT original_series_id FROM task_series WHERE id = ?)
        AND (last_day IS NULL OR last_day > ?)`,
    params: [lastDay, origin.changedAt, seriesId, lastDay],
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

function changedValues(series: TaskSeries, changes: SharedChanges) {
  const occurrence = newOccurrence(series, series.firstDay, series.createdAt);
  return seriesValuesOf(withChanges(occurrence, changesForOther(occurrence, changes)), series.firstDay);
}

/** The changes as they apply to another occurrence, or to the series. */
export function changesForOther(other: Task, {reminder, ...changes}: SharedChanges): Partial<TaskFields> {
  if (reminder?.kind === 'at') {
    const ownReminder = other.day === null ? undefined : reminderOn(other.day, reminder);
    return changesKeepingDay(other, {...changes, reminder: ownReminder});
  }
  return changesKeepingDay(other, {...changes, reminder});
}

/** Without its day, and without what depends on a day or start time that the task does not have. */
export function changesKeepingDay(task: Task, changes: Partial<TaskFields>): Partial<TaskFields> {
  const startMinute = task.day === null ? undefined : changes.startMinute;
  const hasStartTime = (startMinute === undefined ? task.startMinute : startMinute) !== null;

  return {
    ...changes,
    day: undefined,
    startMinute,
    durationMinutes: hasStartTime ? changes.durationMinutes : undefined,
    reminder: hasStartTime || changes.reminder?.kind !== 'beforeStart' ? changes.reminder : undefined,
  };
}
