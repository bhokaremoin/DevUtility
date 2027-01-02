// How a task goes from one status to another, together with its history entry.

import type {Statement} from './database';
import {ChangeOrigin, recordChange, statusChange} from './taskHistory';
import {TaskRow, updateTaskColumns} from './taskRows';
import type {HistoryKind, Status} from './types';

export interface StatusTransition {
  from: Status[];
  kind: HistoryKind;
  columns: (row: TaskRow, now: string) => Partial<TaskRow>;
}

export const COMPLETE: StatusTransition = {
  from: ['open', 'skipped'],
  kind: 'completed',
  columns: (_row, now) => ({status: 'done', done_at: now, snoozed_until: null}),
};

export const REOPEN: StatusTransition = {
  from: ['done', 'skipped'],
  kind: 'reopened',
  columns: () => ({status: 'open', done_at: null}),
};

export const SKIP: StatusTransition = {
  from: ['open'],
  kind: 'skipped',
  columns: () => ({status: 'skipped', snoozed_until: null}),
};

export const REMOVE: StatusTransition = {
  from: ['open', 'done', 'skipped'],
  kind: 'deleted',
  columns: row => ({status: 'deleted', status_before_delete: row.status, snoozed_until: null}),
};

export const RESTORE: StatusTransition = {
  from: ['deleted'],
  kind: 'restored',
  columns: row => ({status: row.status_before_delete ?? 'open', status_before_delete: null}),
};

/** Nothing to write if the transition does not fit the task's status. */
export function planStatusChange(
  row: TaskRow,
  transition: StatusTransition,
  origin: ChangeOrigin,
  historyEntryId?: string,
): Statement[] {
  if (!transition.from.includes(row.status)) {
    return [];
  }
  return [
    updateTaskColumns(row.id, {...transition.columns(row, origin.changedAt), updated_at: origin.changedAt}),
    recordChange(row.id, statusChange(transition.kind), origin, historyEntryId),
  ];
}
