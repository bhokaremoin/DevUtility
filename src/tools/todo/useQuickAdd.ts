import {useCallback, useRef, useState} from 'react';
import {MISSING_TITLE_MESSAGE, parseQuickAdd, PlainText, QuickAddPart, QuickAddResult} from './core/quickAdd';
import {quickAddChips} from './core/quickAddChips';
import {plainTextAfterEdit} from './core/quickAddPlainText';
import {describeSchedule} from './core/taskDetails';
import type {Clock, Task, TaskList} from './core/types';

interface QuickAddInput {
  clock: Clock;
  lists: TaskList[];
  /** Resolves to null when the task was not saved; `retry` is then offered as "Try again". */
  add: (quickAdd: QuickAddResult, retry: () => void) => Promise<Task | null>;
}

interface Line {
  text: string;
  plainText: PlainText;
}

const EMPTY_LINE: Line = {text: '', plainText: []};

/** The state of the add field, from typing to saved. */
export function useQuickAdd({clock, lists, add}: QuickAddInput) {
  const [line, setLine] = useState(EMPTY_LINE);
  const [isTitleMissing, setIsTitleMissing] = useState(false);
  const [addedNote, setAddedNote] = useState<string | null>(null);
  // Typing and Return can arrive faster than the component renders, so they work on the ref.
  const latestLine = useRef(line);
  const isSaving = useRef(false);

  const updateLine = useCallback((nextLine: Line) => {
    latestLine.current = nextLine;
    setLine(nextLine);
    setIsTitleMissing(false);
    setAddedNote(null);
  }, []);

  const changeText = useCallback(
    (text: string) => {
      const {text: textBefore, plainText} = latestLine.current;
      updateLine({text, plainText: plainTextAfterEdit(plainText, textBefore, text)});
    },
    [updateLine],
  );

  const makePlain = useCallback(
    ({text, start}: QuickAddPart) => {
      const current = latestLine.current;
      updateLine({...current, plainText: [...current.plainText, {text, start}]});
    },
    [updateLine],
  );

  const submit = async () => {
    if (isSaving.current) {
      return;
    }
    const {text, plainText} = latestLine.current;
    const quickAdd = parseQuickAdd(text, {now: clock.now(), lists, plainText});
    if (quickAdd.title === '') {
      setIsTitleMissing(true);
      return;
    }

    isSaving.current = true;
    const task = await add(quickAdd, () => latestSubmit.current());
    isSaving.current = false;
    if (task) {
      const textNow = latestLine.current.text;
      // What was typed while saving is the start of the next task.
      updateLine({text: textNow.startsWith(text) ? textNow.slice(text.length) : textNow, plainText: []});
      setAddedNote(`Added to ${describeSchedule(task)}.`);
    }
  };
  const latestSubmit = useRef(submit);
  latestSubmit.current = submit;

  const context = {now: clock.now(), lists, plainText: line.plainText};
  const {title, message} = parseQuickAdd(line.text, context);

  return {
    text: line.text,
    chips: quickAddChips(line.text, context),
    // Asking for a title only once Return was pressed: a line can well begin with its day.
    message: isTitleMissing ? MISSING_TITLE_MESSAGE : title === '' ? null : message,
    addedNote,
    changeText,
    makePlain,
    submit,
    clear: () => updateLine(EMPTY_LINE),
  };
}
