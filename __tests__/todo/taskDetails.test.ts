import {describe, expect, it} from '@jest/globals';
import {describeSchedule, taskDetails} from '../../src/tools/todo/core/taskDetails';
import {newTask} from '../../src/tools/todo/core/taskFields';
import type {Task} from '../../src/tools/todo/core/types';

const details = (fields: Partial<Task>, repeatRule: Parameters<typeof taskDetails>[2] = null) =>
  taskDetails({...newTask({title: 'x', listId: 'work'}, ''), ...fields}, 'Work', repeatRule);

describe('the schedule of a task', () => {
  it.each([
    [{day: null}, 'No date'],
    [{day: '2027-01-06'}, 'Wed 6 Jan'],
    [{day: '2027-01-06', startMinute: 900}, 'Wed 6 Jan, 15:00'],
  ])('reads %j as %s', (fields, expected) => {
    expect(describeSchedule({...newTask({title: 'x', listId: 'work'}, ''), ...fields})).toBe(expected);
  });
});

describe('the details under a task', () => {
  it('are only its list when nothing else is set', () => {
    expect(details({})).toBe('Work');
  });

  it.each([
    ['a start', {startMinute: 900}, '15:00, Work'],
    ['a start and a duration', {startMinute: 750, durationMinutes: 60}, '12:30 to 13:30, Work'],
    ['a task that runs past midnight', {startMinute: 1410, durationMinutes: 60}, '23:30 to 00:30, Work'],
  ])('show the time of %s', (_what, fields, expected) => {
    expect(details(fields)).toBe(expected);
  });

  it('name the repeat', () => {
    expect(details({}, {kind: 'daily'})).toBe('Work, Every day');
  });

  it('count the moves from the third on', () => {
    expect(details({timesMoved: 2})).toBe('Work');
    expect(details({timesMoved: 3})).toBe('Work, moved 3 times');
  });
});
