import {describe, expect, it} from '@jest/globals';
import {describeChange} from '../../src/tools/todo/core/historyText';
import {getHistory} from '../../src/tools/todo/core/taskQueries';
import {createTodoFixture, PERSONAL, WORK} from '../../src/tools/todo/core/testing/createTodoFixture';
import type {HistoryEntry, TaskList} from '../../src/tools/todo/core/types';

const LISTS: TaskList[] = [
  {id: WORK, name: 'Work', color: '#8CC4EE', position: 0},
  {id: PERSONAL, name: 'Personal', color: '#F0B58A', position: 1},
];

const entry = (change: Partial<HistoryEntry>): HistoryEntry => ({
  id: 'entry',
  taskId: 'task',
  kind: 'changed',
  field: null,
  oldValue: null,
  newValue: null,
  changedAt: '2027-01-05T10:00:00.000Z',
  deviceName: 'Test Mac',
  isAutomatic: false,
  ...change,
});

const moved = (from: [string | null, number | null], to: [string | null, number | null]) =>
  entry({
    kind: 'moved',
    oldValue: JSON.stringify({day: from[0], startMinute: from[1]}),
    newValue: JSON.stringify({day: to[0], startMinute: to[1]}),
  });

describe('todo history sentences', () => {
  it.each([
    [moved(['2027-01-04', 1080], ['2027-01-05', null]), 'Moved from Mon 4 Jan, 18:00 to Tue 5 Jan, no time'],
    [moved(['2027-01-04', null], ['2027-01-05', null]), 'Moved from Mon 4 Jan to Tue 5 Jan'],
    [moved(['2027-01-04', 545], ['2027-01-04', 600]), 'Moved from Mon 4 Jan, 09:05 to Mon 4 Jan, 10:00'],
    [moved(['2027-12-31', 0], [null, null]), 'Moved from Fri 31 Dec, 00:00 to no date'],
    [
      entry({field: 'title', oldValue: 'Call bank', newValue: 'Call bank about loan'}),
      'Title changed from "Call bank" to "Call bank about loan"',
    ],
    [entry({field: 'notes', oldValue: '', newValue: 'Ask'}), 'Notes added'],
    [entry({field: 'notes', oldValue: 'Ask', newValue: 'Ask Ana'}), 'Notes changed'],
    [entry({field: 'notes', oldValue: 'Ask', newValue: ''}), 'Notes cleared'],
    [entry({field: 'listId', oldValue: WORK, newValue: PERSONAL}), 'List changed from Work to Personal'],
    [entry({field: 'listId', oldValue: 'gone', newValue: PERSONAL}), 'List changed from a deleted list to Personal'],
    [entry({field: 'durationMinutes', newValue: '90'}), 'Duration changed from none to 1 h 30 min'],
    [entry({field: 'durationMinutes', oldValue: '45', newValue: '120'}), 'Duration changed from 45 min to 2 h'],
    [
      entry({field: 'reminder', newValue: '{"kind":"beforeStart","minutes":10}'}),
      'Reminder changed from none to 10 min before the start',
    ],
    [
      entry({
        field: 'reminder',
        oldValue: '{"kind":"beforeStart","minutes":0}',
        newValue: '{"kind":"at","day":"2027-01-05","minute":540}',
      }),
      'Reminder changed from at the start to on Tue 5 Jan at 09:00',
    ],
    [
      entry({field: 'reminder', newValue: '{"kind":"beforeStart","minutes":60}'}),
      'Reminder changed from none to 1 h before the start',
    ],
    [entry({field: 'isImportant', oldValue: '0', newValue: '1'}), 'Star added'],
    [entry({field: 'isImportant', oldValue: '1', newValue: '0'}), 'Star removed'],
    [
      entry({field: 'repeat', newValue: '{"kind":"weekdays","weekdays":[5]}'}),
      'Repeat changed from "Never" to "Every Fri"',
    ],
    [entry({field: 'repeat', oldValue: '{"kind":"daily"}'}), 'Repeat changed from "Every day" to "Never"'],
    [entry({kind: 'created'}), 'Created'],
    [entry({kind: 'completed'}), 'Done'],
    [entry({kind: 'reopened'}), 'Reopened'],
    [entry({kind: 'deleted'}), 'Deleted'],
    [entry({kind: 'restored'}), 'Restored'],
    [entry({kind: 'skipped'}), 'Skipped'],
    [entry({kind: 'skipped', isAutomatic: true}), 'Skipped automatically'],
  ])('reads %#', (change, sentence) => {
    expect(describeChange(change, LISTS)).toBe(sentence);
  });

  it('reads what the actions recorded, newest first', async () => {
    const {database, tasks, createTask} = await createTodoFixture();
    const task = await createTask({day: '2027-01-04', startMinute: 1080});
    await tasks.update(task.id, {day: '2027-01-05', startMinute: null});
    await tasks.update(task.id, {title: 'Call bank about loan'});

    const history = await getHistory(database, task.id);

    expect(history.map(change => describeChange(change, LISTS))).toEqual([
      'Title changed from "Call bank" to "Call bank about loan"',
      'Moved from Mon 4 Jan, 18:00 to Tue 5 Jan, no time',
      'Created',
    ]);
  });
});
