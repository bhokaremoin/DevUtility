// Days are wall-clock `YYYY-MM-DD` text. They are read and built from local date parts only:
// going through UTC would name the neighboring day for part of every day.

/** From Sunday. Spelled out rather than asked of Intl, so that every device words a day the same way. */
export const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const twoDigits = (value: number) => String(value).padStart(2, '0');

export function toDay(date: Date): string {
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
}

export function minuteOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

// Noon, so that a clock change never pushes the date onto the day before or after.
function atNoon(day: string, daysLater = 0): Date {
  const [year, month, dayOfMonth] = day.split('-').map(Number);
  return new Date(year, month - 1, dayOfMonth + daysLater, 12);
}

export function addDays(day: string, count: number): string {
  return toDay(atNoon(day, count));
}

/** Negative if `to` is the earlier day. */
export function daysBetween(from: string, to: string): number {
  // Rounded, as a clock change makes one of the days an hour shorter or longer.
  return Math.round((atNoon(to).getTime() - atNoon(from).getTime()) / (24 * 60 * 60_000));
}

/** 0 is Sunday, as in a repeat rule. */
export function weekdayOf(day: string): number {
  return atNoon(day).getDay();
}

/** The Monday of the week `day` is in. */
export function startOfWeek(day: string): string {
  return addDays(day, -((weekdayOf(day) + 6) % 7));
}
