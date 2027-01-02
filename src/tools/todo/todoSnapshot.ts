import {Agenda, buildAgenda} from './core/agenda';
import type {Database} from './core/database';
import {
  findRepeatingTask,
  getAllSeries,
  getLists,
  getOverdue,
  getTasksBetween,
  getUndated,
} from './core/taskQueries';
import type {RepeatRule, TaskList} from './core/types';

/** What the panel shows, all read for the same day. */
export interface TodoSnapshot {
  agenda: Agenda;
  lists: TaskList[];
  /** By task id, for the tasks that still repeat. */
  repeatRules: ReadonlyMap<string, RepeatRule>;
}

export async function readTodoSnapshot(database: Database, today: string): Promise<TodoSnapshot> {
  const [lists, allSeries, overdue, tasks, undated] = await Promise.all([
    getLists(database),
    getAllSeries(database),
    getOverdue(database, today),
    getTasksBetween(database, today, today),
    getUndated(database),
  ]);

  const repeatRules = new Map<string, RepeatRule>();
  for (const task of [...overdue, ...tasks, ...undated]) {
    const repeatingTask = findRepeatingTask(allSeries, task, today);
    if (repeatingTask) {
      repeatRules.set(task.id, repeatingTask.current.repeatRule);
    }
  }
  return {
    agenda: buildAgenda({tasks, overdue, undated, day: today, today, listFilter: null}),
    lists,
    repeatRules,
  };
}
