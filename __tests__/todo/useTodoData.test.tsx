import {afterEach, describe, expect, it, jest} from '@jest/globals';
import {act} from 'react-test-renderer';
import type {Database} from '../../src/tools/todo/core/database';
import {parseQuickAdd} from '../../src/tools/todo/core/quickAdd';
import {createTodoFixture, PERSONAL, WORK} from '../../src/tools/todo/core/testing/createTodoFixture';
import type {Task} from '../../src/tools/todo/core/types';
import {useTodoData} from '../../src/tools/todo/useTodoData';
import {renderHook} from '../../src/tools/todo/testing/renderHook';

const TODAY = '2027-01-05';
const YESTERDAY = '2027-01-04';
const titles = (tasks: Task[] = []) => tasks.map(task => task.title);

/** Runs a change and lets the hook render what came of it. */
async function changed<Result>(change: () => Promise<Result>): Promise<Result> {
  let result: Result;
  await act(async () => {
    result = await change();
  });
  return result!;
}

async function renderTodoData(prepare?: (fixture: Awaited<ReturnType<typeof createTodoFixture>>) => Promise<unknown>) {
  const fixture = await createTodoFixture();
  await prepare?.(fixture);
  let now = new Date(2027, 0, 5, 11, 20);
  const clock = {now: () => now};
  const {database} = fixture;
  const data = await renderHook(() => useTodoData({database, clock, deviceName: 'Test Mac'}));
  await act(() => data.current.reload());
  return {
    ...fixture,
    data,
    setNow(moment: Date) {
      now = moment;
    },
    async add(text: string, retry = () => {}) {
      const quickAdd = parseQuickAdd(text, {now, lists: data.current.lists ?? [], plainText: []});
      return changed(() => data.current.actions.add(quickAdd, retry));
    },
  };
}

/** Fails the next call of `method` with `message`, like a full disk or a locked file. */
function failNext(database: Database, method: 'query' | 'runBatch', message: string) {
  jest.spyOn(database, method).mockImplementationOnce(async () => {
    throw new Error(message);
  });
}

describe('the todo data', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('knows no agenda before the first read, so that nothing looks empty', async () => {
    const {database} = await createTodoFixture();
    const clock = {now: () => new Date(2027, 0, 5, 11, 20)};

    const data = await renderHook(() => useTodoData({database, clock, deviceName: 'Test Mac'}));

    expect(data.current.agenda).toBeNull();
    expect(data.current.lists).toBeNull();
  });

  it('reads overdue, planned and undated tasks and the lists', async () => {
    const {data} = await renderTodoData(async ({createTask}) => {
      await createTask({title: 'late', day: YESTERDAY});
      await createTask({title: 'now', day: TODAY});
      await createTask({title: 'some day'});
      await createTask({title: 'later', day: '2027-01-06'});
    });

    expect(titles(data.current.agenda?.overdue)).toEqual(['late']);
    expect(titles(data.current.agenda?.planned)).toEqual(['now']);
    expect(titles(data.current.agenda?.undated)).toEqual(['some day']);
    expect(data.current.lists?.map(list => list.name)).toEqual(['Work', 'Personal']);
  });

  it('creates the occurrences whose day has come before it reads', async () => {
    const {data, setNow} = await renderTodoData(({series}) =>
      series.createRepeating({title: 'Take vitamins', listId: WORK, day: TODAY}, {kind: 'daily'}),
    );

    setNow(new Date(2027, 0, 6, 0, 0));
    await act(() => data.current.reload());

    expect(data.current.agenda?.planned).toMatchObject([{title: 'Take vitamins', day: '2027-01-06'}]);
    expect(data.current.agenda?.overdue).toEqual([]);
  });

  it('knows the repeat of a task, and none for one whose repeat has ended', async () => {
    const {data} = await renderTodoData(async ({series}) => {
      await series.createRepeating({title: 'running', listId: WORK, day: TODAY}, {kind: 'daily'});
      const ended = await series.createRepeating({title: 'stopped', listId: WORK, day: TODAY}, {kind: 'daily'});
      await series.stopRepeating(ended.id);
    });

    const ruleOf = (title: string) =>
      data.current.repeatRules?.get(data.current.agenda!.planned.find(task => task.title === title)!.id);
    expect(ruleOf('running')).toEqual({kind: 'daily'});
    expect(ruleOf('stopped')).toBeUndefined();
  });

  describe('adding', () => {
    it('puts a task without a list in the first one', async () => {
      const {data, add} = await renderTodoData();

      const withoutList = await add('Call bank today');
      const withList = await add('Book dentist today #personal');

      expect(withoutList?.listId).toBe(WORK);
      expect(withList?.listId).toBe(PERSONAL);
      expect(titles(data.current.agenda?.planned).sort()).toEqual(['Book dentist', 'Call bank']);
    });

    it('writes a repeating task in one step', async () => {
      const {database, data, add} = await renderTodoData();
      const runBatch = jest.spyOn(database, 'runBatch');

      const added = await add('Take vitamins every day');

      expect(added).toMatchObject({title: 'Take vitamins', day: TODAY});
      expect(runBatch).toHaveBeenCalledTimes(1);
      expect(data.current.repeatRules?.get(added!.id)).toEqual({kind: 'daily'});
    });

    it('reports a failed write, and leaves trying again to the one who asked', async () => {
      const {database, data, add} = await renderTodoData();
      const retry = jest.fn();
      failNext(database, 'runBatch', 'database or disk is full');

      expect(await add('Call bank', retry)).toBeNull();
      expect(data.current.error?.message).toBe('database or disk is full');
      expect(titles(data.current.agenda?.undated)).toEqual([]);

      act(() => data.current.error?.retry());
      expect(retry).toHaveBeenCalledTimes(1);
      expect(data.current.error).toBeNull();
    });

    it('counts as added when only the read after it fails, so that trying again adds no second task', async () => {
      const {database, data, add} = await renderTodoData();
      const {runBatch} = database;
      jest.spyOn(database, 'runBatch').mockImplementationOnce(async statements => {
        await runBatch(statements);
        failNext(database, 'query', 'disk I/O error');
      });

      expect(await add('Call bank')).toMatchObject({title: 'Call bank'});
      expect(data.current.error?.message).toBe('disk I/O error');

      await act(async () => data.current.error?.retry());
      expect(data.current.error).toBeNull();
      expect(titles(data.current.agenda?.undated)).toEqual(['Call bank']);
    });

    it('writes nothing while the database could not be read yet', async () => {
      const {database} = await createTodoFixture();
      failNext(database, 'query', 'unable to open database file');
      const runBatch = jest.spyOn(database, 'runBatch');
      const clock = {now: () => new Date(2027, 0, 5, 11, 20)};
      const data = await renderHook(() => useTodoData({database, clock, deviceName: 'Test Mac'}));
      const quickAdd = parseQuickAdd('Call bank', {now: clock.now(), lists: [], plainText: []});

      expect(await changed(() => data.current.actions.add(quickAdd, () => {}))).toBeNull();

      expect(data.current.error?.message).toBe('unable to open database file');
      expect(runBatch).not.toHaveBeenCalled();
    });
  });

  it('ticks a task and opens it again', async () => {
    const {data} = await renderTodoData(({createTask}) => createTask({day: TODAY}));
    const firstTask = () => data.current.agenda!.planned[0];

    await changed(() => data.current.actions.toggleDone(firstTask()));
    expect(firstTask().status).toBe('done');

    await changed(() => data.current.actions.toggleDone(firstTask()));
    expect(firstTask().status).toBe('open');
  });

  it('moves every overdue task to today', async () => {
    const {data} = await renderTodoData(async ({createTask}) => {
      await createTask({title: 'one', day: YESTERDAY});
      await createTask({title: 'two', day: '2027-01-02'});
    });

    await changed(() => data.current.actions.moveOverdueToToday());

    expect(data.current.agenda?.overdue).toEqual([]);
    expect(titles(data.current.agenda?.planned).sort()).toEqual(['one', 'two']);
  });

  it('tries a failed tick again', async () => {
    const {database, data} = await renderTodoData(({createTask}) => createTask({day: TODAY}));
    failNext(database, 'runBatch', 'database is locked');

    await changed(() => data.current.actions.toggleDone(data.current.agenda!.planned[0]));
    expect(data.current.error?.message).toBe('database is locked');

    await act(async () => data.current.error?.retry());
    expect(data.current.error).toBeNull();
    expect(data.current.agenda?.planned[0].status).toBe('done');
  });

  describe('reading', () => {
    it('never puts back an older state when a slow read ends after a newer one', async () => {
      const {database, data} = await renderTodoData(({createTask}) => createTask({title: 'Call bank', day: TODAY}));
      const {query} = database;
      let endSlowRead = () => {};
      const slowReadMayEnd = new Promise<void>(resolve => {
        endSlowRead = resolve;
      });
      const isPlannedRead = (sql: string) => sql.includes('day BETWEEN');
      let plannedReads = 0;
      jest.spyOn(database, 'query').mockImplementation(async (sql, params) => {
        const rows = await query(sql, params);
        if (isPlannedRead(sql) && ++plannedReads === 1) {
          await slowReadMayEnd;
        }
        return rows as never;
      });

      let slowReload = Promise.resolve();
      await act(async () => {
        slowReload = data.current.reload();
        while (plannedReads === 0) {
          await Promise.resolve();
        }
        await data.current.actions.toggleDone(data.current.agenda!.planned[0]);
      });
      expect(data.current.agenda?.planned[0].status).toBe('done');

      await act(async () => {
        endSlowRead();
        await slowReload;
      });
      expect(data.current.agenda?.planned[0].status).toBe('done');
    });

    it('keeps a failed change in sight when a reload succeeds', async () => {
      const {database, data, add} = await renderTodoData();
      failNext(database, 'runBatch', 'database is locked');
      await add('Call bank');

      await act(() => data.current.reload());

      expect(data.current.error?.message).toBe('database is locked');
    });

    it('keeps the tasks on screen when reading them again fails', async () => {
      const {database, data} = await renderTodoData(({createTask}) => createTask({title: 'Call bank', day: TODAY}));
      failNext(database, 'query', 'disk I/O error');

      await act(() => data.current.reload());

      expect(data.current.error?.message).toBe('disk I/O error');
      expect(titles(data.current.agenda?.planned)).toEqual(['Call bank']);
    });
  });
});
