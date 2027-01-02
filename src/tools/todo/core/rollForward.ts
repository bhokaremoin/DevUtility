// Brings every series up to today: creates the occurrences whose day has come and skips missed ones.

import type {Database, Statement} from './database';
import {derivedId} from './ids';
import {insertOccurrence, newOccurrence} from './occurrences';
import {occurrenceDays} from './repeatRules';
import {ChangeOrigin, recordChange, statusChange} from './taskHistory';
import {clearSeriesText, isTextCleared} from './seriesRows';
import {getAllSeries} from './taskQueries';
import type {TaskRow} from './taskRows';
import {planStatusChange, SKIP} from './taskStatus';
import type {TaskSeries} from './types';

export async function planRollForward(database: Database, today: string, device: ChangeOrigin): Promise<Statement[]> {
  const origin = {...device, isAutomatic: true};
  const partsByTask = groupBy(await getAllSeries(database), series => series.originalSeriesId);
  const takenDays = groupBy(await readTakenDays(database), each => each.original_series_id);
  const missedOccurrences = groupBy(await readMissedOccurrences(database, today), each => each.original_series_id);
  const statements: Statement[] = [];

  for (const [originalSeriesId, parts] of partsByTask) {
    const existingDays = new Set((takenDays.get(originalSeriesId) ?? []).map(each => each.occurrence_day));
    const missing = missingOccurrences(parts, existingDays, today);
    const arrivedDays = [...existingDays, ...missing.map(each => each.day)].filter(day => day <= today).sort();
    const latestDay = arrivedDays[arrivedDays.length - 1];

    for (const {series, day} of missing) {
      const occurrence = newOccurrence(series, day, origin.changedAt);
      if (day === latestDay) {
        statements.push(...insertOccurrence(occurrence, origin));
      } else {
        statements.push(
          ...insertOccurrence({...occurrence, status: 'skipped'}, origin),
          recordChange(occurrence.id, statusChange('skipped'), origin, skipEntryId(occurrence.id, 0)),
        );
      }
    }

    for (const missed of missedOccurrences.get(originalSeriesId) ?? []) {
      if (missed.occurrence_day < latestDay) {
        const earlierSkips = await countAutomaticSkips(database, missed.id);
        statements.push(...planStatusChange(missed, SKIP, origin, skipEntryId(missed.id, earlierSkips)));
      }
    }

    // By now every day up to today has its occurrence, so a series that ended before creates no more.
    for (const series of parts) {
      const isEnded = series.lastDay !== null && series.lastDay < today;
      if (isEnded && !isTextCleared(series)) {
        statements.push(clearSeriesText(series.id, origin.changedAt));
      }
    }
  }
  return statements;
}

/** Of any state: a day whose occurrence was deleted or removed for good is not filled again. */
function readTakenDays(database: Database) {
  return database.query<{original_series_id: string; occurrence_day: string}>(
    `SELECT task_series.original_series_id, tasks.occurrence_day
      FROM tasks JOIN task_series ON task_series.id = tasks.series_id`,
  );
}

/** Goes by the day the task is on now, so one moved to today or later, or without a day, is not missed. */
function readMissedOccurrences(database: Database, today: string) {
  return database.query<TaskRow & {original_series_id: string; occurrence_day: string}>(
    `SELECT tasks.*, task_series.original_series_id
      FROM tasks JOIN task_series ON task_series.id = tasks.series_id
      WHERE tasks.status = 'open' AND tasks.day < ?`,
    [today],
  );
}

function missingOccurrences(parts: TaskSeries[], existingDays: Set<string>, today: string) {
  return parts.flatMap(series => {
    const lastDay = series.lastDay !== null && series.lastDay < today ? series.lastDay : today;
    return occurrenceDays(series.repeatRule, series.firstDay, series.firstDay, lastDay)
      .filter(day => !existingDays.has(day))
      .map(day => ({series, day}));
  });
}

/** Derived, as two devices can skip the same occurrence. One that was reopened can be skipped again. */
function skipEntryId(occurrenceId: string, earlierSkips: number): string {
  return earlierSkips === 0
    ? derivedId(occurrenceId, 'skipped')
    : derivedId(occurrenceId, 'skipped', String(earlierSkips));
}

async function countAutomaticSkips(database: Database, taskId: string): Promise<number> {
  const [{skips}] = await database.query<{skips: number}>(
    "SELECT COUNT(*) AS skips FROM task_history WHERE task_id = ? AND kind = 'skipped' AND is_automatic = 1",
    [taskId],
  );
  return skips;
}

function groupBy<Item>(items: Item[], keyOf: (item: Item) => string): Map<string, Item[]> {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group) {
      group.push(item);
    } else {
      groups.set(keyOf(item), [item]);
    }
  }
  return groups;
}
