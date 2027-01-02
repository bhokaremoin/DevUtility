// How a series and its occurrences give each other their values.

import type {Statement} from './database';
import {createId, derivedId} from './ids';
import {TaskFields, newTask} from './taskFields';
import {ChangeOrigin, recordChange, statusChange} from './taskHistory';
import {insertTask} from './taskRows';
import type {Reminder, RepeatRule, Task, TaskSeries} from './types';

type SeriesValues = Omit<TaskFields, 'day'>;

/** A reminder at a fixed moment belongs to one occurrence: on the others it would ring on the wrong day. */
export const repeatableReminder = (reminder: Reminder): Reminder => (reminder?.kind === 'at' ? null : reminder);

export function seriesValuesOf(task: Task): SeriesValues {
  return {
    title: task.title,
    notes: task.notes,
    listId: task.listId,
    startMinute: task.startMinute,
    durationMinutes: task.durationMinutes,
    reminder: repeatableReminder(task.reminder),
    isImportant: task.isImportant,
  };
}

export function newSeries(firstTask: Task, firstDay: string, repeatRule: RepeatRule, createdAt: string): TaskSeries {
  const id = createId();
  return {
    id,
    originalSeriesId: id,
    repeatRule,
    ...seriesValuesOf(firstTask),
    firstDay,
    lastDay: null,
    createdAt,
    updatedAt: createdAt,
  };
}

export function newOccurrence(series: TaskSeries, day: string, createdAt: string): Task {
  const {title, notes, listId, startMinute, durationMinutes, reminder, isImportant} = series;
  return {
    ...newTask({title, notes, listId, day, startMinute, durationMinutes, reminder, isImportant}, createdAt),
    id: derivedId(series.id, day),
    seriesId: series.id,
    occurrenceDay: day,
  };
}

/** The entry's id is derived too: two offline devices can both create the occurrence. */
export function insertOccurrence(occurrence: Task, origin: ChangeOrigin): Statement[] {
  const entryId = derivedId(occurrence.id, 'created');
  return [insertTask(occurrence), recordChange(occurrence.id, statusChange('created'), origin, entryId)];
}
