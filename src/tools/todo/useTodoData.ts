import {useCallback, useMemo, useRef, useState} from 'react';
import type {Database} from './core/database';
import {toDay} from './core/days';
import type {QuickAddResult} from './core/quickAdd';
import {SeriesActions} from './core/seriesActions';
import {TaskActions} from './core/taskActions';
import type {Clock, Task} from './core/types';
import {prepareOnce} from './prepareOnce';
import {readTodoSnapshot, TodoSnapshot} from './todoSnapshot';

export interface TodoError {
  message: string;
  retry: () => void;
}

interface TodoDataInput {
  database: Database;
  clock: Clock;
  deviceName: string;
}

/** The tasks on screen and the changes to them. Everything is null until the first read has succeeded. */
export function useTodoData({database, clock, deviceName}: TodoDataInput) {
  const [snapshot, setSnapshot] = useState<TodoSnapshot | null>(null);
  const [readError, setReadError] = useState<TodoError | null>(null);
  // Apart from the read error, so that a reload in the background does not hide a change that was not saved.
  const [changeError, setChangeError] = useState<TodoError | null>(null);
  const latestReadNumber = useRef(0);

  const {tasks, series} = useMemo(() => {
    const taskActions = new TaskActions(database, clock, deviceName);
    return {tasks: taskActions, series: new SeriesActions(database, clock, deviceName, taskActions)};
  }, [database, clock, deviceName]);

  /** Brings repeating tasks up to today and reads everything. Run it whenever today may have changed. */
  const reload = useCallback(async () => {
    const readNumber = ++latestReadNumber.current;
    // A slow read must not put back what a later one has already replaced.
    const isLatest = () => readNumber === latestReadNumber.current;
    try {
      await prepareOnce(database);
      const today = toDay(clock.now());
      await series.rollForward(today);
      const nextSnapshot = await readTodoSnapshot(database, today);
      if (isLatest()) {
        setSnapshot(nextSnapshot);
        setReadError(null);
      }
    } catch (error) {
      if (isLatest()) {
        setReadError({message: messageOf(error), retry: reload});
      }
    }
  }, [database, clock, series]);

  const change = useCallback(
    async <Result>(write: () => Promise<Result>, retry?: () => void): Promise<Result | null> => {
      let result: Result;
      try {
        result = await write();
      } catch (error) {
        setChangeError({
          message: messageOf(error),
          retry: () => {
            setChangeError(null);
            (retry ?? (() => change(write)))();
          },
        });
        return null;
      }
      setChangeError(null);
      await reload();
      return result;
    },
    [reload],
  );

  const actions = useMemo(
    () => ({
      /** Resolves to null when nothing was saved; `retry` is what "Try again" then does. */
      add: async ({title, fields, rule}: QuickAddResult, retry: () => void): Promise<Task | null> => {
        if (snapshot === null) {
          await reload();
          return null;
        }
        const newTask = {listId: snapshot.lists[0].id, ...fields, title};
        return change(
          () => (rule ? series.createRepeating({...newTask, day: fields.day!}, rule) : tasks.create(newTask)),
          retry,
        );
      },
      toggleDone: (task: Task) =>
        change(() => (task.status === 'done' ? tasks.reopen(task.id) : tasks.complete(task.id))),
      moveOverdueToToday: () => change(() => tasks.moveToToday(snapshot!.agenda.overdue.map(task => task.id))),
    }),
    [snapshot, change, reload, series, tasks],
  );

  return {
    agenda: snapshot?.agenda ?? null,
    lists: snapshot?.lists ?? null,
    repeatRules: snapshot?.repeatRules ?? null,
    actions,
    reload,
    error: changeError ?? readError,
  };
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
