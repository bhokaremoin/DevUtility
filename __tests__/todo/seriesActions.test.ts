import {describe, expect, it} from '@jest/globals';
import type {Database} from '../../src/tools/todo/core/database';
import {addDays} from '../../src/tools/todo/core/days';
import {SeriesActions} from '../../src/tools/todo/core/seriesActions';
import {TaskActions} from '../../src/tools/todo/core/taskActions';
import {
  getHistory,
  getOverdue,
  getTask,
  getTasksBetween,
  isStillRepeating,
  previewsBetween,
} from '../../src/tools/todo/core/taskQueries';
import {createTodoFixture, PERSONAL, WORK} from '../../src/tools/todo/core/testing/createTodoFixture';
import type {RepeatRule} from '../../src/tools/todo/core/types';

// January 2027: the 4th is a Monday, the 8th a Friday. The fixture's clock stands at Tuesday the 5th.
const TODAY = '2027-01-05';
const DAILY: RepeatRule = {kind: 'daily'};
const MONDAYS: RepeatRule = {kind: 'weekdays', weekdays: [1]};
const FRIDAYS: RepeatRule = {kind: 'weekdays', weekdays: [5]};
const MONDAYS_AND_WEDNESDAYS: RepeatRule = {kind: 'weekdays', weekdays: [1, 3]};
const beforeStart = {kind: 'beforeStart', minutes: 10} as const;

interface OccurrenceRow {
  id: string;
  occurrence_day: string;
  day: string | null;
  title: string;
  status: string;
}

async function createSeriesFixture() {
  const fixture = await createTodoFixture();
  const {database, series} = fixture;

  /** Every task of any state, purged ones included. */
  const allTasks = () =>
    database.query<OccurrenceRow>('SELECT id, occurrence_day, day, title, status FROM tasks ORDER BY occurrence_day, day');

  return {
    ...fixture,
    allTasks,
    createRepeating: (rule: RepeatRule, day: string, fields = {}) =>
      series.createRepeating({title: 'Gym', listId: WORK, day, ...fields}, rule),
    async statuses() {
      return (await allTasks()).map(task => `${task.occurrence_day} ${task.status}`);
    },
    async occurrenceOn(day: string) {
      const task = (await allTasks()).find(each => each.occurrence_day === day);
      if (!task) {
        throw new Error(`No occurrence on ${day}`);
      }
      return task;
    },
    async previewDays(lastDay: string, today = TODAY) {
      return (await previewsBetween(database, '2027-01-01', lastDay, today)).map(preview => preview.day);
    },
  };
}

/** Lets reads through and fails every batch after applying nothing, as a full disk would. */
const failingWrites = (database: Database): Database => ({
  query: (sql, params) => database.query(sql, params),
  runBatch: statements => database.runBatch([...statements, {sql: 'INSERT INTO missing_table VALUES (1)', params: []}]),
});

describe('starting a repeat', () => {
  it('makes the task the first occurrence and records the repeat', async () => {
    const {database, series, createTask, changesOf, previewDays} = await createSeriesFixture();
    const task = await createTask({day: '2027-01-08', startMinute: 600});

    await series.startRepeating(task.id, FRIDAYS);

    expect(await getTask(database, task.id)).toMatchObject({occurrenceDay: '2027-01-08', seriesId: expect.any(String)});
    expect((await changesOf(task.id)).slice(1)).toEqual([['changed', 'repeat', null, JSON.stringify(FRIDAYS)]]);
    expect(await previewDays('2027-01-22')).toEqual(['2027-01-15', '2027-01-22']);
  });

  it('keeps the day of a task the rule does not hit', async () => {
    const {database, series, createTask, previewDays} = await createSeriesFixture();
    const task = await createTask({day: '2027-01-06'});

    await series.startRepeating(task.id, FRIDAYS);

    expect((await getTask(database, task.id))?.day).toBe('2027-01-06');
    expect(await previewDays('2027-01-15')).toEqual(['2027-01-08', '2027-01-15']);
  });

  it('refuses a task without a day, one that already repeats, and a rule without weekdays', async () => {
    const {series, createTask, createRepeating} = await createSeriesFixture();
    const undated = await createTask();
    const planned = await createTask({day: TODAY});
    const repeating = await createRepeating(DAILY, TODAY);

    await expect(series.startRepeating(undated.id, DAILY)).rejects.toThrow('Set a day first.');
    await expect(series.startRepeating(repeating.id, DAILY)).rejects.toThrow('This task already repeats.');
    await expect(series.startRepeating(planned.id, {kind: 'weekdays', weekdays: []})).rejects.toThrow(
      'Choose at least one weekday.',
    );
  });

  it('creates a repeating task on the first day the rule hits', async () => {
    const {database, createRepeating, changesOf, previewDays} = await createSeriesFixture();

    const task = await createRepeating(FRIDAYS, TODAY, {title: ' Gym ', startMinute: 600, durationMinutes: 60});

    expect(task).toMatchObject({title: 'Gym', day: '2027-01-08', occurrenceDay: '2027-01-08', startMinute: 600});
    expect(await getTask(database, task.id)).toEqual(task);
    expect((await changesOf(task.id)).map(([kind]) => kind)).toEqual(['created']);
    expect(await previewDays('2027-01-15')).toEqual(['2027-01-15']);
  });

  it('leaves nothing of a repeating task that cannot be written completely', async () => {
    const {database} = await createSeriesFixture();
    const clock = {now: () => new Date()};
    const failing = failingWrites(database);
    const series = new SeriesActions(failing, clock, 'Test Mac', new TaskActions(failing, clock, 'Test Mac'));

    await expect(series.createRepeating({title: 'Gym', listId: WORK, day: TODAY}, DAILY)).rejects.toThrow('missing_table');

    expect(await database.query('SELECT id FROM task_series')).toEqual([]);
    expect(await database.query('SELECT id FROM tasks')).toEqual([]);
  });
});

describe('rolling a series forward', () => {
  it('skips the missed days of a daily task and opens today', async () => {
    const {database, series, createRepeating, statuses, occurrenceOn} = await createSeriesFixture();
    await createRepeating(DAILY, '2027-01-04', {startMinute: 600});

    await series.rollForward('2027-01-07');

    expect(await statuses()).toEqual(['2027-01-04 skipped', '2027-01-05 skipped', '2027-01-06 skipped', '2027-01-07 open']);
    expect(await getOverdue(database, '2027-01-07')).toEqual([]);
    const historyOn = async (day: string) =>
      (await getHistory(database, (await occurrenceOn(day)).id)).map(entry => [entry.kind, entry.isAutomatic]);
    expect(await historyOn('2027-01-04')).toEqual([
      ['skipped', true],
      ['created', false],
    ]);
    expect(await historyOn('2027-01-05')).toEqual([
      ['skipped', true],
      ['created', true],
    ]);
    expect(await historyOn('2027-01-07')).toEqual([['created', true]]);
    expect(await getTasksBetween(database, '2027-01-07', '2027-01-07')).toEqual([
      expect.objectContaining({title: 'Gym', startMinute: 600, listId: WORK}),
    ]);
  });

  it('changes nothing the second time', async () => {
    const {database, series, createRepeating} = await createSeriesFixture();
    await createRepeating(DAILY, '2027-01-04');
    const everything = async () => [await database.query('SELECT * FROM tasks'), await database.query('SELECT * FROM task_history')];
    await series.rollForward('2027-01-07');
    const afterFirst = await everything();

    await series.rollForward('2027-01-07');

    expect(await everything()).toEqual(afterFirst);
  });

  it('keeps a missed weekly task overdue until its next day comes', async () => {
    const {database, series, createRepeating, statuses} = await createSeriesFixture();
    const task = await createRepeating(FRIDAYS, '2027-01-08');

    await series.rollForward('2027-01-09');
    expect((await getOverdue(database, '2027-01-09')).map(each => each.id)).toEqual([task.id]);
    await series.rollForward('2027-01-14');
    expect(await statuses()).toEqual(['2027-01-08 open']);

    await series.rollForward('2027-01-15');
    expect(await statuses()).toEqual(['2027-01-08 skipped', '2027-01-15 open']);
  });

  it('keeps an occurrence moved past the next one open until its new day has passed', async () => {
    const {series, tasks, createRepeating, statuses} = await createSeriesFixture();
    const task = await createRepeating(FRIDAYS, '2027-01-08');
    await tasks.update(task.id, {day: '2027-01-18'});

    await series.rollForward('2027-01-18');
    expect(await statuses()).toEqual(['2027-01-08 open', '2027-01-15 open']);

    await series.rollForward('2027-01-19');
    expect(await statuses()).toEqual(['2027-01-08 skipped', '2027-01-15 open']);
  });

  it('keeps a weekly occurrence moved to Monday open until the next Friday', async () => {
    const {series, tasks, createRepeating, statuses} = await createSeriesFixture();
    const task = await createRepeating(FRIDAYS, '2027-01-08');
    await tasks.update(task.id, {day: '2027-01-11'});

    await series.rollForward('2027-01-12');
    expect(await statuses()).toEqual(['2027-01-08 open']);

    await series.rollForward('2027-01-15');
    expect(await statuses()).toEqual(['2027-01-08 skipped', '2027-01-15 open']);
  });

  it('keeps an occurrence open whose day was cleared', async () => {
    const {database, series, tasks, createRepeating, statuses} = await createSeriesFixture();
    const task = await createRepeating(FRIDAYS, '2027-01-08');

    await tasks.update(task.id, {day: null});
    await series.rollForward('2027-01-15');

    expect(await statuses()).toEqual(['2027-01-08 open', '2027-01-15 open']);
    expect((await getTask(database, task.id))?.day).toBeNull();
  });

  it('creates nothing for a Friday done on Thursday until the following Friday', async () => {
    const {series, tasks, createRepeating, statuses} = await createSeriesFixture();
    const task = await createRepeating(FRIDAYS, '2027-01-01');
    await tasks.complete(task.id);
    const friday = await series.createFromPreview(task.seriesId!, '2027-01-08');
    await tasks.complete(friday.id);

    await series.rollForward('2027-01-14');
    expect(await statuses()).toEqual(['2027-01-01 done', '2027-01-08 done']);

    await series.rollForward('2027-01-15');
    expect(await statuses()).toEqual(['2027-01-01 done', '2027-01-08 done', '2027-01-15 open']);
  });

  it.each(['deleted', 'removed for good'])('does not bring back an occurrence that was %s', async how => {
    const {series, tasks, createRepeating, allTasks, occurrenceOn} = await createSeriesFixture();
    await createRepeating(DAILY, '2027-01-04');
    await series.rollForward(TODAY);
    const todays = await occurrenceOn(TODAY);
    await tasks.remove(todays.id);
    if (how === 'removed for good') {
      await tasks.purge(todays.id);
    }

    await series.rollForward(TODAY);

    expect((await allTasks()).map(task => [task.occurrence_day, task.status])).toEqual([
      ['2027-01-04', 'skipped'],
      [TODAY, 'deleted'],
    ]);
  });

  it('fills the days before an occurrence that was created ahead of time', async () => {
    const {series, createRepeating, statuses} = await createSeriesFixture();
    const task = await createRepeating(DAILY, '2027-01-04');
    await series.createFromPreview(task.seriesId!, '2027-01-07');

    await series.rollForward('2027-01-07');

    expect(await statuses()).toEqual(['2027-01-04 skipped', '2027-01-05 skipped', '2027-01-06 skipped', '2027-01-07 open']);
  });

  it('can skip an occurrence again after it was reopened', async () => {
    const {database, series, tasks, createRepeating} = await createSeriesFixture();
    const task = await createRepeating(DAILY, '2027-01-04');
    await series.rollForward(TODAY);
    await tasks.reopen(task.id);

    await series.rollForward(TODAY);

    expect((await getHistory(database, task.id)).map(entry => entry.kind)).toEqual(['skipped', 'reopened', 'skipped', 'created']);
  });

  it('produces the same tasks and entries on two devices', async () => {
    const devices = [await createSeriesFixture(), await createSeriesFixture()];
    const [first, second] = devices;
    const task = await first.createRepeating(DAILY, '2027-01-04');
    // What sync will do: the second device gets the series and its first occurrence.
    for (const table of ['task_series', 'tasks', 'task_history']) {
      for (const row of await first.database.query<Record<string, string | number | null>>(`SELECT * FROM ${table}`)) {
        const names = Object.keys(row);
        await second.database.runBatch([
          {sql: `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`, params: Object.values(row)},
        ]);
      }
    }

    const idsAfterRollingForward = [];
    for (const {database, series} of devices) {
      await series.rollForward('2027-01-07');
      idsAfterRollingForward.push({
        tasks: await database.query('SELECT id FROM tasks ORDER BY id'),
        entries: await database.query('SELECT id FROM task_history ORDER BY id'),
      });
    }

    expect(idsAfterRollingForward[0].tasks).toHaveLength(4);
    expect(idsAfterRollingForward[0].tasks).toContainEqual({id: task.id});
    expect(idsAfterRollingForward[1]).toEqual(idsAfterRollingForward[0]);
  });

  it('runs with other writes at the same time without creating a day twice', async () => {
    const {series, createRepeating, statuses} = await createSeriesFixture();
    const task = await createRepeating(DAILY, '2027-01-04');

    await Promise.all([series.rollForward(TODAY), series.createFromPreview(task.seriesId!, TODAY), series.rollForward(TODAY)]);

    expect(await statuses()).toEqual(['2027-01-04 skipped', '2027-01-05 open']);
  });
});

describe('previews', () => {
  it('shows the values new occurrences start with', async () => {
    const {database, createRepeating} = await createSeriesFixture();
    const task = await createRepeating(FRIDAYS, '2027-01-08', {startMinute: 600, durationMinutes: 45});

    expect(await previewsBetween(database, '2027-01-11', '2027-01-17', TODAY)).toEqual([
      {seriesId: task.seriesId, day: '2027-01-15', title: 'Gym', listId: WORK, startMinute: 600, durationMinutes: 45, reminder: null},
    ]);
  });

  it('leaves out today, earlier days and days that have an occurrence in any state', async () => {
    const {series, tasks, createRepeating, previewDays} = await createSeriesFixture();
    const task = await createRepeating(DAILY, '2027-01-02');
    const purged = await series.createFromPreview(task.seriesId!, '2027-01-07');
    await tasks.remove(purged.id);
    await tasks.purge(purged.id);
    const moved = await series.createFromPreview(task.seriesId!, '2027-01-09');
    await tasks.update(moved.id, {day: '2027-01-20'});

    expect(await previewDays('2027-01-10')).toEqual(['2027-01-06', '2027-01-08', '2027-01-10']);
  });

  it('becomes a task once, and only on a day the series has', async () => {
    const {series, tasks, createRepeating} = await createSeriesFixture();
    const task = await createRepeating(FRIDAYS, '2027-01-08');
    const created = await series.createFromPreview(task.seriesId!, '2027-01-15');

    expect(await series.createFromPreview(task.seriesId!, '2027-01-15')).toEqual(created);
    await expect(series.createFromPreview(task.seriesId!, '2027-01-16')).rejects.toThrow('The task does not repeat on that day.');
    await tasks.remove(created.id);
    await expect(series.createFromPreview(task.seriesId!, '2027-01-15')).rejects.toThrow('That task no longer exists.');
  });
});

describe('changing one occurrence', () => {
  it('leaves the series as it is', async () => {
    const {database, tasks, createRepeating} = await createSeriesFixture();
    const task = await createRepeating(FRIDAYS, '2027-01-08');

    await tasks.update(task.id, {title: 'Swim', day: '2027-01-09'});

    expect(await previewsBetween(database, '2027-01-08', '2027-01-15', TODAY)).toEqual([
      expect.objectContaining({title: 'Gym', day: '2027-01-15'}),
    ]);
  });
});

describe('changing this and future occurrences', () => {
  /** Mondays 4, 11 and 18 January: two done, the third open. */
  const threeMondays = async () => {
    const fixture = await createSeriesFixture();
    const first = await fixture.createRepeating(MONDAYS, '2027-01-04');
    await fixture.tasks.complete(first.id);
    await fixture.series.rollForward('2027-01-11');
    await fixture.tasks.complete((await fixture.occurrenceOn('2027-01-11')).id);
    await fixture.series.rollForward('2027-01-18');
    return {...fixture, first, third: await fixture.occurrenceOn('2027-01-18')};
  };

  it('renames from the changed one on and ends the old series the day before', async () => {
    const {database, series, first, third, allTasks, changesOf} = await threeMondays();

    await series.updateThisAndFuture(third.id, {title: 'Swim'});
    expect((await changesOf(third.id)).slice(1)).toEqual([['changed', 'title', 'Gym', 'Swim']]);
    await series.rollForward('2027-01-25');

    expect((await allTasks()).map(task => [task.occurrence_day, task.title])).toEqual([
      ['2027-01-04', 'Gym'],
      ['2027-01-11', 'Gym'],
      ['2027-01-18', 'Swim'],
      ['2027-01-25', 'Swim'],
    ]);
    expect(await database.query('SELECT last_day FROM task_series WHERE id = ?', [first.seriesId])).toEqual([
      {last_day: '2027-01-17'},
    ]);
  });

  it('writes nothing when nothing changes', async () => {
    const {database, series, third, changesOf} = await threeMondays();

    await series.updateThisAndFuture(third.id, {title: 'Gym', day: '2027-01-18', rule: MONDAYS});

    expect(await database.query('SELECT id FROM task_series')).toHaveLength(1);
    expect(await changesOf(third.id)).toHaveLength(1);
  });

  it('passes on only what was changed, not what this occurrence had of its own', async () => {
    const {database, series, tasks, third} = await threeMondays();
    await tasks.update(third.id, {title: 'Gym with Ana'});

    await series.updateThisAndFuture(third.id, {startMinute: 600, listId: PERSONAL});

    expect(await getTask(database, third.id)).toMatchObject({title: 'Gym with Ana', startMinute: 600});
    expect(await previewsBetween(database, '2027-01-19', '2027-01-25', '2027-01-18')).toEqual([
      expect.objectContaining({title: 'Gym', startMinute: 600, listId: PERSONAL}),
    ]);
  });

  it('keeps the days when this occurrence was moved on its own before', async () => {
    const {series, tasks, third, previewDays} = await threeMondays();
    await tasks.update(third.id, {day: '2027-01-20'});

    await series.updateThisAndFuture(third.id, {title: 'Swim'});

    expect(await previewDays('2027-02-01', '2027-01-18')).toEqual(['2027-01-25', '2027-02-01']);
  });

  it('follows a weekly task to its new weekday', async () => {
    const {database, series, third, changesOf, previewDays} = await threeMondays();

    await series.updateThisAndFuture(third.id, {day: '2027-01-22'});

    expect(await getTask(database, third.id)).toMatchObject({day: '2027-01-22', occurrenceDay: '2027-01-22'});
    expect(await previewDays('2027-02-05', '2027-01-18')).toEqual(['2027-01-29', '2027-02-05']);
    expect((await changesOf(third.id)).slice(1).map(([kind, field]) => field ?? kind)).toEqual(['moved', 'repeat']);
    expect((await changesOf(third.id))[2]).toEqual(['changed', 'repeat', JSON.stringify(MONDAYS), JSON.stringify(FRIDAYS)]);
  });

  it.each([
    ['monthly', {kind: 'monthly', dayOfMonth: 5} as const, '2027-01-07', '2027-02-28', ['2027-02-07']],
    ['daily', DAILY, '2027-01-07', '2027-01-09', ['2027-01-08', '2027-01-09']],
    ['several weekdays', MONDAYS_AND_WEDNESDAYS, '2027-01-07', '2027-01-13', ['2027-01-11', '2027-01-13']],
  ])('maps a moved day onto a %s rule', async (_name, rule, newDay, lastDay, days) => {
    const {series, createRepeating, previewDays} = await createSeriesFixture();
    const task = await createRepeating(rule, TODAY);
    await series.updateThisAndFuture(task.id, {day: newDay});

    expect(await previewDays(lastDay)).toEqual(days);
  });

  it('uses a new rule from the changed occurrence on', async () => {
    const {series, third, changesOf, previewDays} = await threeMondays();

    await series.updateThisAndFuture(third.id, {rule: DAILY});

    expect(await previewDays('2027-01-20', '2027-01-18')).toEqual(['2027-01-19', '2027-01-20']);
    expect((await changesOf(third.id)).slice(1)).toEqual([
      ['changed', 'repeat', JSON.stringify(MONDAYS), JSON.stringify(DAILY)],
    ]);
  });

  it('stops the repeat when the day is cleared', async () => {
    const {database, series, third, changesOf, previewDays} = await threeMondays();

    await series.updateThisAndFuture(third.id, {day: null});

    expect(await getTask(database, third.id)).toMatchObject({day: null, seriesId: null, status: 'open'});
    expect(await previewDays('2027-02-28', '2027-01-18')).toEqual([]);
    expect((await changesOf(third.id)).slice(1).map(([kind, field]) => field ?? kind)).toEqual(['moved', 'repeat']);
    await expect(series.updateThisAndFuture(third.id, {title: 'Swim'})).rejects.toThrow('This task does not repeat.');
  });

  it('also changes later occurrences that are open already, without adding a second one on their day', async () => {
    const {database, series, tasks, third, previewDays, allTasks} = await threeMondays();
    const later = await series.createFromPreview((await getTask(database, third.id))!.seriesId!, '2027-01-25');
    await tasks.update(later.id, {notes: 'Bring shoes'});

    await series.updateThisAndFuture(third.id, {title: 'Swim', durationMinutes: null});

    expect(await getTask(database, later.id)).toMatchObject({
      title: 'Swim',
      notes: 'Bring shoes',
      day: '2027-01-25',
      seriesId: (await getTask(database, third.id))?.seriesId,
    });
    expect(await previewDays('2027-02-01', '2027-01-18')).toEqual(['2027-02-01']);
    await series.rollForward('2027-01-25');
    expect((await allTasks()).filter(task => task.occurrence_day === '2027-01-25')).toHaveLength(1);
  });

  it('keeps a later occurrence undated when the others get a start time', async () => {
    const {database, series, tasks, third} = await threeMondays();
    const later = await series.createFromPreview((await getTask(database, third.id))!.seriesId!, '2027-01-25');
    await tasks.update(later.id, {day: null});

    await series.updateThisAndFuture(third.id, {startMinute: 600, durationMinutes: 30, reminder: beforeStart, title: 'Swim'});

    expect(await getTask(database, later.id)).toMatchObject({title: 'Swim', day: null, startMinute: null, reminder: null});
  });

  it('moves later open occurrences the new days do not have to Deleted', async () => {
    const {database, series, third, previewDays} = await threeMondays();
    const later = await series.createFromPreview((await getTask(database, third.id))!.seriesId!, '2027-01-25');

    await series.updateThisAndFuture(third.id, {day: '2027-01-22'});

    expect(await getTask(database, later.id)).toMatchObject({status: 'deleted', seriesId: null});
    expect(await previewDays('2027-01-31', '2027-01-18')).toEqual(['2027-01-29']);
  });

  it('repeats once a day when a future occurrence of a daily task is moved earlier', async () => {
    const {series, createRepeating, previewDays} = await createSeriesFixture();
    const task = await createRepeating(DAILY, TODAY);
    const later = await series.createFromPreview(task.seriesId!, '2027-01-09');

    await series.updateThisAndFuture(later.id, {day: '2027-01-07'});

    expect(await previewDays('2027-01-11')).toEqual(['2027-01-06', '2027-01-08', '2027-01-09', '2027-01-10', '2027-01-11']);
  });

  it('keeps one occurrence on the day when a daily task is moved onto a later open one', async () => {
    const {database, series, createRepeating, previewDays} = await createSeriesFixture();
    const task = await createRepeating(DAILY, TODAY);
    const tomorrow = await series.createFromPreview(task.seriesId!, '2027-01-06');

    await series.updateThisAndFuture(task.id, {day: '2027-01-06'});

    expect((await getTasksBetween(database, '2027-01-06', '2027-01-06')).map(each => each.id)).toEqual([task.id]);
    expect(await getTask(database, tomorrow.id)).toMatchObject({status: 'deleted'});
    expect(await previewDays('2027-01-08')).toEqual(['2027-01-07', '2027-01-08']);
  });

  it('reaches the future ones that an earlier change had split off', async () => {
    const {database, series, createRepeating} = await createSeriesFixture();
    const task = await createRepeating(DAILY, TODAY);
    const tomorrow = await series.createFromPreview(task.seriesId!, '2027-01-06');
    await series.updateThisAndFuture(tomorrow.id, {title: 'Swim'});

    await series.updateThisAndFuture(task.id, {startMinute: 600});

    const previews = await previewsBetween(database, TODAY, '2027-01-08', TODAY);
    expect(previews.map(({day, title, startMinute}) => [day, title, startMinute])).toEqual([
      ['2027-01-07', 'Swim', 600],
      ['2027-01-08', 'Swim', 600],
    ]);
    expect(await getTask(database, tomorrow.id)).toMatchObject({title: 'Swim', startMinute: 600});
  });

  it('leaves no days before the new first day when it is moved past a part split off earlier', async () => {
    const {series, createRepeating, previewDays} = await createSeriesFixture();
    const task = await createRepeating(DAILY, TODAY);
    const later = await series.createFromPreview(task.seriesId!, '2027-01-07');
    await series.updateThisAndFuture(later.id, {title: 'Swim'});

    await series.updateThisAndFuture(task.id, {day: '2027-01-09'});

    expect(await previewDays('2027-01-11')).toEqual(['2027-01-10', '2027-01-11']);
  });

  it('still skips a missed occurrence when the next one belongs to the series split off after it', async () => {
    const {database, series, createRepeating, statuses} = await createSeriesFixture();
    const task = await createRepeating(DAILY, TODAY);
    const tomorrow = await series.createFromPreview(task.seriesId!, '2027-01-06');
    await series.updateThisAndFuture(tomorrow.id, {title: 'Swim'});

    await series.rollForward('2027-01-06');

    expect(await statuses()).toEqual(['2027-01-05 skipped', '2027-01-06 open']);
    expect(await getOverdue(database, '2027-01-06')).toEqual([]);
  });

  it('changes nothing when one of the changes is refused', async () => {
    const {database, series, third, allTasks} = await threeMondays();
    const before = await allTasks();

    await expect(series.updateThisAndFuture(third.id, {title: ' '})).rejects.toThrow('A task needs a title.');
    await expect(series.updateThisAndFuture(third.id, {day: null, rule: DAILY})).rejects.toThrow('Set a day first.');

    expect(await allTasks()).toEqual(before);
    expect(await database.query('SELECT id FROM task_series')).toHaveLength(1);
  });
});

describe('ending a repeat', () => {
  const weeklyWithNextCreated = async () => {
    const fixture = await createSeriesFixture();
    const task = await fixture.createRepeating(FRIDAYS, '2027-01-01');
    await fixture.tasks.complete(task.id);
    const current = await fixture.series.createFromPreview(task.seriesId!, '2027-01-08');
    const next = await fixture.series.createFromPreview(task.seriesId!, '2027-01-15');
    return {...fixture, current, next};
  };

  it('removes this and the open ones after it, and leaves no previews', async () => {
    const {series, current, previewDays, allTasks, changesOf} = await weeklyWithNextCreated();

    await series.removeThisAndFuture(current.id);
    await series.rollForward('2027-01-22');

    expect(await previewDays('2027-03-31')).toEqual([]);
    expect((await allTasks()).map(task => [task.day, task.status])).toEqual([
      ['2027-01-08', 'deleted'],
      ['2027-01-15', 'deleted'],
      ['2027-01-01', 'done'],
    ]);
    expect((await changesOf(current.id)).slice(1).map(([kind, field]) => field ?? kind)).toEqual(['repeat', 'deleted']);
  });

  it('brings a removed one back as a task that no longer repeats', async () => {
    const {database, series, tasks, current, previewDays} = await weeklyWithNextCreated();
    await series.removeThisAndFuture(current.id);

    await tasks.restore(current.id);

    expect(await getTask(database, current.id)).toMatchObject({status: 'open', seriesId: null, day: '2027-01-08'});
    await series.startRepeating(current.id, FRIDAYS);
    expect(await previewDays('2027-01-15')).toEqual(['2027-01-15']);
  });

  it('removes the future ones that an earlier change had split off', async () => {
    const {series, next, current, previewDays} = await weeklyWithNextCreated();
    await series.updateThisAndFuture(next.id, {title: 'Swim'});

    await series.removeThisAndFuture(current.id);

    expect(await previewDays('2027-03-31')).toEqual([]);
  });

  it('keeps the task itself when its repeat is stopped', async () => {
    const {database, series, current, next, changesOf, previewDays} = await weeklyWithNextCreated();

    await series.stopRepeating(current.id);
    await series.rollForward('2027-01-22');

    expect(await getTask(database, current.id)).toMatchObject({status: 'open', day: '2027-01-08', seriesId: null});
    expect(await getTask(database, next.id)).toMatchObject({status: 'deleted'});
    expect((await changesOf(current.id)).slice(1)).toEqual([['changed', 'repeat', JSON.stringify(FRIDAYS), null]]);
    expect(await previewDays(addDays('2027-01-08', 60))).toEqual([]);
  });
});

describe('the text of an ended repeat', () => {
  /** Daily from Monday 4 January as "Gym"; from Friday the 8th on, a part of its own called "Swim". */
  const splitOnFriday = async () => {
    const fixture = await createSeriesFixture();
    const {database, series} = fixture;
    const monday = await fixture.createRepeating(DAILY, '2027-01-04', {notes: 'Locker 12'});
    const friday = await series.createFromPreview(monday.seriesId!, '2027-01-08');
    await series.updateThisAndFuture(friday.id, {title: 'Swim', notes: 'Goggles'});
    return {
      ...fixture,
      monday,
      friday,
      seriesTexts: () => database.query('SELECT title, notes FROM task_series ORDER BY first_day, last_day IS NULL, title'),
    };
  };
  const GYM = {title: 'Gym', notes: 'Locker 12'};
  const SWIM = {title: 'Swim', notes: 'Goggles'};
  const BLANK = {title: '', notes: ''};

  it('stays until the last day has passed, and while the repeat runs', async () => {
    const {series, seriesTexts} = await splitOnFriday();

    await series.rollForward('2027-01-07');
    expect(await seriesTexts()).toEqual([GYM, SWIM]);

    await series.rollForward('2027-01-08');
    expect(await seriesTexts()).toEqual([BLANK, SWIM]);
  });

  it('is still given to missed days created in the same run', async () => {
    const {series, seriesTexts, allTasks} = await splitOnFriday();

    await series.rollForward('2027-01-09');

    expect((await allTasks()).map(task => `${task.occurrence_day} ${task.title}`)).toEqual([
      '2027-01-04 Gym',
      '2027-01-05 Gym',
      '2027-01-06 Gym',
      '2027-01-07 Gym',
      '2027-01-08 Swim',
      '2027-01-09 Swim',
    ]);
    expect(await seriesTexts()).toEqual([BLANK, SWIM]);
  });

  it('is cleared once: a later run changes nothing', async () => {
    const {database, series, setNow} = await splitOnFriday();
    await series.rollForward('2027-01-08');
    const allSeries = await database.query('SELECT * FROM task_series');
    setNow(new Date(2027, 0, 8, 12, 0));

    await series.rollForward('2027-01-08');

    expect(await database.query('SELECT * FROM task_series')).toEqual(allSeries);
  });

  it.each([
    [{title: 'Run'}, {title: 'Run', notes: 'Locker 12', start_minute: null}],
    [{notes: 'Locker 7'}, {title: 'Gym', notes: 'Locker 7', start_minute: null}],
    [{startMinute: 600}, {title: 'Gym', notes: 'Locker 12', start_minute: 600}],
    [{day: '2027-01-03'}, {title: 'Gym', notes: 'Locker 12', start_minute: null}],
    [{rule: MONDAYS}, {title: 'Gym', notes: 'Locker 12', start_minute: null}],
  ])('comes from the edited occurrence when %j is changed for this and future ones', async (changes, expected) => {
    const {database, series, tasks, monday} = await splitOnFriday();
    await series.rollForward('2027-01-08');
    await tasks.reopen(monday.id);

    await series.updateThisAndFuture(monday.id, changes);

    const {seriesId} = (await getTask(database, monday.id))!;
    expect(seriesId).not.toBe(monday.seriesId);
    expect(await database.query('SELECT title, notes, start_minute, last_day FROM task_series WHERE id = ?', [seriesId])).toEqual([
      {...expected, last_day: '2027-01-07'},
    ]);
    await series.rollForward('2027-01-08');
    expect(await database.query('SELECT title, notes FROM task_series WHERE id = ?', [seriesId])).toEqual([BLANK]);
  });

  it('writes nothing for an edit of an ended repeat that changes nothing', async () => {
    const {database, series, monday} = await splitOnFriday();
    await series.rollForward('2027-01-08');

    await series.updateThisAndFuture(monday.id, {day: '2027-01-04', rule: DAILY});

    expect(await database.query('SELECT id FROM task_series')).toHaveLength(2);
  });

  it('of a running later part is its own when an old occurrence gets a start time for all future ones', async () => {
    const {database, series, monday, friday} = await splitOnFriday();
    await series.rollForward('2027-01-08');

    await series.updateThisAndFuture(monday.id, {startMinute: 600});

    expect(await getTask(database, friday.id)).toMatchObject({...SWIM, startMinute: 600});
    expect(await previewsBetween(database, '2027-01-09', '2027-01-09', '2027-01-08')).toEqual([
      expect.objectContaining({title: 'Swim', startMinute: 600}),
    ]);
  });

  it('comes from the edited occurrence for a later part that has ended too', async () => {
    const {database, series, monday, friday} = await splitOnFriday();
    const sunday = await series.createFromPreview((await getTask(database, friday.id))!.seriesId!, '2027-01-10');
    await series.updateThisAndFuture(sunday.id, {title: 'Run'});
    await series.rollForward('2027-01-11');

    await series.updateThisAndFuture(monday.id, {startMinute: 600});

    expect(await getTask(database, monday.id)).toMatchObject({title: 'Gym', startMinute: 600});
    expect(await getTask(database, friday.id)).toMatchObject(SWIM);
    expect(await previewsBetween(database, '2027-01-12', '2027-01-12', '2027-01-11')).toEqual([
      expect.objectContaining({title: 'Run', startMinute: 600}),
    ]);
  });

  it('is nowhere any more after every task was removed for good', async () => {
    const {database, series, tasks, createRepeating, allTasks} = await createSeriesFixture();
    const first = await createRepeating(DAILY, '2027-01-04', {title: 'Secret title', notes: 'Secret notes'});
    await series.rollForward('2027-01-06');
    await tasks.update(first.id, {title: 'Secret title, changed'});
    const last = (await allTasks()).find(task => task.occurrence_day === '2027-01-06')!;
    await series.removeThisAndFuture(last.id);
    await series.rollForward('2027-01-06');

    for (const task of await allTasks()) {
      await tasks.remove(task.id);
      await tasks.purge(task.id);
    }

    for (const table of ['tasks', 'task_series', 'task_history']) {
      expect(JSON.stringify(await database.query(`SELECT * FROM ${table}`))).not.toContain('Secret');
    }
  });
});

describe('changing the days from a finished occurrence', () => {
  it('leaves a skipped daily occurrence and the open one on the new day as they are', async () => {
    const {database, series, createRepeating, statuses, changesOf} = await createSeriesFixture();
    const skipped = await createRepeating(DAILY, '2027-01-04');
    await series.rollForward(TODAY);

    await series.updateThisAndFuture(skipped.id, {day: TODAY});
    await series.rollForward(TODAY);

    expect(await statuses()).toEqual(['2027-01-04 skipped', '2027-01-05 open']);
    expect(await changesOf(skipped.id)).toHaveLength(2);
    expect(await database.query('SELECT id FROM task_series')).toHaveLength(1);
  });

  const doneMonday = async () => {
    const fixture = await createSeriesFixture();
    const monday = await fixture.createRepeating(MONDAYS, '2027-01-04');
    await fixture.tasks.complete(monday.id);
    return {...fixture, monday};
  };

  it.each([{day: '2027-01-08'}, {rule: FRIDAYS}])('starts the new days after a done one with %j', async changes => {
    const {database, series, monday, changesOf, previewDays, statuses} = await doneMonday();

    await series.updateThisAndFuture(monday.id, changes);

    expect(await getTask(database, monday.id)).toMatchObject({day: '2027-01-04', status: 'done'});
    expect((await changesOf(monday.id)).slice(2)).toEqual([
      ['changed', 'repeat', JSON.stringify(MONDAYS), JSON.stringify(FRIDAYS)],
    ]);
    expect(await previewDays('2027-01-15')).toEqual(['2027-01-08', '2027-01-15']);
    await series.rollForward('2027-01-08');
    expect(await statuses()).toEqual(['2027-01-04 done', '2027-01-08 open']);
  });

  it('still changes the other fields of the done one', async () => {
    const {database, series, monday} = await doneMonday();

    await series.updateThisAndFuture(monday.id, {day: '2027-01-08', title: 'Swim', startMinute: 600});

    expect(await getTask(database, monday.id)).toMatchObject({title: 'Swim', startMinute: 600, day: '2027-01-04'});
    expect(await previewsBetween(database, '2027-01-08', '2027-01-08', TODAY)).toEqual([
      expect.objectContaining({title: 'Swim', startMinute: 600}),
    ]);
  });

  it('stops the repeat and keeps the day of the done one when the day is cleared', async () => {
    const {database, series, monday, previewDays} = await doneMonday();

    await series.updateThisAndFuture(monday.id, {day: null});

    expect(await getTask(database, monday.id)).toMatchObject({day: '2027-01-04', status: 'done', seriesId: null});
    expect(await previewDays('2027-02-28')).toEqual([]);
  });

  it('counts from the day a moved one was done on, and keeps the open one before that', async () => {
    const {database, series, tasks, monday, previewDays, statuses, occurrenceOn} = await doneMonday();
    await tasks.update(monday.id, {day: '2027-01-12'});
    await series.rollForward('2027-01-12');

    await series.updateThisAndFuture(monday.id, {rule: DAILY, title: 'Swim'});
    expect(await previewDays('2027-01-14', '2027-01-12')).toEqual(['2027-01-13', '2027-01-14']);
    await series.updateThisAndFuture(monday.id, {title: 'Run'});
    await series.rollForward('2027-01-12');

    expect(await statuses()).toEqual(['2027-01-04 done', '2027-01-11 open']);
    expect(await getTask(database, (await occurrenceOn('2027-01-11')).id)).toMatchObject({title: 'Run'});
    expect(await previewDays('2027-01-14', '2027-01-12')).toEqual(['2027-01-13', '2027-01-14']);
  });

  it('gives an undated done one no start time', async () => {
    const {database, series, tasks, monday} = await doneMonday();
    await tasks.update(monday.id, {day: null});

    await series.updateThisAndFuture(monday.id, {day: '2027-01-08', startMinute: 600, durationMinutes: 30});

    expect(await getTask(database, monday.id)).toMatchObject({day: null, startMinute: null});
    expect(await previewsBetween(database, '2027-01-08', '2027-01-08', TODAY)).toEqual([
      expect.objectContaining({startMinute: 600, durationMinutes: 30}),
    ]);
  });

  it('skips a done one that is reopened once the next new day comes', async () => {
    const {database, series, tasks, monday, statuses} = await doneMonday();
    await series.updateThisAndFuture(monday.id, {day: '2027-01-08'});
    await tasks.reopen(monday.id);

    await series.rollForward('2027-01-07');
    expect((await getOverdue(database, '2027-01-07')).map(task => task.id)).toEqual([monday.id]);
    await series.rollForward('2027-01-08');

    expect(await statuses()).toEqual(['2027-01-04 skipped', '2027-01-08 open']);
  });

  it('opens nothing in the past when the next one was done ahead of time', async () => {
    const {series, tasks, createRepeating, statuses, previewDays} = await createSeriesFixture();
    const monday = await createRepeating(MONDAYS, '2027-01-04');
    const next = await series.createFromPreview(monday.seriesId!, '2027-01-11');
    await tasks.complete(next.id);
    await series.rollForward('2027-01-11');

    await series.updateThisAndFuture(monday.id, {day: '2027-01-08'});
    await series.rollForward('2027-01-11');

    expect(await statuses()).toEqual(['2027-01-04 skipped', '2027-01-08 skipped', '2027-01-11 done']);
    expect(await previewDays('2027-01-15', '2027-01-11')).toEqual(['2027-01-15']);
  });
});

describe('a later open occurrence of an earlier part', () => {
  it('goes when a part with other weekdays is moved back over it', async () => {
    const {database, series, createRepeating, changesOf} = await createSeriesFixture();
    const first = await createRepeating(FRIDAYS, '2027-01-01');
    const friday = await series.createFromPreview(first.seriesId!, '2027-01-08');
    const next = await series.createFromPreview(first.seriesId!, '2027-01-15');
    await series.updateThisAndFuture(next.id, {rule: MONDAYS_AND_WEDNESDAYS});

    await series.updateThisAndFuture(next.id, {day: '2027-01-06'});

    expect(await getTask(database, friday.id)).toMatchObject({status: 'deleted', seriesId: null});
    expect((await changesOf(friday.id)).slice(1)).toEqual([
      ['changed', 'repeat', JSON.stringify(FRIDAYS), null],
      ['deleted', null, null, null],
    ]);
  });

  it('records the new rule when it still fits', async () => {
    const {series, createRepeating, changesOf, database} = await createSeriesFixture();
    const first = await createRepeating(FRIDAYS, '2027-01-01');
    const friday = await series.createFromPreview(first.seriesId!, '2027-01-08');
    const next = await series.createFromPreview(first.seriesId!, '2027-01-15');
    await series.updateThisAndFuture(next.id, {rule: DAILY});

    await series.updateThisAndFuture(next.id, {day: '2027-01-06'});

    expect(await getTask(database, friday.id)).toMatchObject({status: 'open'});
    expect((await changesOf(friday.id)).slice(1)).toEqual([
      ['changed', 'repeat', JSON.stringify(FRIDAYS), JSON.stringify(DAILY)],
    ]);
  });
});

describe('an occurrence of an ended repeat', () => {
  /** Only the 18th is deleted, the repeat is ended from the 11th on, then the 18th is restored. */
  const restoredAfter = async (end: 'stopRepeating' | 'removeThisAndFuture') => {
    const fixture = await createSeriesFixture();
    const {series, tasks} = fixture;
    const monday = await fixture.createRepeating(MONDAYS, '2027-01-04');
    const second = await series.createFromPreview(monday.seriesId!, '2027-01-11');
    const restored = await series.createFromPreview(monday.seriesId!, '2027-01-18');
    await tasks.remove(restored.id);
    await series[end](second.id);
    await tasks.restore(restored.id);
    return {...fixture, monday, restored: (await getTask(fixture.database, restored.id))!};
  };

  it.each(['stopRepeating', 'removeThisAndFuture'] as const)('no longer repeats when restored after %s', async end => {
    const {database, series, monday, restored} = await restoredAfter(end);

    expect(await isStillRepeating(database, restored, TODAY)).toBe(false);
    for (const change of [
      series.updateThisAndFuture(restored.id, {title: 'Swim'}),
      series.updateThisAndFuture(restored.id, {rule: DAILY}),
      series.stopRepeating(restored.id),
      series.removeThisAndFuture(restored.id),
    ]) {
      await expect(change).rejects.toThrow('This task no longer repeats.');
    }
    expect(await getTask(database, restored.id)).toEqual(restored);
    expect(await isStillRepeating(database, monday, TODAY)).toBe(true);
    expect(await isStillRepeating(database, monday, '2027-01-11')).toBe(false);
  });

  it('can start a repeat of its own', async () => {
    const {database, series, restored, previewDays, statuses, changesOf} = await restoredAfter('stopRepeating');

    await series.startRepeating(restored.id, DAILY);

    const restarted = (await getTask(database, restored.id))!;
    expect(await isStillRepeating(database, restarted, TODAY)).toBe(true);
    expect((await changesOf(restored.id)).slice(-1)).toEqual([['changed', 'repeat', null, JSON.stringify(DAILY)]]);
    expect(await previewDays('2027-01-20')).toEqual(['2027-01-19', '2027-01-20']);
    await series.rollForward('2027-01-19');
    expect((await statuses()).slice(-2)).toEqual(['2027-01-18 skipped', '2027-01-19 open']);
  });

  /** Daily from 4 to 6 January, stopped on the 7th, which is today. */
  const stoppedToday = async () => {
    const fixture = await createSeriesFixture();
    const {series, setNow} = fixture;
    await fixture.createRepeating(DAILY, '2027-01-04');
    setNow(new Date(2027, 0, 7, 11, 20));
    await series.rollForward('2027-01-07');
    await series.stopRepeating((await fixture.occurrenceOn('2027-01-07')).id);
    return fixture;
  };

  it('cannot bring a stopped repeat back by being moved', async () => {
    const {series, occurrenceOn, statuses} = await stoppedToday();
    const before = await statuses();

    await expect(
      series.updateThisAndFuture((await occurrenceOn('2027-01-06')).id, {day: '2027-01-05'}),
    ).rejects.toThrow('This task no longer repeats.');
    await series.rollForward('2027-01-07');

    expect(await statuses()).toEqual(before);
  });

  it.each(['before', 'after'])('is not created again by the old repeat once it started a new one %s rolling forward', async when => {
    const {database, series, occurrenceOn} = await stoppedToday();
    const sixth = await occurrenceOn('2027-01-06');
    if (when === 'after') {
      await series.rollForward('2027-01-07');
    }

    await series.startRepeating(sixth.id, FRIDAYS);
    await series.rollForward('2027-01-07');

    expect(await database.query("SELECT id FROM tasks WHERE day = '2027-01-06'")).toEqual([{id: sixth.id}]);
  });

  it('keeps the last day of a repeat that still runs until then', async () => {
    const {series, createRepeating, previewDays} = await createSeriesFixture();
    const task = await createRepeating(DAILY, TODAY);
    await series.stopRepeating((await series.createFromPreview(task.seriesId!, '2027-01-09')).id);

    await series.updateThisAndFuture(task.id, {title: 'Swim'});

    expect(await previewDays('2027-01-20')).toEqual(['2027-01-06', '2027-01-07', '2027-01-08']);
  });

  it('no longer repeats when the change moved it past the last day, which leaves no days ahead', async () => {
    const {database, series, createRepeating, occurrenceOn} = await createSeriesFixture();
    const first = await createRepeating(DAILY, TODAY);
    const sixth = await series.createFromPreview(first.seriesId!, '2027-01-06');
    await series.stopRepeating((await series.createFromPreview(first.seriesId!, '2027-01-09')).id);
    await series.updateThisAndFuture(sixth.id, {day: '2027-01-12'});

    const fifth = (await getTask(database, (await occurrenceOn(TODAY)).id))!;
    expect(await isStillRepeating(database, fifth, TODAY)).toBe(true);
    expect(await isStillRepeating(database, fifth, '2027-01-06')).toBe(false);
    expect(await isStillRepeating(database, (await getTask(database, sixth.id))!, TODAY)).toBe(false);
  });

  it('does not repeat if it never had', async () => {
    const {database, createTask} = await createSeriesFixture();

    expect(await isStillRepeating(database, await createTask({day: TODAY}), TODAY)).toBe(false);
  });
});

describe('the reminder of a repeating task', () => {
  const at = (day: string, minute: number) => ({kind: 'at', day, minute} as const);
  const NINE = 540;
  const SIX_PM = 1080;

  const createReminderFixture = async () => {
    const fixture = await createSeriesFixture();
    const {database} = fixture;
    return {
      ...fixture,
      reminderOf: async (id: string) => (await getTask(database, id))?.reminder,
      async previewReminders(lastDay: string, today = TODAY) {
        const previews = await previewsBetween(database, '2027-01-01', lastDay, today);
        return previews.map(preview => [preview.day, preview.reminder]);
      },
    };
  };

  /** Fridays from 8 January, each with a reminder on the Thursday before at 18:00. */
  const fridaysRemindedOnThursday = async () => {
    const fixture = await createReminderFixture();
    const friday = await fixture.createRepeating(FRIDAYS, '2027-01-08', {reminder: at('2027-01-07', SIX_PM)});
    return {...fixture, friday};
  };

  it('before the start is the same for every occurrence and preview', async () => {
    const {series, createRepeating, occurrenceOn, reminderOf, previewReminders} = await createReminderFixture();
    await createRepeating(DAILY, '2027-01-04', {startMinute: 600, reminder: beforeStart});

    await series.rollForward(TODAY);

    expect(await reminderOf((await occurrenceOn(TODAY)).id)).toEqual(beforeStart);
    expect(await previewReminders('2027-01-06')).toEqual([['2027-01-06', beforeStart]]);
  });

  it('at a chosen time comes at that time on the day of each occurrence and preview', async () => {
    const {series, createRepeating, occurrenceOn, reminderOf, previewReminders} = await createReminderFixture();
    const first = await createRepeating(DAILY, '2027-01-04', {reminder: at('2027-01-04', NINE)});

    await series.rollForward(TODAY);
    const ahead = await series.createFromPreview(first.seriesId!, '2027-01-06');

    expect(first.reminder).toEqual(at('2027-01-04', NINE));
    expect(await reminderOf((await occurrenceOn(TODAY)).id)).toEqual(at(TODAY, NINE));
    expect(ahead.reminder).toEqual(at('2027-01-06', NINE));
    expect(await previewReminders('2027-01-07')).toEqual([['2027-01-07', at('2027-01-07', NINE)]]);
  });

  it('keeps its distance to the day, also over the end of a month', async () => {
    const {previewReminders} = await fridaysRemindedOnThursday();

    expect((await previewReminders('2027-02-05')).slice(-2)).toEqual([
      ['2027-01-29', at('2027-01-28', SIX_PM)],
      ['2027-02-05', at('2027-02-04', SIX_PM)],
    ]);
  });

  // Clock changes in Los Angeles and in Auckland: the suite also runs in both zones.
  it.each([
    ['2027-03-14', '2027-03-13', '2027-03-21', '2027-03-20'],
    ['2027-11-07', '2027-11-06', '2027-11-14', '2027-11-13'],
    ['2027-04-04', '2027-04-03', '2027-04-11', '2027-04-10'],
    ['2027-09-26', '2027-09-25', '2027-10-03', '2027-10-02'],
  ])('keeps its distance when the clock changes on %s', async (day, reminderDay, nextDay, nextReminderDay) => {
    const {createRepeating, previewReminders} = await createReminderFixture();
    await createRepeating({kind: 'weekdays', weekdays: [0]}, day, {reminder: at(reminderDay, NINE)});

    expect(await previewReminders(nextDay)).toEqual([[nextDay, at(nextReminderDay, NINE)]]);
  });

  it('can come after the day', async () => {
    const {createRepeating, previewReminders} = await createReminderFixture();
    await createRepeating(FRIDAYS, '2027-01-08', {reminder: at('2027-01-09', NINE)});

    expect(await previewReminders('2027-01-15')).toEqual([['2027-01-15', at('2027-01-16', NINE)]]);
  });

  it('goes along when the first occurrence falls on a later day than asked for', async () => {
    const {createRepeating} = await createReminderFixture();

    const first = await createRepeating(FRIDAYS, TODAY, {reminder: at(TODAY, NINE)});

    expect(first).toMatchObject({day: '2027-01-08', reminder: at('2027-01-08', NINE)});
  });

  it('repeats from a task that starts to repeat', async () => {
    const {series, createTask, reminderOf, previewReminders} = await createReminderFixture();
    const task = await createTask({day: '2027-01-08', reminder: at('2027-01-07', SIX_PM)});

    await series.startRepeating(task.id, FRIDAYS);

    expect(await reminderOf(task.id)).toEqual(at('2027-01-07', SIX_PM));
    expect(await previewReminders('2027-01-15')).toEqual([['2027-01-15', at('2027-01-14', SIX_PM)]]);
  });

  it('is kept when another field changes for this and future ones', async () => {
    const {series, friday, reminderOf, previewReminders} = await fridaysRemindedOnThursday();
    const next = await series.createFromPreview(friday.seriesId!, '2027-01-15');

    await series.updateThisAndFuture(next.id, {title: 'Swim'});

    expect(await reminderOf(next.id)).toEqual(at('2027-01-14', SIX_PM));
    expect(await previewReminders('2027-01-22')).toEqual([['2027-01-22', at('2027-01-21', SIX_PM)]]);
  });

  it('moves along when the day moves for this and future ones', async () => {
    const {series, friday, reminderOf, previewReminders} = await fridaysRemindedOnThursday();

    await series.updateThisAndFuture(friday.id, {day: '2027-01-11'});

    expect(await reminderOf(friday.id)).toEqual(at('2027-01-10', SIX_PM));
    expect(await previewReminders('2027-01-18')).toEqual([['2027-01-18', at('2027-01-17', SIX_PM)]]);
  });

  it('keeps its distance under a new rule', async () => {
    const {series, friday, previewReminders} = await fridaysRemindedOnThursday();

    await series.updateThisAndFuture(friday.id, {rule: DAILY});

    expect(await previewReminders('2027-01-09')).toEqual([['2027-01-09', at('2027-01-08', SIX_PM)]]);
  });

  it('changes for this, later open and future ones, each by its own day', async () => {
    const {series, tasks, friday, reminderOf, previewReminders} = await fridaysRemindedOnThursday();
    const next = await series.createFromPreview(friday.seriesId!, '2027-01-15');
    await tasks.update(next.id, {day: '2027-01-16'});

    await series.updateThisAndFuture(friday.id, {reminder: at('2027-01-08', NINE)});

    expect(await reminderOf(friday.id)).toEqual(at('2027-01-08', NINE));
    expect(await reminderOf(next.id)).toEqual(at('2027-01-16', NINE));
    expect(await previewReminders('2027-01-22')).toEqual([['2027-01-22', at('2027-01-22', NINE)]]);
  });

  it('counts from the new day when day and reminder change together', async () => {
    const {series, friday, reminderOf, previewReminders} = await fridaysRemindedOnThursday();

    await series.updateThisAndFuture(friday.id, {day: '2027-01-11', reminder: at('2027-01-09', NINE)});

    expect(await reminderOf(friday.id)).toEqual(at('2027-01-09', NINE));
    expect(await previewReminders('2027-01-18')).toEqual([['2027-01-18', at('2027-01-16', NINE)]]);
  });

  it('can be removed from this and future ones', async () => {
    const {series, friday, reminderOf, previewReminders} = await fridaysRemindedOnThursday();
    const next = await series.createFromPreview(friday.seriesId!, '2027-01-15');

    await series.updateThisAndFuture(friday.id, {reminder: null});

    expect([await reminderOf(friday.id), await reminderOf(next.id)]).toEqual([null, null]);
    expect(await previewReminders('2027-01-22')).toEqual([['2027-01-22', null]]);
  });

  it('leaves a later occurrence without a day as it is', async () => {
    const {series, tasks, friday, reminderOf} = await fridaysRemindedOnThursday();
    const next = await series.createFromPreview(friday.seriesId!, '2027-01-15');
    await tasks.update(next.id, {day: null});

    await series.updateThisAndFuture(friday.id, {reminder: at('2027-01-08', NINE)});

    expect(await reminderOf(next.id)).toEqual(at('2027-01-14', SIX_PM));
  });

  it('stays where it was when only one occurrence moves, and the others keep theirs', async () => {
    const {tasks, friday, reminderOf, previewReminders} = await fridaysRemindedOnThursday();

    await tasks.update(friday.id, {day: '2027-01-09'});

    expect(await reminderOf(friday.id)).toEqual(at('2027-01-07', SIX_PM));
    expect(await previewReminders('2027-01-15')).toEqual([['2027-01-15', at('2027-01-14', SIX_PM)]]);
  });

  it('has the distance of the others again when one that moved alone moves with them', async () => {
    const {series, tasks, friday, reminderOf} = await fridaysRemindedOnThursday();
    await tasks.update(friday.id, {day: '2027-01-09'});

    await series.updateThisAndFuture(friday.id, {day: '2027-01-11'});

    expect(await reminderOf(friday.id)).toEqual(at('2027-01-10', SIX_PM));
  });

  it('keeps the distance this occurrence was given of its own when all of them move', async () => {
    const {series, tasks, friday, reminderOf, previewReminders} = await fridaysRemindedOnThursday();
    await tasks.update(friday.id, {day: '2027-01-09', reminder: at('2027-01-09', NINE)});

    await series.updateThisAndFuture(friday.id, {day: '2027-01-11'});

    expect(await reminderOf(friday.id)).toEqual(at('2027-01-11', NINE));
    expect(await previewReminders('2027-01-18')).toEqual([['2027-01-18', at('2027-01-17', SIX_PM)]]);
  });

  it('stays with a done occurrence that keeps its day', async () => {
    const {series, tasks, friday, reminderOf, previewReminders} = await fridaysRemindedOnThursday();
    await tasks.complete(friday.id);

    await series.updateThisAndFuture(friday.id, {day: '2027-01-11'});

    expect(await reminderOf(friday.id)).toEqual(at('2027-01-07', SIX_PM));
    expect(await previewReminders('2027-01-11')).toEqual([['2027-01-11', at('2027-01-10', SIX_PM)]]);
  });
});
