// Which days a repeat rule hits, and what a rule is called.

import {addDays, WEEKDAY_NAMES, weekdayOf} from './days';
import type {RepeatRule} from './types';

/** No rule leaves more days than this without an occurrence. */
const LONGEST_GAP_DAYS = 31;

export function occurrenceDays(rule: RepeatRule, firstDay: string, from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from > firstDay ? from : firstDay; day <= to; day = addDays(day, 1)) {
    if (isHit(rule, day)) {
      days.push(day);
    }
  }
  return days;
}

/** The first day the rule hits, counting `from` itself. */
export function firstOccurrenceDay(rule: RepeatRule, from: string): string {
  return occurrenceDays(rule, from, from, addDays(from, LONGEST_GAP_DAYS))[0];
}

export function isHit(rule: RepeatRule, day: string): boolean {
  switch (rule.kind) {
    case 'daily':
      return true;
    case 'weekdays':
      return rule.weekdays.includes(weekdayOf(day));
    case 'monthly': {
      const isLastOfMonth = dayOfMonth(addDays(day, 1)) === 1;
      return dayOfMonth(day) === rule.dayOfMonth || (isLastOfMonth && dayOfMonth(day) < rule.dayOfMonth);
    }
  }
}

/**
 * The rule after an occurrence and all future ones moved to `day`: a weekly task takes its weekday and
 * a monthly one its day of the month. Daily and several-weekday rules do not depend on one day.
 */
export function ruleMovedTo(rule: RepeatRule, day: string): RepeatRule {
  if (rule.kind === 'monthly') {
    return {kind: 'monthly', dayOfMonth: dayOfMonth(day)};
  }
  if (rule.kind === 'weekdays' && rule.weekdays.length === 1) {
    return {kind: 'weekdays', weekdays: [weekdayOf(day)]};
  }
  return rule;
}

/** The rule as it is to be stored, or an error whose message the screen shows. */
export function validatedRule(rule: RepeatRule): RepeatRule {
  if (rule.kind === 'weekdays') {
    if (rule.weekdays.length === 0) {
      throw new Error('Choose at least one weekday.');
    }
    if (!rule.weekdays.every(weekday => isWholeNumberBetween(weekday, 0, 6))) {
      throw new Error('A weekday is a number from 0 to 6.');
    }
    return {kind: 'weekdays', weekdays: [...new Set(rule.weekdays)].sort()};
  }
  if (rule.kind === 'monthly' && !isWholeNumberBetween(rule.dayOfMonth, 1, 31)) {
    throw new Error('Choose a day of the month from 1 to 31.');
  }
  return rule;
}

export function describeRule(rule: RepeatRule): string {
  switch (rule.kind) {
    case 'daily':
      return 'Every day';
    case 'weekdays': {
      const mondayFirst = [1, 2, 3, 4, 5, 6, 0].filter(weekday => rule.weekdays.includes(weekday));
      return `Every ${joinWithAnd(mondayFirst.map(weekday => WEEKDAY_NAMES[weekday]))}`;
    }
    case 'monthly':
      return `Every month on the ${ordinal(rule.dayOfMonth)}`;
  }
}

const dayOfMonth = (day: string) => Number(day.slice(8));

const isWholeNumberBetween = (value: number, lowest: number, highest: number) =>
  Number.isInteger(value) && value >= lowest && value <= highest;

function joinWithAnd(names: string[]): string {
  if (names.length === 1) {
    return names[0];
  }
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function ordinal(value: number): string {
  const isTeen = value >= 11 && value <= 13;
  const suffixes: Record<number, string> = {1: 'st', 2: 'nd', 3: 'rd'};
  return `${value}${(!isTeen && suffixes[value % 10]) || 'th'}`;
}
