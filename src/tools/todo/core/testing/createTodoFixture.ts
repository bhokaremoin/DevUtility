import {derivedId} from '../ids';
import {ListActions} from '../listActions';
import {SeriesActions} from '../seriesActions';
import {TaskActions} from '../taskActions';
import {getHistory} from '../taskQueries';
import {createTestDatabase} from './createTestDatabase';

export const WORK = derivedId('list', 'work');
export const PERSONAL = derivedId('list', 'personal');

/** Actions over a fresh database, with a clock that stands at Tuesday 5 January 2027, 11:20 local. */
export async function createTodoFixture() {
  const database = await createTestDatabase();
  let now = new Date(2027, 0, 5, 11, 20);
  const clock = {now: () => now};
  const tasks = new TaskActions(database, clock, 'Test Mac');
  const series = new SeriesActions(database, clock, 'Test Mac', tasks);
  const lists = new ListActions(database, clock, 'Test Mac');

  return {
    database,
    tasks,
    series,
    lists,
    setNow(moment: Date) {
      now = moment;
    },
    createTask: (fields: Partial<Parameters<TaskActions['create']>[0]> = {}) =>
      tasks.create({title: 'Call bank', listId: WORK, ...fields}),
    /** What the history reads as, oldest first: [kind, field, old value, new value]. */
    async changesOf(taskId: string) {
      const history = await getHistory(database, taskId);
      return history.reverse().map(entry => [entry.kind, entry.field, entry.oldValue, entry.newValue]);
    },
  };
}
