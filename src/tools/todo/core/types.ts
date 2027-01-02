export type Status = 'open' | 'done' | 'skipped' | 'deleted';

/** `minute` is minutes after midnight, wall-clock, on `day` (`YYYY-MM-DD`). */
export type Reminder = {kind: 'beforeStart'; minutes: number} | {kind: 'at'; day: string; minute: number} | null;

/** A reminder as a series keeps it. `daysAfter` counts from an occurrence's day, and is negative before it. */
export type SeriesReminder = {kind: 'beforeStart'; minutes: number} | {kind: 'at'; daysAfter: number; minute: number} | null;

export type RepeatRule =
  | {kind: 'daily'}
  /** 0 is Sunday. A weekly rule has one weekday. */
  | {kind: 'weekdays'; weekdays: number[]}
  | {kind: 'monthly'; dayOfMonth: number};

export interface Clock {
  now(): Date;
}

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
  /** The series this one was split off from by a change to "this and future ones", or its own id. */
  originalSeriesId: string;
  repeatRule: RepeatRule;
  title: string;
  notes: string;
  listId: string;
  startMinute: number | null;
  durationMinutes: number | null;
  reminder: SeriesReminder;
  isImportant: boolean;
  firstDay: string;
  lastDay: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A repeating task as one line of series: a change to "this and future ones" adds the next part. */
export interface RepeatingTask {
  /** The part the occurrence in question belongs to. */
  current: TaskSeries;
  parts: TaskSeries[];
}

/** A future day of a series that is drawn in the calendar but is not a task yet. */
export interface PreviewOccurrence {
  seriesId: string;
  day: string;
  title: string;
  listId: string;
  startMinute: number | null;
  durationMinutes: number | null;
  /** For this day. */
  reminder: Reminder;
}

/** Where a task sits in time: the value a `moved` history entry keeps. */
export interface Schedule {
  day: string | null;
  startMinute: number | null;
}

export type HistoryKind = 'created' | 'changed' | 'moved' | 'completed' | 'reopened' | 'skipped' | 'deleted' | 'restored';

/** What a `changed` entry is about. Day and start time are recorded together, as `moved`. */
export type HistoryField = 'title' | 'notes' | 'listId' | 'durationMinutes' | 'reminder' | 'isImportant' | 'repeat';

/** Old and new values are stored as ids, numbers and JSON, not as sentences, so the wording can change later. */
export interface HistoryEntry {
  id: string;
  taskId: string;
  kind: HistoryKind;
  field: HistoryField | null;
  oldValue: string | null;
  newValue: string | null;
  changedAt: string;
  deviceName: string;
  isAutomatic: boolean;
}
