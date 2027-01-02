// How a series is laid out in the `task_series` table.

import type {SqlValue, Statement} from './database';
import {decodeSeriesReminder, encodeSeriesReminder} from './seriesReminder';
import type {RepeatRule, TaskSeries} from './types';

export interface SeriesRow {
  id: string;
  original_series_id: string;
  repeat_rule: string;
  title: string;
  notes: string;
  list_id: string;
  start_minute: number | null;
  duration_minutes: number | null;
  reminder: string | null;
  is_important: number;
  first_day: string;
  last_day: string | null;
  created_at: string;
  updated_at: string;
}

/** Always writes the keys in one order, so that equal rules are equal text. */
export function encodeRule(rule: RepeatRule): string {
  switch (rule.kind) {
    case 'daily':
      return JSON.stringify({kind: rule.kind});
    case 'weekdays':
      return JSON.stringify({kind: rule.kind, weekdays: rule.weekdays});
    case 'monthly':
      return JSON.stringify({kind: rule.kind, dayOfMonth: rule.dayOfMonth});
  }
}

export function decodeRule(text: string): RepeatRule {
  return JSON.parse(text) as RepeatRule;
}

export function seriesFromRow(row: SeriesRow): TaskSeries {
  return {
    id: row.id,
    originalSeriesId: row.original_series_id,
    repeatRule: decodeRule(row.repeat_rule),
    title: row.title,
    notes: row.notes,
    listId: row.list_id,
    startMinute: row.start_minute,
    durationMinutes: row.duration_minutes,
    reminder: decodeSeriesReminder(row.reminder),
    isImportant: row.is_important === 1,
    firstDay: row.first_day,
    lastDay: row.last_day,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function insertSeries(series: TaskSeries): Statement {
  const columns: Record<string, SqlValue> = {
    id: series.id,
    original_series_id: series.originalSeriesId,
    ...contentColumns(series),
    first_day: series.firstDay,
    last_day: series.lastDay,
    created_at: series.createdAt,
    updated_at: series.updatedAt,
  };
  const names = Object.keys(columns);
  return {
    sql: `INSERT INTO task_series (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
    params: Object.values(columns),
  };
}

/** An ended series keeps no text: each occurrence has its own, and "Remove for good" must leave no copy. */
export function clearSeriesText(id: string, updatedAt: string): Statement {
  return {sql: "UPDATE task_series SET title = '', notes = '', updated_at = ? WHERE id = ?", params: [updatedAt, id]};
}

/** A title is never empty otherwise. */
export const isTextCleared = (series: TaskSeries) => series.title === '';

/** Whether both repeat the same way and start new occurrences with the same values. */
export function hasSameContent(one: TaskSeries, other: TaskSeries): boolean {
  return JSON.stringify(contentColumns(one)) === JSON.stringify(contentColumns(other));
}

function contentColumns(series: TaskSeries) {
  return {
    repeat_rule: encodeRule(series.repeatRule),
    title: series.title,
    notes: series.notes,
    list_id: series.listId,
    start_minute: series.startMinute,
    duration_minutes: series.durationMinutes,
    reminder: encodeSeriesReminder(series.reminder),
    is_important: series.isImportant ? 1 : 0,
  };
}
