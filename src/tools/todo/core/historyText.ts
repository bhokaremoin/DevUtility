import {formatDuration} from './calendarLayout';
import {describeDay, describeTime} from './days';
import {describeRule} from './repeatRules';
import {decodeRule} from './seriesRows';
import {decodeReminder} from './taskRows';
import type {HistoryEntry, HistoryField, Schedule, TaskList} from './types';

/** One history entry as a sentence. Pass deleted lists too, so that old entries can still name them. */
export function describeChange(entry: HistoryEntry, lists: TaskList[]): string {
  switch (entry.kind) {
    case 'created':
      return 'Created';
    case 'moved':
      return describeMove(JSON.parse(entry.oldValue!), JSON.parse(entry.newValue!));
    case 'changed':
      return describeFieldChange(entry.field!, entry.oldValue, entry.newValue, lists);
    case 'completed':
      return 'Done';
    case 'reopened':
      return 'Reopened';
    case 'skipped':
      return entry.isAutomatic ? 'Skipped automatically' : 'Skipped';
    case 'deleted':
      return 'Deleted';
    case 'restored':
      return 'Restored';
  }
}

function describeFieldChange(
  field: HistoryField,
  oldValue: string | null,
  newValue: string | null,
  lists: TaskList[],
): string {
  const listName = (id: string | null) => lists.find(list => list.id === id)?.name ?? 'a deleted list';

  switch (field) {
    case 'title':
      return `Title changed from "${oldValue}" to "${newValue}"`;
    case 'notes':
      if (oldValue === '') {
        return 'Notes added';
      }
      return newValue === '' ? 'Notes cleared' : 'Notes changed';
    case 'listId':
      return `List changed from ${listName(oldValue)} to ${listName(newValue)}`;
    case 'durationMinutes':
      return `Duration changed from ${describeDuration(oldValue)} to ${describeDuration(newValue)}`;
    case 'reminder':
      return `Reminder changed from ${describeReminder(oldValue)} to ${describeReminder(newValue)}`;
    case 'isImportant':
      return newValue === '1' ? 'Star added' : 'Star removed';
    case 'repeat':
      return `Repeat changed from "${describeRepeat(oldValue)}" to "${describeRepeat(newValue)}"`;
  }
}

// A time is only worth naming if the task had or has one.
function describeMove(from: Schedule, to: Schedule): string {
  const isTimed = from.startMinute !== null || to.startMinute !== null;
  const describe = ({day, startMinute}: Schedule) => {
    if (day === null) {
      return 'no date';
    }
    if (!isTimed) {
      return describeDay(day);
    }
    return `${describeDay(day)}, ${startMinute === null ? 'no time' : describeTime(startMinute)}`;
  };
  return `Moved from ${describe(from)} to ${describe(to)}`;
}

function describeDuration(minutes: string | null): string {
  return minutes === null ? 'none' : formatDuration(Number(minutes));
}

function describeRepeat(value: string | null): string {
  return value === null ? 'Never' : describeRule(decodeRule(value));
}

function describeReminder(value: string | null): string {
  const reminder = decodeReminder(value);
  if (reminder === null) {
    return 'none';
  }
  if (reminder.kind === 'at') {
    return `on ${describeDay(reminder.day)} at ${describeTime(reminder.minute)}`;
  }
  return reminder.minutes === 0 ? 'at the start' : `${formatDuration(reminder.minutes)} before the start`;
}
