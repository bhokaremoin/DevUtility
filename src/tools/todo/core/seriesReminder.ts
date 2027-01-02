// The reminder of a repeating task. A series keeps how many days from an occurrence's day it rings,
// not a date, so that it holds for every occurrence whatever becomes of the series' own days.

import {addDays, daysBetween} from './days';
import type {Reminder, SeriesReminder} from './types';

export function seriesReminderFrom(reminder: Reminder, occurrenceDay: string): SeriesReminder {
  return reminder?.kind === 'at'
    ? {kind: 'at', daysAfter: daysBetween(occurrenceDay, reminder.day), minute: reminder.minute}
    : reminder;
}

export function reminderOn(occurrenceDay: string, reminder: SeriesReminder): Reminder {
  return reminder?.kind === 'at'
    ? {kind: 'at', day: addDays(occurrenceDay, reminder.daysAfter), minute: reminder.minute}
    : reminder;
}

/** The same reminder for an occurrence on another day. */
export function movedReminder(reminder: Reminder, fromDay: string, toDay: string): Reminder {
  return reminderOn(toDay, seriesReminderFrom(reminder, fromDay));
}

/** Always writes the keys in one order, so that equal reminders are equal text. */
export function encodeSeriesReminder(reminder: SeriesReminder): string | null {
  if (reminder === null) {
    return null;
  }
  return JSON.stringify(
    reminder.kind === 'beforeStart'
      ? {kind: reminder.kind, minutes: reminder.minutes}
      : {kind: reminder.kind, daysAfter: reminder.daysAfter, minute: reminder.minute},
  );
}

export function decodeSeriesReminder(text: string | null): SeriesReminder {
  return text === null ? null : (JSON.parse(text) as SeriesReminder);
}
