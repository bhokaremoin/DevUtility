import {describe, expect, it} from '@jest/globals';
import type {PlainText} from '../../src/tools/todo/core/quickAdd';
import {quickAddChips} from '../../src/tools/todo/core/quickAddChips';
import type {TaskList} from '../../src/tools/todo/core/types';

/** Tuesday 5 January 2027, 11:20. */
const NOW = new Date(2027, 0, 5, 11, 20);
const LISTS: TaskList[] = [{id: 'work-id', name: 'Work', color: '#8CC4EE', position: 0}];

const chips = (text: string, plainText: PlainText = []) => quickAddChips(text, {now: NOW, lists: LISTS, plainText});
const labels = (text: string, plainText?: PlainText) => chips(text, plainText).map(chip => chip.label);

describe('quick add chips', () => {
  it.each([
    ['x tomorrow', ['Tomorrow']],
    ['x fri', ['Fri 8 Jan']],
    ['x 4 jan', ['Tue 4 Jan 2028']],
    ['x tomorrow 3pm for 1h 30m #work !', ['Tomorrow', '15:00', '1 h 30 min', 'Work', 'Important']],
  ])('say what each part of %j means', (text, expected) => {
    expect(labels(text)).toEqual(expected);
  });

  it.each([
    ['x 3pm', ['Today 15:00']],
    ['x 9am', ['Tomorrow 09:00']],
  ])('name the day a bare time lands on in %j', (text, expected) => {
    expect(labels(text)).toEqual(expected);
  });

  it.each([
    ['x every day', ['Every day']],
    ['x every day 9am', ['Every day, from tomorrow', '09:00']],
    ['x every mon wed', ['Every Mon and Wed, from tomorrow']],
    ['x every tue', ['Every Tue']],
    ['x every month', ['Every month on the 5th']],
    ['x every month 9am', ['Every month on the 6th', '09:00']],
    ['x fri every month', ['Fri 8 Jan', 'Every month on the 8th']],
    ['x tomorrow every fri', ['Tomorrow', 'Every Fri, from Fri 8 Jan']],
  ])('name the day a repeat starts on in %j, unless it is the one stated', (text, expected) => {
    expect(labels(text)).toEqual(expected);
  });

  it.each([
    ['x 3pm remind 10m before', ['Today 15:00', 'Reminder 10 min before']],
    ['x remind at 3pm', ['Reminder today 15:00']],
    ['x remind at 9am', ['Reminder tomorrow 09:00']],
    ['x fri remind at 9am', ['Fri 8 Jan', 'Reminder 09:00']],
    ['x today remind at 9am', ['Today', 'Reminder 09:00']],
  ])('say when the reminder in %j rings', (text, expected) => {
    expect(labels(text)).toEqual(expected);
  });

  it('keep the typed part, so that it can be made plain', () => {
    expect(chips('x tomorrow')[0].part).toEqual({field: 'day', text: 'tomorrow', start: 2});
  });

  it('leave out what was made plain', () => {
    expect(labels('x tomorrow 3pm', [{text: 'tomorrow', start: 2}])).toEqual(['Today 15:00']);
  });
});
