import {describe, expect, it} from '@jest/globals';
import {describeRule, firstOccurrenceDay, occurrenceDays, validatedRule} from '../../src/tools/todo/core/repeatRules';
import type {RepeatRule} from '../../src/tools/todo/core/types';

const DAILY: RepeatRule = {kind: 'daily'};
const MONTHLY_ON_31ST: RepeatRule = {kind: 'monthly', dayOfMonth: 31};
const weekdays = (...days: number[]): RepeatRule => ({kind: 'weekdays', weekdays: days});

describe('days a repeat rule hits', () => {
  it('uses the last day of months that are too short', () => {
    expect(occurrenceDays(MONTHLY_ON_31ST, '2027-01-31', '2027-01-31', '2027-04-30')).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
    expect(occurrenceDays(MONTHLY_ON_31ST, '2027-01-31', '2028-02-01', '2028-02-29')).toEqual(['2028-02-29']);
  });

  it('keeps a monthly day that every month has', () => {
    expect(occurrenceDays({kind: 'monthly', dayOfMonth: 15}, '2027-01-15', '2027-01-01', '2027-03-31')).toEqual([
      '2027-01-15',
      '2027-02-15',
      '2027-03-15',
    ]);
  });

  it('hits only the chosen weekdays', () => {
    expect(occurrenceDays(weekdays(1, 3), '2027-01-04', '2027-01-04', '2027-01-13')).toEqual([
      '2027-01-04',
      '2027-01-06',
      '2027-01-11',
      '2027-01-13',
    ]);
  });

  it('starts no earlier than the first day and than the range', () => {
    expect(occurrenceDays(DAILY, '2027-01-05', '2027-01-01', '2027-01-06')).toEqual(['2027-01-05', '2027-01-06']);
    expect(occurrenceDays(DAILY, '2027-01-01', '2027-01-05', '2027-01-06')).toEqual(['2027-01-05', '2027-01-06']);
    expect(occurrenceDays(DAILY, '2027-01-10', '2027-01-01', '2027-01-06')).toEqual([]);
  });

  // Clock changes in Los Angeles, then in Auckland: the suite also runs in both zones.
  it.each([
    ['2027-03-13', ['2027-03-13', '2027-03-14', '2027-03-15']],
    ['2027-11-06', ['2027-11-06', '2027-11-07', '2027-11-08']],
    ['2027-04-03', ['2027-04-03', '2027-04-04', '2027-04-05']],
    ['2027-09-25', ['2027-09-25', '2027-09-26', '2027-09-27']],
  ])('hits each day once across the clock change after %s', (firstDay, days) => {
    expect(occurrenceDays(DAILY, firstDay, firstDay, days[2])).toEqual(days);
  });

  it.each([
    [weekdays(5), '2027-01-05', '2027-01-08'],
    [weekdays(5), '2027-01-08', '2027-01-08'],
    [{kind: 'monthly', dayOfMonth: 4} as const, '2027-01-05', '2027-02-04'],
    [MONTHLY_ON_31ST, '2027-02-01', '2027-02-28'],
  ])('finds the first day of %j from %s on', (rule, from, firstDay) => {
    expect(firstOccurrenceDay(rule, from)).toBe(firstDay);
  });
});

describe('repeat rules', () => {
  it.each([
    [DAILY, 'Every day'],
    [weekdays(5), 'Every Fri'],
    [weekdays(3, 1), 'Every Mon and Wed'],
    [weekdays(0, 1, 5), 'Every Mon, Fri and Sun'],
    [MONTHLY_ON_31ST, 'Every month on the 31st'],
    [{kind: 'monthly', dayOfMonth: 2} as const, 'Every month on the 2nd'],
    [{kind: 'monthly', dayOfMonth: 12} as const, 'Every month on the 12th'],
    [{kind: 'monthly', dayOfMonth: 23} as const, 'Every month on the 23rd'],
  ])('describes %j as "%s"', (rule, description) => {
    expect(describeRule(rule)).toBe(description);
  });

  it('orders weekdays and drops repeated ones', () => {
    expect(validatedRule(weekdays(5, 1, 5))).toEqual(weekdays(1, 5));
  });

  it.each([
    [weekdays(), 'Choose at least one weekday.'],
    [weekdays(7), 'A weekday is a number from 0 to 6.'],
    [{kind: 'monthly', dayOfMonth: 32} as const, 'Choose a day of the month from 1 to 31.'],
  ])('refuses %j', (rule, message) => {
    expect(() => validatedRule(rule)).toThrow(message);
  });
});
