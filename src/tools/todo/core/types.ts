export type Status = 'open' | 'done' | 'skipped' | 'deleted';

/** `minute` is minutes after midnight, wall-clock, on `day` (`YYYY-MM-DD`). */
export type Reminder = {kind: 'beforeStart'; minutes: number} | {kind: 'at'; day: string; minute: number} | null;

export type RepeatRule =
  | {kind: 'daily'}
  /** 0 is Sunday. A weekly rule has one weekday. */
  | {kind: 'weekdays'; weekdays: number[]}
  | {kind: 'monthly'; dayOfMonth: number};

export interface Task {
  id: string;
  title: string;
  notes: string;
  listId: string;
  day: string | null;
  startMinute: number | null;
  durationMinutes: number | null;
  reminder: Reminder;
  isImportant: boolean;
  status: Status;
  doneAt: string | null;
  snoozedUntil: string | null;
  seriesId: string | null;
  occurrenceDay: string | null;
  timesMoved: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskList {
  id: string;
  name: string;
  color: string;
  position: number;
}

/** The repeat rule of a task and the values its new occurrences start with. */
export interface TaskSeries {
  id: string;
  repeatRule: RepeatRule;
  title: string;
  notes: string;
  listId: string;
  startMinute: number | null;
  durationMinutes: number | null;
  reminder: Reminder;
  isImportant: boolean;
  firstDay: string;
  lastDay: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface HistoryEntry {
  id: string;
  taskId: string;
  kind: string;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  changedAt: string;
  deviceName: string;
  isAutomatic: boolean;
}
