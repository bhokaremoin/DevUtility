import {describe, expect, it, jest} from '@jest/globals';
import type {Database, SqlValue} from '../../src/tools/todo/core/database';
import {createId, derivedId} from '../../src/tools/todo/core/ids';
import {NewerDatabaseError, prepareDatabase} from '../../src/tools/todo/core/schema';
import {createTestDatabase} from '../../src/tools/todo/core/testing/createTestDatabase';

const NOW = '2027-01-02T10:00:00.000Z';

const listNames = async (database: Database) =>
  (await database.query<{name: string}>('SELECT name FROM lists ORDER BY position')).map(list => list.name);

const insertTask = (database: Database, columns: Record<string, SqlValue>) => {
  const task = {id: createId(), title: 'Call bank', list_id: derivedId('list', 'work'), created_at: NOW, updated_at: NOW, ...columns};
  const names = Object.keys(task);
  return database.runBatch([
    {sql: `INSERT INTO tasks (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`, params: Object.values(task)},
  ]);
};

describe('todo database', () => {
  it('creates the four tables', async () => {
    const database = await createTestDatabase();

    const tables = await database.query<{name: string}>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");

    expect(tables.map(table => table.name)).toEqual(['lists', 'task_history', 'task_series', 'tasks']);
  });

  it('starts with exactly the Work and Personal lists however often it is prepared', async () => {
    const database = await createTestDatabase();

    await prepareDatabase(database);

    expect(await listNames(database)).toEqual(['Work', 'Personal']);
  });

  it('does not restore the name of a renamed starting list', async () => {
    const database = await createTestDatabase();
    await database.runBatch([{sql: 'UPDATE lists SET name = ? WHERE name = ?', params: ['Office', 'Work']}]);

    await prepareDatabase(database);

    expect(await listNames(database)).toEqual(['Office', 'Personal']);
  });

  it('refuses a database made by a newer version and leaves it as it is', async () => {
    const database = await createTestDatabase();
    await database.runBatch([{sql: 'PRAGMA user_version = 99', params: []}]);
    const runBatch = jest.spyOn(database, 'runBatch');

    await expect(prepareDatabase(database)).rejects.toBeInstanceOf(NewerDatabaseError);

    expect(runBatch).not.toHaveBeenCalled();
  });

  it('gives the starting lists the same ids on every device', async () => {
    const database = await createTestDatabase();

    const lists = await database.query<{id: string}>('SELECT id FROM lists ORDER BY position');

    expect(lists.map(list => list.id)).toEqual([derivedId('list', 'work'), derivedId('list', 'personal')]);
  });

  it('writes nothing from a batch whose second statement fails', async () => {
    const database = await createTestDatabase();

    const batch = database.runBatch([
      {sql: 'UPDATE lists SET name = ? WHERE name = ?', params: ['Office', 'Work']},
      {sql: 'INSERT INTO missing_table VALUES (1)', params: []},
    ]);

    await expect(batch).rejects.toThrow('missing_table');
    expect(await listNames(database)).toEqual(['Work', 'Personal']);
  });

  it('accepts a task with a day, start time and duration', async () => {
    const database = await createTestDatabase();

    await expect(insertTask(database, {day: '2027-01-04', start_minute: 1439, duration_minutes: 30})).resolves.toBeUndefined();
  });

  it.each([
    ['an unknown status', {status: 'paused'}],
    ['a start time before midnight', {day: '2027-01-04', start_minute: -1}],
    ['a start time past the end of the day', {day: '2027-01-04', start_minute: 1440}],
    ['a start time without a day', {start_minute: 600}],
    ['a duration of zero', {day: '2027-01-04', start_minute: 600, duration_minutes: 0}],
    ['a duration without a start time', {day: '2027-01-04', duration_minutes: 30}],
  ])('rejects %s', async (_problem, columns) => {
    const database = await createTestDatabase();

    await expect(insertTask(database, columns)).rejects.toThrow('CHECK constraint failed');
  });

  it('rejects a task in a list that does not exist', async () => {
    const database = await createTestDatabase();

    await expect(insertTask(database, {list_id: 'no-such-list'})).rejects.toThrow('FOREIGN KEY constraint failed');
  });
});

describe('todo ids', () => {
  it('makes version 4 ids from Math.random, without the crypto global', () => {
    const random = jest.spyOn(Math, 'random').mockReturnValue(0);

    expect(createId()).toBe('00000000-0000-4000-8000-000000000000');

    random.mockRestore();
  });

  it('derives the same version 5 id from the same parts', () => {
    expect(derivedId('a', 'b')).toBe(derivedId('a', 'b'));
    expect(derivedId('a', 'b')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-/);
  });

  // Every device must agree on these ids, and stored ones never change: update the code, not this test.
  it('keeps the id of an occurrence the same forever', () => {
    expect(derivedId('0b9f6a52-7c1d-4e38-9a64-d25e81f03b7c', '2027-01-08')).toBe('a611b6e8-c482-5e12-9d48-3c4283b8d392');
  });

  it('derives different ids when the same text is split differently', () => {
    expect(derivedId('a', 'b')).not.toBe(derivedId('ab'));
  });
});
