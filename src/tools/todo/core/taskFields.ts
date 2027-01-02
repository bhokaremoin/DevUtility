// The fields an edit can change, and the rules they have to meet together.

import {createId} from './ids';
import type {Task} from './types';

export type TaskFields = Pick<
  Task,
  'title' | 'notes' | 'listId' | 'day' | 'startMinute' | 'durationMinutes' | 'reminder' | 'isImportant'
>;

export function newTask(fields: Partial<TaskFields> & {title: string; listId: string}, createdAt: string): Task {
  return validated({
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
    createdAt,
    updatedAt: createdAt,
  });
}

/** Also clears what the change leaves without the day or start time it depends on. */
export function withChanges(before: Task, changes: Partial<TaskFields>): Task {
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
  return validated(task);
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
