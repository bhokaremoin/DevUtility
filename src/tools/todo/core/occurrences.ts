// How a series and its occurrences give each other their values.

import type {Statement} from './database';
import {createId, derivedId} from './ids';
import {reminderOn, seriesReminderFrom} from './seriesReminder';
import {TaskFields, newTask} from './taskFields';
import {ChangeOrigin, recordChange, statusChange} from './taskHistory';
import {insertTask} from './taskRows';
import type {RepeatRule, SeriesReminder, Task, TaskSeries} from './types';

type SeriesValues = Omit<TaskFields, 'day' | 'reminder'> & {reminder: SeriesReminder};

/** `day` is the day of the task that its reminder is counted from. */
export function seriesValuesOf(task: Task, day: string): SeriesValues {
  return {
    title: task.title,
    notes: task.notes,
    listId: task.listId,
    startMinute: task.startMinute,
    durationMinutes: task.durationMinutes,
    reminder: seriesReminderFrom(task.reminder, day),
    isImportant: task.isImportant,
  };
}

export function newSeries(firstTask: Task, firstDay: string, repeatRule: RepeatRule, createdAt: string): TaskSeries {
  const id = createId();
  return {
    id,
    originalSeriesId: id,
    repeatRule,
    ...seriesValuesOf(firstTask, firstDay),
    firstDay,
    lastDay: null,
    createdAt,
    updatedAt: createdAt,
  };
}

export function newOccurrence(series: TaskSeries, day: string, createdAt: string): Task {
  const {title, notes, listId, startMinute, durationMinutes, isImportant} = series;
  const reminder = reminderOn(day, series.reminder);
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
