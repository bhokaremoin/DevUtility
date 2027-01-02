import {describe, expect, it} from '@jest/globals';
import {buildAgenda} from '../../src/tools/todo/core/agenda';
import type {Task} from '../../src/tools/todo/core/types';

const TODAY = '2027-01-05';
const YESTERDAY = '2027-01-04';
const TOMORROW = '2027-01-06';

/** An open, untimed task of today in the Work list, named after its id. */
const task = (id: string, fields: Partial<Task> = {}): Task => ({
  id,
  title: id,
  notes: '',
  listId: 'work',
  day: TODAY,
  startMinute: null,
  durationMinutes: null,
  reminder: null,
  isImportant: false,
  status: 'open',
  doneAt: null,
  snoozedUntil: null,
  seriesId: null,
  occurrenceDay: null,
  timesMoved: 0,
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
  ...fields,
});

const doneAt = (moment: Date): Partial<Task> => ({status: 'done', doneAt: moment.toISOString()});

const agenda = (input: Partial<Parameters<typeof buildAgenda>[0]>) =>
  buildAgenda({tasks: [], overdue: [], undated: [], day: TODAY, today: TODAY, listFilter: null, ...input});

const ids = (tasks: Task[]) => tasks.map(each => each.id);

// Listed in the order every section should show them.
const inOrder = (fields: Partial<Task>): Task[] =>
  [
    task('important untimed', {isImportant: true}),
    task('important timed', {isImportant: true, startMinute: 600}),
    task('untimed'),
    task('at midnight', {startMinute: 0}),
    task('at nine', {startMinute: 540}),
    task('done important', {...doneAt(new Date(2027, 0, 5, 9, 0)), isImportant: true, startMinute: 900}),
    task('done', doneAt(new Date(2027, 0, 5, 9, 0))),
  ].map(each => ({...each, ...fields}));

describe('todo agenda', () => {
  it('orders the planned tasks: open before done, important first, untimed first, then by start', () => {
    const tasks = inOrder({});

    expect(ids(agenda({tasks: [...tasks].reverse()}).planned)).toEqual(ids(tasks));
  });

  it('orders the overdue tasks the same way', () => {
    const overdue = inOrder({day: YESTERDAY}).filter(each => each.status === 'open');

    expect(ids(agenda({overdue: [...overdue].reverse()}).overdue)).toEqual(ids(overdue));
  });

  it('lists the overdue tasks oldest day first, whatever their order within a day', () => {
    const overdue = [
      task('older untimed', {day: '2027-01-02'}),
      task('older timed', {day: '2027-01-02', startMinute: 900}),
      task('newer starred', {day: YESTERDAY, isImportant: true}),
      task('newer untimed', {day: YESTERDAY, createdAt: '2026-12-01T10:00:00.000Z'}),
    ];

    expect(ids(agenda({overdue: [...overdue].reverse()}).overdue)).toEqual(ids(overdue));
  });

  it('orders the undated tasks the same way', () => {
    const undated = inOrder({day: null});

    expect(ids(agenda({undated: [...undated].reverse()}).undated)).toEqual(ids(undated));
  });

  it('breaks ties by creation time, then by id', () => {
    const tasks = [
      task('c', {createdAt: '2027-01-02T10:00:00.000Z'}),
      task('b'),
      task('a', {createdAt: '2027-01-02T10:00:00.000Z'}),
    ];

    expect(ids(agenda({tasks}).planned)).toEqual(['b', 'a', 'c']);
  });

  it('plans only the tasks of the day shown', () => {
    const tasks = [task('today'), task('tomorrow', {day: TOMORROW})];

    expect(ids(agenda({tasks, day: TOMORROW}).planned)).toEqual(['tomorrow']);
  });

  it('shows overdue tasks on today only', () => {
    const overdue = [task('late', {day: YESTERDAY})];

    expect(ids(agenda({overdue}).overdue)).toEqual(['late']);
    expect(agenda({overdue, day: TOMORROW}).overdue).toEqual([]);
    expect(agenda({overdue, day: YESTERDAY}).overdue).toEqual([]);
  });

  it('counts no done or skipped task as overdue', () => {
    const overdue = [
      task('open', {day: YESTERDAY}),
      task('done', {day: YESTERDAY, ...doneAt(new Date(2027, 0, 5, 9, 0))}),
      task('skipped', {day: YESTERDAY, status: 'skipped'}),
    ];

    expect(ids(agenda({overdue}).overdue)).toEqual(['open']);
  });

  it('leaves skipped and deleted tasks out of every section', () => {
    const gone = (day: string | null) => [
      task('skipped', {day, status: 'skipped'}),
      task('deleted', {day, status: 'deleted'}),
    ];

    expect(agenda({tasks: gone(TODAY), overdue: gone(YESTERDAY), undated: gone(null)})).toEqual({
      overdue: [],
      planned: [],
      undated: [],
    });
  });

  it('keeps a done undated task only on the local day it was completed', () => {
    const undated = [
      task('open long ago', {day: null, createdAt: '2026-01-01T10:00:00.000Z'}),
      task('done just after midnight', {day: null, ...doneAt(new Date(2027, 0, 5, 0, 5))}),
      task('done just before midnight', {day: null, ...doneAt(new Date(2027, 0, 5, 23, 55))}),
      task('done last night', {day: null, ...doneAt(new Date(2027, 0, 4, 23, 55))}),
      task('done tomorrow', {day: null, ...doneAt(new Date(2027, 0, 6, 0, 5))}),
    ];

    expect(ids(agenda({undated}).undated)).toEqual([
      'open long ago',
      'done just after midnight',
      'done just before midnight',
    ]);
  });

  it('shows only the list filtered to, in every section', () => {
    const inBothLists = (day: string | null) => [
      task(`work ${day}`, {day}),
      task(`personal ${day}`, {day, listId: 'personal'}),
    ];

    const shown = agenda({
      tasks: inBothLists(TODAY),
      overdue: inBothLists(YESTERDAY),
      undated: inBothLists(null),
      listFilter: 'personal',
    });

    expect([shown.overdue, shown.planned, shown.undated].map(ids)).toEqual([
      [`personal ${YESTERDAY}`],
      [`personal ${TODAY}`],
      ['personal null'],
    ]);
  });

  it('leaves the lists it was given as they were', () => {
    const tasks = [task('untimed later', {startMinute: 600}), task('untimed')];
    const overdue = [...tasks];
    const undated = [...tasks];

    agenda({tasks, overdue, undated});

    expect([tasks, overdue, undated].map(ids)).toEqual(Array(3).fill(['untimed later', 'untimed']));
  });
});
