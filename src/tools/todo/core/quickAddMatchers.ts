// The grammar of quick add: what each part looks like and what it says.

import {addDays, startOfWeek, twoDigits, WEEKDAY_NAMES, weekdayOf} from './days';
import type {TaskList} from './types';

/** What the parts of a line say, before it is worked out which day and time that makes. */
export interface Recognized {
  day?: string;
  time?: number;
  duration?: number;
  repeat?: 'daily' | 'monthly' | number[];
  reminder?: {kind: 'beforeStart'; minutes: number} | {kind: 'at'; minute: number};
  list?: string;
  important?: true;
}

export interface Matcher {
  field: keyof Recognized;
  pattern: RegExp;
  /** Null when the text has the shape of a part but says nothing real, such as `31 feb`. */
  read: (match: RegExpMatchArray) => Recognized | null;
}

const WEEKDAY =
  '(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)';
/** What may stand between two weekdays: a space, a comma, `and` or `&`. */
const BETWEEN_WEEKDAYS = '(?:\\s*,\\s*(?:and\\s+|&\\s*)?|\\s*&\\s*|\\s+and\\s+|\\s+)';
/** In calendar order, each known by its first three letters. */
const MONTH =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** `am` or `pm`, also dotted as `a.m.`, with or without the last dot. */
const AM_PM = '[ap](?:\\.m\\.?|m)';
/** Keeps a time from being read without the am or pm behind it, as in `7:30 pm.`, which is no whole word. */
const NO_AM_PM_LEFT = `(?!\\s*${AM_PM}(?![\\w-]))`;
/** Hour, minutes and am or pm, in the three groups `readMinute` takes. */
const CLOCK_AFTER_AT = `(\\d{1,2})(?::(\\d{2}))?(?:\\s*(${AM_PM})|${NO_AM_PM_LEFT})`;
/** Hours and minutes in three groups, or minutes alone in the third. */
const LENGTH = '(?:(\\d{1,3})h(?:\\s*(\\d{1,3})m)?|(\\d{1,4})m)';

/**
 * Parts are whole words: nothing is found inside `Mondays` or `email@3pm.com`. A comma right after
 * one belongs to it.
 */
export const wholeWords = (source: string) => new RegExp(`(?<=^|\\s)(?:${source}),?(?=\\s|$)`, 'gi');

export const isBareWeekday = (text: string) => new RegExp(`^${WEEKDAY},?$`, 'i').test(text);

/** In the order they are tried: a part can hold what a later matcher would also take, as `remind at 9` does. */
export function quickAddMatchers(today: string, lists: TaskList[]): Matcher[] {
  return [
    ...listMatchers(lists),
    {
      field: 'reminder',
      pattern: wholeWords(`remind\\s+${LENGTH}\\s+before`),
      read: ([, hours, minutesAfterHours, minutesAlone]) => ({
        reminder: {
          kind: 'beforeStart',
          minutes: toMinutes(hours, minutesAfterHours ?? minutesAlone),
        },
      }),
    },
    {
      field: 'reminder',
      pattern: wholeWords(`remind\\s+at\\s+${CLOCK_AFTER_AT}`),
      read: ([, hour, minutes, meridiem]) => {
        const minute = readMinute(hour, minutes, meridiem);
        return minute === null ? null : {reminder: {kind: 'at', minute}};
      },
    },
    {
      field: 'repeat',
      pattern: wholeWords(`every\\s+(day|month|${WEEKDAY}(?:${BETWEEN_WEEKDAYS}${WEEKDAY})*)`),
      read: ([, interval]) => {
        const words = interval
          .toLowerCase()
          .split(/[\s,&]+/)
          .filter(word => word !== 'and');
        if (words[0] === 'day') {
          return {repeat: 'daily'};
        }
        return {
          repeat: words[0] === 'month' ? 'monthly' : words.map(weekdayNumber),
        };
      },
    },
    {
      field: 'duration',
      pattern: wholeWords(`for\\s+${LENGTH}`),
      read: ([, hours, minutesAfterHours, minutesAlone]) => {
        const duration = toMinutes(hours, minutesAfterHours ?? minutesAlone);
        return duration > 0 ? {duration} : null;
      },
    },
    {
      field: 'day',
      pattern: wholeWords(
        `(today|tomorrow)|(next\\s+)?(${WEEKDAY})|(\\d{1,2})\\s+(${MONTH})|in\\s+(\\d{1,4})\\s+days?`,
      ),
      read: ([, relativeDay, next, weekday, dayOfMonth, month, daysAhead]) => {
        if (relativeDay) {
          return {
            day: addDays(today, relativeDay.toLowerCase() === 'today' ? 0 : 1),
          };
        }
        if (weekday) {
          return {
            day: next ? dayNextWeek(today, weekdayNumber(weekday)) : comingDay(today, weekdayNumber(weekday)),
          };
        }
        if (month) {
          const day = comingDate(today, MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1, Number(dayOfMonth));
          return day === null ? null : {day};
        }
        return {day: addDays(today, Number(daysAhead))};
      },
    },
    {
      field: 'time',
      pattern: wholeWords(
        `at\\s+${CLOCK_AFTER_AT}|(\\d{1,2})(?::(\\d{2}))?\\s*(${AM_PM})|(\\d{1,2}):(\\d{2})${NO_AM_PM_LEFT}`,
      ),
      read: match => {
        const [hour, minutes, meridiem] = match[1]
          ? match.slice(1, 4)
          : match[4]
          ? match.slice(4, 7)
          : match.slice(7, 9);
        const time = readMinute(hour, minutes, meridiem);
        return time === null ? null : {time};
      },
    },
    {
      field: 'important',
      pattern: wholeWords('!'),
      read: () => ({important: true}),
    },
  ];
}

function listMatchers(lists: TaskList[]): Matcher[] {
  if (lists.length === 0) {
    return [];
  }
  const longestFirst = [...lists].sort((first, second) => second.name.length - first.name.length);
  const names = longestFirst.map(list => list.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return [
    {
      field: 'list',
      pattern: wholeWords(`#(${names.join('|')})`),
      read: ([, name]) => {
        const list = lists.find(each => each.name.toLowerCase() === name.toLowerCase());
        return list ? {list: list.id} : null;
      },
    },
  ];
}

const toMinutes = (hours = '0', minutes = '0') => Number(hours) * 60 + Number(minutes);

/** Without am or pm, the hours 1 to 6 are the afternoon's. A leading zero, as in `03:00`, means the 24-hour clock. */
function readMinute(hourText: string, minutesText = '0', meridiem?: string): number | null {
  const hour = Number(hourText);
  const minutes = Number(minutesText);
  const isOnTheClock = meridiem ? hour >= 1 && hour <= 12 : hour <= 23;
  if (!isOnTheClock || minutes > 59) {
    return null;
  }
  if (meridiem) {
    return ((hour % 12) + (meridiem.toLowerCase().startsWith('p') ? 12 : 0)) * 60 + minutes;
  }
  const isAfternoon = !hourText.startsWith('0') && hour >= 1 && hour <= 6;
  return (isAfternoon ? hour + 12 : hour) * 60 + minutes;
}

const weekdayNumber = (word: string) =>
  WEEKDAY_NAMES.findIndex(name => name.toLowerCase() === word.slice(0, 3).toLowerCase());

/** The next such day, never today. */
const comingDay = (today: string, weekday: number) => addDays(today, ((weekday - weekdayOf(today) + 6) % 7) + 1);

const dayNextWeek = (today: string, weekday: number) => addDays(startOfWeek(today), 7 + ((weekday + 6) % 7));

/** This year's date if it is still to come, else next year's; null if neither year has it. */
function comingDate(today: string, month: number, dayOfMonth: number): string | null {
  const thisYear = Number(today.slice(0, 4));
  const days = [thisYear, thisYear + 1].map(year => `${year}-${twoDigits(month)}-${twoDigits(dayOfMonth)}`);
  // A day the month does not have comes back from the calendar as another one.
  return days.find(day => day >= today && addDays(day, 0) === day) ?? null;
}
