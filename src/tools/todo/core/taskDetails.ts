import {describeDay, describeTime} from './days';
import {describeRule} from './repeatRules';
import type {RepeatRule, Task} from './types';

const MOVES_WORTH_MENTIONING = 3;
const MINUTES_PER_DAY = 24 * 60;

/** The small line under a task's title. */
export function taskDetails(task: Task, listName: string, repeatRule: RepeatRule | null): string {
  return [
    describeTimes(task),
    listName,
    repeatRule && describeRule(repeatRule),
    task.timesMoved >= MOVES_WORTH_MENTIONING && `moved ${task.timesMoved} times`,
  ]
    .filter(Boolean)
    .join(', ');
}

/** When a task was planned, as the add field confirms it. */
export function describeSchedule({day, startMinute}: Task): string {
  if (day === null) {
    return 'No date';
  }
  return startMinute === null ? describeDay(day) : `${describeDay(day)}, ${describeTime(startMinute)}`;
}

function describeTimes({startMinute, durationMinutes}: Task): string | null {
  if (startMinute === null) {
    return null;
  }
  if (durationMinutes === null) {
    return describeTime(startMinute);
  }
  const endMinute = (startMinute + durationMinutes) % MINUTES_PER_DAY;
  return `${describeTime(startMinute)} to ${describeTime(endMinute)}`;
}
