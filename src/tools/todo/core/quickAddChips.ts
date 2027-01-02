// What the recognized parts of a quick add line will do, in words, shown before the task is saved.

import {formatDuration} from './calendarLayout';
import {describeDayFrom, describeTime, toDay} from './days';
import {parseQuickAdd, PlainText, QuickAddPart} from './quickAdd';
import {readLine} from './quickAddLine';
import {quickAddMatchers} from './quickAddMatchers';
import {describeRule} from './repeatRules';
import type {TaskList} from './types';

export interface QuickAddChip {
  part: QuickAddPart;
  label: string;
}

export function quickAddChips(
  text: string,
  {now, lists, plainText}: {now: Date; lists: TaskList[]; plainText: PlainText},
): QuickAddChip[] {
  const today = toDay(now);
  const {parts, fields, rule} = parseQuickAdd(text, {now, lists, plainText});
  // What the line says, which can differ from what becomes of it: a repeat can start after the day typed.
  const {recognized} = readLine(text, quickAddMatchers(today, lists), plainText);

  const describePart = ({field}: QuickAddPart): string => {
    switch (field) {
      case 'day':
        return describeDayFrom(recognized.day!, today);
      case 'time': {
        const isDayShownElsewhere = recognized.day !== undefined || rule !== null;
        const time = describeTime(recognized.time!);
        return isDayShownElsewhere ? time : `${describeDayFrom(fields.day!, today)} ${time}`;
      }
      case 'duration':
        return formatDuration(recognized.duration!);
      case 'repeat': {
        const isStartClear = rule!.kind === 'monthly' || fields.day === (recognized.day ?? today);
        return isStartClear ? describeRule(rule!) : `${describeRule(rule!)}, from ${describeDayFrom(fields.day!, today)}`;
      }
      case 'reminder': {
        const reminder = recognized.reminder!;
        if (reminder.kind === 'beforeStart') {
          return `reminder ${formatDuration(reminder.minutes)} before`;
        }
        const time = describeTime(reminder.minute);
        // Without a day for the task, the reminder is the only thing that has one.
        return fields.day === undefined && fields.reminder?.kind === 'at'
          ? `reminder ${describeDayFrom(fields.reminder.day, today)} ${time}`
          : `reminder ${time}`;
      }
      case 'list':
        return lists.find(list => list.id === recognized.list)!.name;
      case 'important':
        return 'important';
    }
  };

  return parts.map(part => ({part, label: capitalized(describePart(part))}));
}

const capitalized = (text: string) => text[0].toUpperCase() + text.slice(1);
