import {describe, expect, it, jest} from '@jest/globals';
import {act} from 'react-test-renderer';
import type {QuickAddResult} from '../../src/tools/todo/core/quickAdd';
import {newTask} from '../../src/tools/todo/core/taskFields';
import type {Task, TaskList} from '../../src/tools/todo/core/types';
import {useQuickAdd} from '../../src/tools/todo/useQuickAdd';
import {renderHook} from '../../src/tools/todo/testing/renderHook';

const clock = {now: () => new Date(2027, 0, 5, 11, 20)};
const lists: TaskList[] = [{id: 'work', name: 'Work', color: '#8CC4EE', position: 0}];
const saved = async ({title, fields}: QuickAddResult): Promise<Task | null> =>
  newTask({...fields, title, listId: 'work'}, '');

async function renderQuickAdd(addTask: (quickAdd: QuickAddResult, retry: () => void) => Promise<Task | null> = saved) {
  const add = jest.fn(addTask);
  const field = await renderHook(() => useQuickAdd({clock, lists, add}));
  return {
    add,
    field,
    type: (text: string) => act(() => field.current.changeText(text)),
    submit: () => act(() => field.current.submit()),
    labels: () => field.current.chips.map(chip => chip.label),
  };
}

describe('the add field', () => {
  it('adds what was typed, empties itself and says where the task went', async () => {
    const {add, field, type, submit} = await renderQuickAdd();
    type('Call bank tomorrow 3pm');

    await submit();

    expect(add.mock.calls[0][0]).toMatchObject({title: 'Call bank', fields: {day: '2027-01-06', startMinute: 900}});
    expect(field.current.text).toBe('');
    expect(field.current.addedNote).toBe('Added to Wed 6 Jan, 15:00.');

    type('B');
    expect(field.current.addedNote).toBeNull();
  });

  it.each(['tomorrow 3pm', '', '   '])('refuses %j, keeps it and asks for a title', async text => {
    const {add, field, type, submit} = await renderQuickAdd();
    type(text);
    expect(field.current.message).toBeNull();

    await submit();

    expect(add).not.toHaveBeenCalled();
    expect(field.current.text).toBe(text);
    expect(field.current.message).toBe('Type a title for the task.');
  });

  it('shows any other message while typing and still adds', async () => {
    const {add, field, type, submit} = await renderQuickAdd();
    type('Call bank #wrok');
    expect(field.current.message).toBe('There is no list called "wrok".');

    await submit();

    expect(add).toHaveBeenCalledTimes(1);
    expect(field.current.text).toBe('');
  });

  it('keeps a part plain while the text before it changes', async () => {
    const {field, type, labels} = await renderQuickAdd();
    type('Call tomorrow 3pm');
    act(() => field.current.makePlain(field.current.chips[0].part));
    expect(labels()).toEqual(['Today 15:00']);

    type('Please call tomorrow 3pm');

    expect(labels()).toEqual(['Today 15:00']);
  });

  it('keeps the text when saving fails, and adds it when tried again', async () => {
    let isBroken = true;
    let retry = () => {};
    const {add, field, type, submit} = await renderQuickAdd(async (quickAdd, tryAgain) => {
      retry = tryAgain;
      return isBroken ? null : saved(quickAdd);
    });
    type('Call bank');
    await submit();
    expect(field.current.text).toBe('Call bank');

    isBroken = false;
    type('Call bank today');
    await act(async () => retry());

    expect(add.mock.calls[1][0]).toMatchObject({title: 'Call bank', fields: {day: '2027-01-05'}});
    expect(field.current.text).toBe('');
  });

  it('adds one task for two quick presses of Return and keeps what was typed meanwhile', async () => {
    let finishSaving = (_task: Task | null) => {};
    const {add, field, type} = await renderQuickAdd(
      () =>
        new Promise(resolve => {
          finishSaving = resolve;
        }),
    );
    type('Call bank');
    await act(async () => {
      field.current.submit();
      field.current.submit();
    });
    type('Call bankBuy');

    await act(async () => finishSaving(newTask({title: 'Call bank', listId: 'work'}, '')));

    expect(add).toHaveBeenCalledTimes(1);
    expect(field.current.text).toBe('Buy');
  });
});
