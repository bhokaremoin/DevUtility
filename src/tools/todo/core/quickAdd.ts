// Turns one typed line, such as `Call bank tomorrow 3pm for 30m #work`, into the fields of a task.

import {addDays, minuteOfDay, toDay} from './days';
import {PlainText, QuickAddPart, readLine} from './quickAddLine';
import {quickAddMatchers, Recognized} from './quickAddMatchers';
import {firstOccurrenceDay, validatedRule} from './repeatRules';
import type {TaskFields} from './taskFields';
import type {RepeatRule, TaskList} from './types';

export type {PlainText, QuickAddPart} from './quickAddLine';

export const MISSING_TITLE_MESSAGE = 'Type a title for the task.';

export interface QuickAddResult {
  title: string;
  fields: Partial<TaskFields>;
  rule: RepeatRule | null;
  parts: QuickAddPart[];
  message: string | null;
}

/** `plainText` are parts the owner has turned back into title text. */
export function parseQuickAdd(
  text: string,
  {now, lists, plainText}: {now: Date; lists: TaskList[]; plainText: PlainText},
): QuickAddResult {
  const line = readLine(text, quickAddMatchers(toDay(now), lists), plainText);
  const {fields, rule, passedReminder, problem} = schedule(line.recognized, now);
  const isOnlyParts = line.title === '' && line.parts.length > 0;
  const unknownList = line.unknownList === null ? null : `There is no list called "${line.unknownList}".`;

  return {
    title: line.title,
    fields,
    rule,
    parts: line.parts,
    message: isOnlyParts ? MISSING_TITLE_MESSAGE : passedReminder ?? unknownList ?? problem,
  };
}

function schedule(recognized: Recognized, now: Date) {
  const {day, time, duration, repeat, reminder, list, important} = recognized;
  const today = toDay(now);
  const nowMinute = minuteOfDay(now);
  const tomorrow = addDays(today, 1);

  const isReminderPassed = reminder?.kind === 'at' && reminder.minute <= nowMinute;
  // The start time decides whether today is still possible, or without one the reminder of a repeating task.
  const isTodayOver = time === undefined ? repeat !== undefined && isReminderPassed : time < nowMinute;
  const firstDay = day ?? (isTodayOver ? tomorrow : today);
  const rule = repeat === undefined ? null : repeatRule(repeat, firstDay);
  const taskDay = rule ? firstOccurrenceDay(rule, firstDay) : day ?? (time === undefined ? undefined : firstDay);

  const fields: Partial<TaskFields> = {};
  let passedReminder: string | null = null;
  let problem: string | null = null;
  if (taskDay !== undefined) {
    fields.day = taskDay;
  }
  if (time !== undefined) {
    fields.startMinute = time;
  }
  if (duration !== undefined) {
    if (time === undefined) {
      problem = 'Add a start time to use a duration.';
    } else {
      fields.durationMinutes = duration;
    }
  }
  if (reminder?.kind === 'at') {
    // It rings on the task's day. A line that says nothing else about when means the next such time.
    const reminderDay = taskDay ?? (isReminderPassed ? tomorrow : today);
    // A repeating task keeps one that has passed today, as it rings for the later occurrences.
    if (rule === null && reminderDay === today && isReminderPassed) {
      passedReminder = 'That reminder time has already passed.';
    } else {
      fields.reminder = {kind: 'at', day: reminderDay, minute: reminder.minute};
    }
  } else if (reminder !== undefined) {
    if (time === undefined) {
      problem ??= 'Add a start time to be reminded before it.';
    } else {
      fields.reminder = reminder;
    }
  }
  if (list !== undefined) {
    fields.listId = list;
  }
  if (important) {
    fields.isImportant = true;
  }
  return {fields, rule, passedReminder, problem};
}

function repeatRule(repeat: NonNullable<Recognized['repeat']>, firstDay: string): RepeatRule {
  if (repeat === 'daily') {
    return {kind: 'daily'};
  }
  if (repeat === 'monthly') {
    return {kind: 'monthly', dayOfMonth: Number(firstDay.slice(8))};
  }
  return validatedRule({kind: 'weekdays', weekdays: repeat});
}
