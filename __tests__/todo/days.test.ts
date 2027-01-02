import {describe, expect, it} from '@jest/globals';
import {addDays, daysBetween, minuteOfDay, startOfWeek, toDay, weekdayOf} from '../../src/tools/todo/core/days';

describe('todo days', () => {
  it('names the local day just after and just before midnight', () => {
    expect(toDay(new Date(2027, 0, 5, 0, 0))).toBe('2027-01-05');
    expect(toDay(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });

  it('counts the local minutes after midnight', () => {
    expect(minuteOfDay(new Date(2027, 0, 5, 11, 20))).toBe(680);
  });

  it.each([
    ['2027-01-31', 1, '2027-02-01'],
    ['2027-12-31', 1, '2028-01-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2027-03-01', -1, '2027-02-28'],
  ])('adds to %s %i day(s)', (day, count, expected) => {
    expect(addDays(day, count)).toBe(expected);
  });

  // The weekends on which clocks change in the zones the tests also run in.
  it.each(['2027-03-13', '2027-04-03', '2027-09-25', '2027-11-06'])('steps over the clock change after %s one day at a time', day => {
    const nextDay = addDays(day, 1);

    expect(addDays(nextDay, 1)).toBe(addDays(day, 2));
    expect(Number(nextDay.slice(8))).toBe(Number(day.slice(8)) + 1);
  });

  it.each([
    ['2027-01-08', '2027-01-07', -1],
    ['2027-01-08', '2027-01-08', 0],
    ['2028-02-28', '2028-03-01', 2],
    ['2027-03-13', '2027-03-15', 2],
    ['2027-11-06', '2027-11-08', 2],
    ['2027-04-03', '2027-04-05', 2],
    ['2027-09-25', '2027-09-27', 2],
  ])('counts the days from %s to %s', (from, to, count) => {
    expect(daysBetween(from, to)).toBe(count);
  });

  it('numbers weekdays from Sunday', () => {
    expect(weekdayOf('2027-01-03')).toBe(0);
    expect(weekdayOf('2027-01-09')).toBe(6);
  });

  it.each(['2027-01-04', '2027-01-07', '2027-01-10'])('starts the week of %s on Monday', day => {
    expect(startOfWeek(day)).toBe('2027-01-04');
  });
});
