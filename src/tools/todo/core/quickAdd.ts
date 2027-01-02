// Turns one typed line, such as `Call bank tomorrow 3pm for 30m #work`, into the fields of a task.

import {addDays, minuteOfDay, toDay} from './days';
import {PlainText, QuickAddPart, readLine} from './quickAddLine';
import {quickAddMatchers, Recognized} from './quickAddMatchers';
import {firstOccurrenceDay, validatedRule} from './repeatRules';
import type {TaskFields} from './taskFields';
import type {RepeatRule, TaskList} from './types';

export type {QuickAddPart} from './quickAddLine';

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
  const {fields, rule, problem} = schedule(line.recognized, now);
  const isOnlyParts = line.title === '' && line.parts.length > 0;
  const unknownList = line.unknownList === null ? null : `There is no list called "${line.unknownList}".`;

  return {
    title: line.title,
    fields,
    rule,
    parts: line.parts,
    message: isOnlyParts ? 'Type a title for the task.' : unknownList ?? problem,
  };
}

function schedule(recognized: Recognized, now: Date) {
  const {day, time, duration, repeat, reminder, list, important} = recognized;
  const today = toDay(now);
  /** The day a time means when the line names none. */
  const dayFor = (minute: number | undefined) =>
    minute !== undefined && minute < minuteOfDay(now) ? addDays(today, 1) : today;

  const firstDay = day ?? dayFor(time ?? (reminder?.kind === 'at' ? reminder.minute : undefined));
  const rule = repeat === undefined ? null : repeatRule(repeat, firstDay);
  const taskDay = rule ? firstOccurrenceDay(rule, firstDay) : day ?? (time === undefined ? undefined : firstDay);

  const fields: Partial<TaskFields> = {};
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
    const reminderDay = day !== undefined || rule ? taskDay! : dayFor(reminder.minute);
    fields.reminder = {kind: 'at', day: reminderDay, minute: reminder.minute};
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
  return {fields, rule, problem};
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
