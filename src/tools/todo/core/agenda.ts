// What the task list of one day shows: which tasks go in each section, and in what order.

import {toDay} from './days';
import type {Task} from './types';

interface AgendaInput {
  /** Tasks of any days; only those of `day` are planned. */
  tasks: Task[];
  overdue: Task[];
  undated: Task[];
  day: string;
  today: string;
  /** `null` shows every list. */
  listFilter: string | null;
}

export interface Agenda {
  overdue: Task[];
  planned: Task[];
  undated: Task[];
}

export function buildAgenda({tasks, overdue, undated, day, today, listFilter}: AgendaInput): Agenda {
  const section = (candidates: Task[], belongs: (task: Task) => boolean, compare = compareWithinDay) =>
    candidates.filter(task => (listFilter === null || task.listId === listFilter) && belongs(task)).sort(compare);

  // A finished task without a day stays in sight for the rest of the day it was done on.
  const isStillUndated = (task: Task) =>
    task.status === 'open' || (task.status === 'done' && toDay(new Date(task.doneAt!)) === today);

  return {
    overdue: day === today ? section(overdue, task => task.status === 'open', compareOverdue) : [],
    planned: section(tasks, task => task.day === day && (task.status === 'open' || task.status === 'done')),
    undated: section(undated, isStillUndated),
  };
}

/** The oldest day on top. */
function compareOverdue(one: Task, other: Task): number {
  return one.day!.localeCompare(other.day!) || compareWithinDay(one, other);
}

/** Open before done, important first, then those without a time, then by start. */
function compareWithinDay(one: Task, other: Task): number {
  return (
    Number(one.status === 'done') - Number(other.status === 'done') ||
    Number(other.isImportant) - Number(one.isImportant) ||
    (one.startMinute ?? -1) - (other.startMinute ?? -1) ||
    // So that equal tasks never trade places between two reads.
    one.createdAt.localeCompare(other.createdAt) ||
    one.id.localeCompare(other.id)
  );
}
