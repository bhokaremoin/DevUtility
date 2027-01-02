import {afterEach, beforeEach, describe, expect, it, jest} from '@jest/globals';
import {act} from 'react-test-renderer';
import {createClock} from '../../src/tools/todo/todoClock';
import {useToday} from '../../src/tools/todo/useToday';
import {renderHook} from '../../src/tools/todo/testing/renderHook';

let wakeTheMac = () => {};
jest.mock('../../src/shared/native/systemWake', () => ({
  onSystemWake: (listener: () => void) => {
    wakeTheMac = listener;
    return () => {
      wakeTheMac = () => {};
    };
  },
}));

const SECOND = 1_000;
const HOUR = 3_600 * SECOND;

async function renderToday() {
  const clock = createClock();
  const onCheck = jest.fn();
  const today = await renderHook(() => useToday(clock, onCheck));
  return {today, onCheck};
}

describe('keeping up with today', () => {
  beforeEach(() => {
    jest.useFakeTimers({now: new Date(2027, 0, 5, 23, 59, 55)});
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('checks at launch, and at each midnight after it', async () => {
    const {onCheck} = await renderToday();
    expect(onCheck).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(4 * SECOND);
    expect(onCheck).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(SECOND);
    expect(onCheck).toHaveBeenCalledTimes(2);

    jest.advanceTimersByTime(24 * HOUR);
    expect(onCheck).toHaveBeenCalledTimes(3);
  });

  it('checks when the Mac wakes, and counts to midnight anew, as timers stand still during sleep', async () => {
    const {onCheck} = await renderToday();

    jest.setSystemTime(new Date(2027, 0, 6, 22, 0));
    act(() => wakeTheMac());
    expect(onCheck).toHaveBeenCalledTimes(2);

    jest.advanceTimersByTime(2 * HOUR - SECOND);
    expect(onCheck).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(SECOND);
    expect(onCheck).toHaveBeenCalledTimes(3);
  });

  it('checks when asked to, as when the panel opens', async () => {
    const {today, onCheck} = await renderToday();

    act(() => today.current());

    expect(onCheck).toHaveBeenCalledTimes(2);
  });

  it('stops with its panel', async () => {
    const {today, onCheck} = await renderToday();

    today.unmount();
    wakeTheMac();
    jest.advanceTimersByTime(24 * HOUR);

    expect(onCheck).toHaveBeenCalledTimes(1);
  });
});
