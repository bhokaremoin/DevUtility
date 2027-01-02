import {describe, expect, it, jest} from '@jest/globals';
import type {Database} from '../../src/tools/todo/core/database';
import {createTestDatabase} from '../../src/tools/todo/core/testing/createTestDatabase';
import {prepareOnce} from '../../src/tools/todo/prepareOnce';

const versionReads = (database: Database) =>
  (jest.mocked(database.query)).mock.calls.filter(([sql]) => sql === 'PRAGMA user_version').length;

describe('preparing the database', () => {
  it('happens once, however many roots ask for it', async () => {
    const database = await createTestDatabase();
    jest.spyOn(database, 'query');

    await Promise.all([prepareOnce(database), prepareOnce(database)]);
    await prepareOnce(database);

    expect(versionReads(database)).toBe(1);
  });

  it('is tried again after it failed', async () => {
    const database = await createTestDatabase();
    jest.spyOn(database, 'query').mockRejectedValueOnce(new Error('unable to open database file'));

    await expect(prepareOnce(database)).rejects.toThrow('unable to open database file');
    await expect(prepareOnce(database)).resolves.toBeUndefined();
  });

  it('says so when a newer version of the app made the database', async () => {
    const database = await createTestDatabase();
    await database.runBatch([{sql: 'PRAGMA user_version = 99', params: []}]);

    await expect(prepareOnce(database)).rejects.toThrow('This todo list was made by a newer version of DevUtility.');
  });
});
