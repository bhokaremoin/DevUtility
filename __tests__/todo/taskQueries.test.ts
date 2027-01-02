import {describe, expect, it} from '@jest/globals';
import {getOverdue, getTasksBetween, getUndated, searchCompleted} from '../../src/tools/todo/core/taskQueries';
import {createTodoFixture} from '../../src/tools/todo/core/testing/createTodoFixture';

const titles = (tasks: Array<{title: string}>) => tasks.map(task => task.title);

describe('todo queries', () => {
  it('lists open and done tasks of the days asked for, by day and start time', async () => {
    const {database, tasks, createTask} = await createTodoFixture();
    await createTask({title: 'before', day: '2027-01-03'});
    await createTask({title: 'tuesday late', day: '2027-01-05', startMinute: 900});
    await createTask({title: 'tuesday untimed', day: '2027-01-05'});
    const done = await createTask({title: 'monday done', day: '2027-01-04'});
    const deleted = await createTask({title: 'deleted', day: '2027-01-04'});
    await createTask({title: 'after', day: '2027-01-06'});
    await tasks.complete(done.id);
    await tasks.remove(deleted.id);

    const found = await getTasksBetween(database, '2027-01-04', '2027-01-05');

    expect(titles(found)).toEqual(['monday done', 'tuesday untimed', 'tuesday late']);
  });

  it('counts as overdue only open tasks of earlier days', async () => {
    const {database, tasks, createTask} = await createTodoFixture();
    await createTask({title: 'yesterday', day: '2027-01-04'});
    await createTask({title: 'today', day: '2027-01-05'});
    await createTask({title: 'undated'});
    const done = await createTask({title: 'done', day: '2027-01-04'});
    await tasks.complete(done.id);

    expect(titles(await getOverdue(database, '2027-01-05'))).toEqual(['yesterday']);
  });

  it('lists open and done tasks without a day', async () => {
    const {database, tasks, createTask} = await createTodoFixture();
    await createTask({title: 'open'});
    await createTask({title: 'planned', day: '2027-01-05'});
    const done = await createTask({title: 'done'});
    const deleted = await createTask({title: 'deleted'});
    await tasks.complete(done.id);
    await tasks.remove(deleted.id);

    expect(titles(await getUndated(database))).toEqual(['open', 'done']);
  });

  it('searches the titles and notes of done tasks, ignoring case, latest done first', async () => {
    const {database, tasks, createTask, setNow} = await createTodoFixture();
    const byTitle = await createTask({title: 'Call BANK'});
    const byNotes = await createTask({title: 'Errand', notes: 'Go to the Bank'});
    const other = await createTask({title: 'Buy milk'});
    await createTask({title: 'bank still open'});
    await tasks.complete(byTitle.id);
    setNow(new Date(2027, 0, 5, 12, 0));
    await tasks.complete(byNotes.id);
    await tasks.complete(other.id);

    expect(titles(await searchCompleted(database, 'bank'))).toEqual(['Errand', 'Call BANK']);
    expect(titles(await searchCompleted(database, 'éclair'))).toEqual([]);
  });

  it('treats a percent sign as text', async () => {
    const {database, tasks, createTask} = await createTodoFixture();
    const percent = await createTask({title: 'Raise by 5%'});
    const plain = await createTask({title: 'Raise by 50'});
    await tasks.complete(percent.id);
    await tasks.complete(plain.id);

    expect(titles(await searchCompleted(database, '5%'))).toEqual(['Raise by 5%']);
  });

  it('ignores the case of letters outside English', async () => {
    const {database, tasks, createTask} = await createTodoFixture();
    const task = await createTask({title: 'Éclair order'});
    await tasks.complete(task.id);

    expect(titles(await searchCompleted(database, 'éclair'))).toEqual(['Éclair order']);
  });

  it('leaves skipped tasks out of the completed ones and the days', async () => {
    const {database, createTask} = await createTodoFixture();
    const task = await createTask({day: '2027-01-04'});
    await database.runBatch([{sql: "UPDATE tasks SET status = 'skipped' WHERE id = ?", params: [task.id]}]);

    expect(await searchCompleted(database, '')).toEqual([]);
    expect(await getTasksBetween(database, '2027-01-04', '2027-01-04')).toEqual([]);
    expect(await getOverdue(database, '2027-01-05')).toEqual([]);
  });
});
