import {describe, expect, it} from '@jest/globals';
import {describeChange} from '../../src/tools/todo/core/historyText';
import {getHistory, getLists, getListsIncludingDeleted, getTask} from '../../src/tools/todo/core/taskQueries';
import {createTodoFixture, PERSONAL, WORK} from '../../src/tools/todo/core/testing/createTodoFixture';

const names = (lists: Array<{name: string}>) => lists.map(list => list.name);

describe('todo lists', () => {
  it('adds a list after the others', async () => {
    const {database, lists} = await createTodoFixture();

    const added = await lists.create('  Home  ', '#112233');

    expect(await getLists(database)).toEqual([expect.anything(), expect.anything(), added]);
    expect(added).toMatchObject({name: 'Home', color: '#112233', position: 2});
  });

  it('renames and recolors a list', async () => {
    const {database, lists} = await createTodoFixture();

    await lists.rename(WORK, 'Office');
    await lists.recolor(WORK, '#112233');

    expect((await getLists(database))[0]).toMatchObject({name: 'Office', color: '#112233'});
  });

  it('allows a list to change the case of its own name', async () => {
    const {database, lists} = await createTodoFixture();

    await lists.rename(WORK, 'WORK');

    expect(names(await getLists(database))).toEqual(['WORK', 'Personal']);
  });

  it('refuses a name another list has, whatever its case', async () => {
    const {database, lists} = await createTodoFixture();

    await expect(lists.create('work', '#112233')).rejects.toThrow('There is already a list called "work".');
    await expect(lists.rename(PERSONAL, 'Work ')).rejects.toThrow('There is already a list called "Work".');
    expect(names(await getLists(database))).toEqual(['Work', 'Personal']);
  });

  it('refuses an empty name', async () => {
    const {lists} = await createTodoFixture();

    await expect(lists.create(' ', '#112233')).rejects.toThrow('A list needs a name.');
    await expect(lists.rename(WORK, '')).rejects.toThrow('A list needs a name.');
  });

  it('allows the name of a deleted list again', async () => {
    const {database, lists} = await createTodoFixture();
    await lists.remove(WORK, PERSONAL);

    await lists.create('Work', '#112233');

    expect(names(await getLists(database))).toEqual(['Personal', 'Work']);
  });

  it('moves every task of a removed list, each with a list entry', async () => {
    const {database, tasks, lists, createTask, changesOf} = await createTodoFixture();
    const open = await createTask();
    const done = await createTask();
    const deleted = await createTask();
    const elsewhere = await createTask({listId: PERSONAL});
    await tasks.complete(done.id);
    await tasks.remove(deleted.id);

    await lists.remove(WORK, PERSONAL);

    for (const {id} of [open, done, deleted]) {
      expect((await getTask(database, id))?.listId).toBe(PERSONAL);
      expect((await changesOf(id)).at(-1)).toEqual(['changed', 'listId', WORK, PERSONAL]);
    }
    expect(await changesOf(elsewhere.id)).toHaveLength(1);
    expect(names(await getLists(database))).toEqual(['Personal']);
  });

  it('moves the repeating tasks of a removed list too', async () => {
    const {database, lists} = await createTodoFixture();
    await database.runBatch([
      {
        sql: `INSERT INTO task_series (id, repeat_rule, title, list_id, first_day, created_at, updated_at)
          VALUES ('series-1', '{"kind":"daily"}', 'Stand up', ?, '2027-01-05', '', '')`,
        params: [WORK],
      },
    ]);

    await lists.remove(WORK, PERSONAL);

    expect(await database.query('SELECT list_id FROM task_series')).toEqual([{list_id: PERSONAL}]);
  });

  it('keeps the history of a deleted list readable', async () => {
    const {database, lists, createTask} = await createTodoFixture();
    const task = await createTask();

    await lists.remove(WORK, PERSONAL);

    const [moved] = await getHistory(database, task.id);
    expect(describeChange(moved, await getListsIncludingDeleted(database))).toBe('List changed from Work to Personal');
  });

  it('refuses to remove the last list', async () => {
    const {database, lists} = await createTodoFixture();
    await lists.remove(WORK, PERSONAL);

    await expect(lists.remove(PERSONAL, WORK)).rejects.toThrow('Keep at least one list.');
    expect(names(await getLists(database))).toEqual(['Personal']);
  });

  it.each([
    ['the removed list itself', WORK],
    ['a list that does not exist', 'no-such-list'],
  ])('refuses to move tasks to %s', async (_target, moveTasksTo) => {
    const {database, lists} = await createTodoFixture();

    await expect(lists.remove(WORK, moveTasksTo)).rejects.toThrow('Choose another list for its tasks.');
    expect(names(await getLists(database))).toEqual(['Work', 'Personal']);
  });

  it('keeps each history an unbroken chain while editing sessions overlap other changes', async () => {
    const {database, tasks, lists, createTask} = await createTodoFixture();
    const home = await lists.create('Home', '#112233');
    const task = await createTask({day: '2027-01-04', startMinute: 540, durationMinutes: 30});
    const save = (changes: Parameters<typeof tasks.update>[1]) => tasks.update(task.id, changes, 'session-1');

    await save({listId: home.id, day: '2027-01-02', durationMinutes: 45});
    await tasks.moveToToday([task.id]);
    await lists.remove(home.id, PERSONAL);
    await save({listId: WORK, day: '2027-01-08', startMinute: 600, durationMinutes: 60});
    await save({listId: PERSONAL, day: '2027-01-02', durationMinutes: 15});
    await tasks.moveToToday([task.id]);
    await save({day: '2027-01-04', startMinute: 540, durationMinutes: 30, listId: WORK});

    const history = (await getHistory(database, task.id)).reverse();
    const chainOf = (key: string, first: string) => {
      const entries = history.filter(entry => (entry.field ?? entry.kind) === key);
      const oldValues = entries.map(entry => entry.oldValue);
      // Each entry starts where the one before it ended.
      expect(oldValues).toEqual([first, ...entries.slice(0, -1).map(entry => entry.newValue)]);
      return entries.at(-1)?.newValue;
    };
    const current = (await getTask(database, task.id))!;
    expect(chainOf('listId', WORK)).toBe(current.listId);
    expect(chainOf('durationMinutes', '30')).toBe(String(current.durationMinutes));
    expect(chainOf('moved', JSON.stringify({day: '2027-01-04', startMinute: 540}))).toBe(
      JSON.stringify({day: current.day, startMinute: current.startMinute}),
    );
  });

  it('waits its turn behind task changes on the same database', async () => {
    const {database, tasks, lists, createTask, changesOf} = await createTodoFixture();
    const task = await createTask();

    await Promise.all([tasks.update(task.id, {listId: PERSONAL}), lists.remove(WORK, PERSONAL)]);

    expect(await changesOf(task.id)).toHaveLength(2);
    expect((await getTask(database, task.id))?.listId).toBe(PERSONAL);
  });
});
