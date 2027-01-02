import {describe, expect, it} from '@jest/globals';
import {TaskActions} from '../../src/tools/todo/core/taskActions';
import {
  getDeleted,
  getHistory,
  getOverdue,
  getTask,
  getTasksBetween,
  getUndated,
  searchCompleted,
} from '../../src/tools/todo/core/taskQueries';
import {createTodoFixture, PERSONAL, WORK} from '../../src/tools/todo/core/testing/createTodoFixture';

const schedule = (day: string | null, startMinute: number | null) => JSON.stringify({day, startMinute});
const beforeStart = {kind: 'beforeStart', minutes: 10} as const;
const atTime = {kind: 'at', day: '2027-01-05', minute: 540} as const;

describe('creating a task', () => {
  it('stores the fields with defaults and one created entry', async () => {
    const {database, createTask} = await createTodoFixture();

    const task = await createTask({title: '  Call bank  '});

    expect(await getTask(database, task.id)).toEqual(task);
    expect(task).toMatchObject({title: 'Call bank', notes: '', listId: WORK, day: null, reminder: null, status: 'open'});
    expect(await getHistory(database, task.id)).toEqual([
      expect.objectContaining({kind: 'created', deviceName: 'Test Mac', isAutomatic: false, changedAt: task.createdAt}),
    ]);
  });

  it.each([
    ['an empty title', {title: '   '}, 'A task needs a title.'],
    ['a start time without a day', {startMinute: 600}, 'Set a day first.'],
    ['a duration without a start time', {day: '2027-01-05', durationMinutes: 30}, 'Set a start time first.'],
    ['a reminder before a start time that is not set', {reminder: beforeStart}, 'Set a start time first.'],
  ])('refuses %s', async (_problem, fields, message) => {
    const {database, createTask} = await createTodoFixture();

    await expect(createTask(fields)).rejects.toThrow(message);
    expect(await getUndated(database)).toEqual([]);
  });
});

describe('updating a task', () => {
  it('records a change of day and start time as one move', async () => {
    const {tasks, createTask, changesOf} = await createTodoFixture();
    const task = await createTask({day: '2027-01-04', startMinute: 1080});

    await tasks.update(task.id, {day: '2027-01-05', startMinute: null});

    expect((await changesOf(task.id)).slice(1)).toEqual([
      ['moved', null, schedule('2027-01-04', 1080), schedule('2027-01-05', null)],
    ]);
  });

  it('records the old and new value of each other field', async () => {
    const {database, tasks, createTask, changesOf} = await createTodoFixture();
    const task = await createTask({day: '2027-01-05', startMinute: 600});

    await tasks.update(task.id, {
      title: 'Call bank about loan',
      notes: 'Ask for Ana',
      listId: PERSONAL,
      durationMinutes: 45,
      reminder: beforeStart,
      isImportant: true,
    });

    expect((await changesOf(task.id)).slice(1)).toEqual([
      ['changed', 'title', 'Call bank', 'Call bank about loan'],
      ['changed', 'notes', '', 'Ask for Ana'],
      ['changed', 'listId', WORK, PERSONAL],
      ['changed', 'durationMinutes', null, '45'],
      ['changed', 'reminder', null, JSON.stringify(beforeStart)],
      ['changed', 'isImportant', '0', '1'],
    ]);
    expect(await getTask(database, task.id)).toMatchObject({notes: 'Ask for Ana', reminder: beforeStart, isImportant: true});
  });

  it('writes nothing when the saved values are the same', async () => {
    const {database, tasks, setNow, createTask, changesOf} = await createTodoFixture();
    const task = await createTask({day: '2027-01-05', startMinute: 600, reminder: beforeStart});
    setNow(new Date(2027, 0, 5, 12, 0));

    await tasks.update(task.id, {title: 'Call bank ', day: '2027-01-05', reminder: {minutes: 10, kind: 'beforeStart'}});

    expect(await changesOf(task.id)).toHaveLength(1);
    expect((await getTask(database, task.id))?.updatedAt).toBe(task.updatedAt);
  });

  it('keeps one entry for an editing session, from the first old value to the last new one', async () => {
    const {database, tasks, setNow, createTask, changesOf} = await createTodoFixture();
    const task = await createTask();

    await tasks.update(task.id, {title: 'Call bank ab'}, 'session-1');
    setNow(new Date(2027, 0, 5, 11, 21));
    await tasks.update(task.id, {title: 'Call bank about loan'}, 'session-1');

    expect((await changesOf(task.id)).slice(1)).toEqual([['changed', 'title', 'Call bank', 'Call bank about loan']]);
    expect((await getHistory(database, task.id))[0].changedAt).toBe(new Date(2027, 0, 5, 11, 21).toISOString());
  });

  it('removes the entry of an editing session that ends where it started, and records a later change again', async () => {
    const {tasks, createTask, changesOf} = await createTodoFixture();
    const task = await createTask();

    await tasks.update(task.id, {title: 'Call bank ab'}, 'session-1');
    await tasks.update(task.id, {title: 'Call bank'}, 'session-1');
    expect(await changesOf(task.id)).toHaveLength(1);

    await tasks.update(task.id, {title: 'Call mum'}, 'session-1');
    expect((await changesOf(task.id)).slice(1)).toEqual([['changed', 'title', 'Call bank', 'Call mum']]);
  });

  it('keeps separate entries for separate editing sessions', async () => {
    const {tasks, createTask, changesOf} = await createTodoFixture();
    const task = await createTask();

    await tasks.update(task.id, {title: 'First'}, 'session-1');
    await tasks.update(task.id, {title: 'Second'}, 'session-2');

    expect(await changesOf(task.id)).toHaveLength(3);
  });

  describe('when something else changes the field between two saves of a session', () => {
    const movedFrom = (from: string, to: string) => ['moved', null, schedule(from, null), schedule(to, null)];

    const sessionThenMoveToToday = async () => {
      const fixture = await createTodoFixture();
      const task = await fixture.createTask({day: '2027-01-04'});
      await fixture.tasks.update(task.id, {day: '2027-01-03'}, 'session-1');
      await fixture.tasks.moveToToday([task.id]);
      return {...fixture, task};
    };

    it('records the next save as a change from the value it replaced', async () => {
      const {tasks, task, changesOf} = await sessionThenMoveToToday();

      await tasks.update(task.id, {day: '2027-01-08'}, 'session-1');

      expect((await changesOf(task.id)).slice(1)).toEqual([
        movedFrom('2027-01-04', '2027-01-03'),
        movedFrom('2027-01-03', '2027-01-05'),
        movedFrom('2027-01-05', '2027-01-08'),
      ]);
    });

    it('keeps the entries when the next save returns to where the session started', async () => {
      const {tasks, task, changesOf} = await sessionThenMoveToToday();

      await tasks.update(task.id, {day: '2027-01-04'}, 'session-1');

      expect((await changesOf(task.id)).slice(1)).toEqual([
        movedFrom('2027-01-04', '2027-01-03'),
        movedFrom('2027-01-03', '2027-01-05'),
        movedFrom('2027-01-05', '2027-01-04'),
      ]);
    });

    it('starts a new entry even if the field is back at the session value, and merges later saves into it', async () => {
      const {tasks, task, changesOf} = await sessionThenMoveToToday();
      await tasks.update(task.id, {day: '2027-01-03'});

      await tasks.update(task.id, {day: '2027-01-08'}, 'session-1');
      await tasks.update(task.id, {day: '2027-01-09'}, 'session-1');

      expect((await changesOf(task.id)).slice(1)).toEqual([
        movedFrom('2027-01-04', '2027-01-03'),
        movedFrom('2027-01-03', '2027-01-05'),
        movedFrom('2027-01-05', '2027-01-03'),
        movedFrom('2027-01-03', '2027-01-09'),
      ]);
    });
  });

  it('clears what depends on the day when the day is cleared', async () => {
    const {tasks, createTask, changesOf} = await createTodoFixture();
    const task = await createTask({day: '2027-01-05', startMinute: 600, durationMinutes: 30, reminder: beforeStart});

    const updated = await tasks.update(task.id, {day: null});

    expect(updated).toMatchObject({day: null, startMinute: null, durationMinutes: null, reminder: null});
    expect((await changesOf(task.id)).slice(1).map(([kind, field]) => field ?? kind)).toEqual([
      'moved',
      'durationMinutes',
      'reminder',
    ]);
  });

  it('clears the duration and a reminder before the start when the start time is cleared', async () => {
    const {tasks, createTask} = await createTodoFixture();
    const task = await createTask({day: '2027-01-05', startMinute: 600, durationMinutes: 30, reminder: beforeStart});

    const updated = await tasks.update(task.id, {startMinute: null});

    expect(updated).toMatchObject({day: '2027-01-05', durationMinutes: null, reminder: null});
  });

  it('keeps a reminder at a chosen time when the day is cleared', async () => {
    const {tasks, createTask} = await createTodoFixture();
    const task = await createTask({day: '2027-01-05', startMinute: 600, reminder: atTime});

    const updated = await tasks.update(task.id, {day: null});

    expect(updated.reminder).toEqual(atTime);
  });

  it('refuses an emptied title and leaves the old one', async () => {
    const {database, tasks, createTask, changesOf} = await createTodoFixture();
    const task = await createTask();

    await expect(tasks.update(task.id, {title: ' '})).rejects.toThrow('A task needs a title.');

    expect((await getTask(database, task.id))?.title).toBe('Call bank');
    expect(await changesOf(task.id)).toHaveLength(1);
  });

  it('refuses a duration on a task without a start time', async () => {
    const {tasks, createTask} = await createTodoFixture();
    const task = await createTask({day: '2027-01-05'});

    await expect(tasks.update(task.id, {durationMinutes: 30})).rejects.toThrow('Set a start time first.');
  });

  it('counts only changes away from a set day as moves', async () => {
    const {tasks, createTask} = await createTodoFixture();
    const task = await createTask();

    const planned = await tasks.update(task.id, {day: '2027-01-05'});
    const timed = await tasks.update(task.id, {startMinute: 600});
    const moved = await tasks.update(task.id, {day: '2027-01-06'});
    const unplanned = await tasks.update(task.id, {day: null});

    expect([planned, timed, moved, unplanned].map(each => each.timesMoved)).toEqual([0, 0, 1, 2]);
  });

  it('rejects a task that does not exist', async () => {
    const {tasks} = await createTodoFixture();

    await expect(tasks.update('no-such-task', {title: 'x'})).rejects.toThrow('That task no longer exists.');
  });

  it('records the right old values for two updates made without waiting', async () => {
    const {tasks, createTask, changesOf} = await createTodoFixture();
    const task = await createTask();

    await Promise.all([tasks.update(task.id, {title: 'First'}), tasks.update(task.id, {title: 'Second'})]);

    expect((await changesOf(task.id)).slice(1)).toEqual([
      ['changed', 'title', 'Call bank', 'First'],
      ['changed', 'title', 'First', 'Second'],
    ]);
  });

  it('runs the next action after a rejected one', async () => {
    const {tasks, createTask} = await createTodoFixture();
    const task = await createTask();

    const refused = tasks.update(task.id, {title: ''});
    const accepted = tasks.update(task.id, {title: 'Second'});

    await expect(refused).rejects.toThrow('A task needs a title.');
    await expect(accepted).resolves.toMatchObject({title: 'Second'});
  });

  it('leaves the task and its history unchanged when the batch fails', async () => {
    const {database, createTask, changesOf} = await createTodoFixture();
    const task = await createTask();
    const failingTasks = new TaskActions(
      {
        query: (sql, params) => database.query(sql, params),
        // Only a batch that writes history fails, so a task saved in a batch of its own would stay changed.
        runBatch: statements => {
          const writesHistory = statements.some(statement => statement.sql.includes('task_history'));
          const failure = {sql: 'INSERT INTO missing_table VALUES (1)', params: []};
          return database.runBatch(writesHistory ? [...statements, failure] : statements);
        },
      },
      {now: () => new Date()},
      'Test Mac',
    );

    await expect(failingTasks.update(task.id, {title: 'Second'})).rejects.toThrow('missing_table');

    expect((await getTask(database, task.id))?.title).toBe('Call bank');
    expect(await changesOf(task.id)).toHaveLength(1);
  });
});

describe('finishing and deleting a task', () => {
  it('records completing, reopening and completing again', async () => {
    const {database, tasks, createTask, changesOf} = await createTodoFixture();
    const task = await createTask();

    await tasks.complete(task.id);
    await tasks.reopen(task.id);
    expect(await getTask(database, task.id)).toMatchObject({status: 'open', doneAt: null});
    await tasks.complete(task.id);

    expect(await getTask(database, task.id)).toMatchObject({status: 'done', doneAt: new Date(2027, 0, 5, 11, 20).toISOString()});
    expect((await changesOf(task.id)).slice(1).map(([kind]) => kind)).toEqual(['completed', 'reopened', 'completed']);
  });

  it('brings a deleted done task back as done', async () => {
    const {database, tasks, createTask, changesOf} = await createTodoFixture();
    const task = await createTask();
    await tasks.complete(task.id);

    await tasks.remove(task.id);
    expect(await getDeleted(database)).toEqual([expect.objectContaining({id: task.id, status: 'deleted'})]);
    expect(await searchCompleted(database, '')).toEqual([]);
    await tasks.restore(task.id);

    expect(await getTask(database, task.id)).toMatchObject({status: 'done'});
    expect((await changesOf(task.id)).slice(1).map(([kind]) => kind)).toEqual(['completed', 'deleted', 'restored']);
  });

  it('does nothing when an action does not fit the task', async () => {
    const {database, tasks, createTask, changesOf} = await createTodoFixture();
    const task = await createTask();

    await tasks.reopen(task.id);
    await tasks.restore(task.id);
    await tasks.purge(task.id);
    await tasks.complete(task.id);
    await tasks.complete(task.id);

    expect(await getTask(database, task.id)).toMatchObject({status: 'done', title: 'Call bank'});
    expect(await changesOf(task.id)).toHaveLength(2);
  });

  it('leaves only an empty marker of a task removed for good', async () => {
    const {database, tasks, createTask} = await createTodoFixture();
    const task = await createTask({notes: 'Secret', day: '2027-01-04', startMinute: 600});
    await tasks.remove(task.id);

    await tasks.purge(task.id);

    const markers = await database.query('SELECT title, notes, deleted_at FROM tasks');
    expect(markers).toEqual([{title: '', notes: '', deleted_at: new Date(2027, 0, 5, 11, 20).toISOString()}]);
    expect(await database.query('SELECT * FROM task_history')).toEqual([]);
    expect(await getTask(database, task.id)).toBeNull();
    expect(await getDeleted(database)).toEqual([]);
    expect(await getTasksBetween(database, '2027-01-01', '2027-01-31')).toEqual([]);
    expect(await getOverdue(database, '2027-01-05')).toEqual([]);
    expect(await getUndated(database)).toEqual([]);
    expect(await searchCompleted(database, '')).toEqual([]);
  });
});

describe('moving tasks to today', () => {
  it('keeps a start time still ahead and clears a passed one with its duration', async () => {
    const {tasks, createTask, changesOf} = await createTodoFixture();
    const later = await createTask({day: '2027-01-04', startMinute: 900, durationMinutes: 30});
    const passed = await createTask({day: '2027-01-04', startMinute: 540, durationMinutes: 30, reminder: beforeStart});

    await tasks.moveToToday([later.id, passed.id]);

    expect((await changesOf(later.id)).slice(1)).toEqual([
      ['moved', null, schedule('2027-01-04', 900), schedule('2027-01-05', 900)],
    ]);
    expect((await changesOf(passed.id)).slice(1)).toEqual([
      ['moved', null, schedule('2027-01-04', 540), schedule('2027-01-05', null)],
      ['changed', 'durationMinutes', '30', null],
      ['changed', 'reminder', JSON.stringify(beforeStart), null],
    ]);
  });

  it('leaves a task already on today as it is', async () => {
    const {tasks, createTask, changesOf} = await createTodoFixture();
    const task = await createTask({day: '2027-01-05', startMinute: 540});

    await tasks.moveToToday([task.id]);

    expect(await changesOf(task.id)).toHaveLength(1);
  });
});

describe('snoozing a task', () => {
  const snoozedTask = async () => {
    const fixture = await createTodoFixture();
    const task = await fixture.createTask({day: '2027-01-05', startMinute: 600, reminder: beforeStart});
    await fixture.tasks.snooze(task.id, 10);
    return {...fixture, task};
  };

  it('remembers when to ring again without a history entry', async () => {
    const {database, task, changesOf} = await snoozedTask();

    expect((await getTask(database, task.id))?.snoozedUntil).toBe(new Date(2027, 0, 5, 11, 30).toISOString());
    expect(await changesOf(task.id)).toHaveLength(1);
  });

  it.each([
    ['completing', (tasks: TaskActions, id: string) => tasks.complete(id)],
    ['deleting', (tasks: TaskActions, id: string) => tasks.remove(id)],
    ['changing the day', (tasks: TaskActions, id: string) => tasks.update(id, {day: '2027-01-06'})],
    ['changing the start time', (tasks: TaskActions, id: string) => tasks.update(id, {startMinute: 660})],
    ['changing the reminder', (tasks: TaskActions, id: string) => tasks.update(id, {reminder: atTime})],
  ])('forgets the snooze on %s', async (_change, change) => {
    const {database, tasks, task} = await snoozedTask();

    await change(tasks, task.id);

    expect((await getTask(database, task.id))?.snoozedUntil).toBeNull();
  });

  it('keeps the snooze when only the title changes', async () => {
    const {database, tasks, task} = await snoozedTask();

    await tasks.update(task.id, {title: 'Call mum'});

    expect((await getTask(database, task.id))?.snoozedUntil).not.toBeNull();
  });
});
