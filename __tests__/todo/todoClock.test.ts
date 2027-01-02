import {afterEach, describe, expect, it, jest} from '@jest/globals';
import {createClock} from '../../src/tools/todo/todoClock';

describe('the todo clock', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('is the real time in the app', () => {
    jest.useFakeTimers({now: new Date(2027, 5, 1, 8, 0)});

    expect(createClock().now()).toEqual(new Date(2027, 5, 1, 8, 0));
  });

  it('starts at the given local time in E2E runs and goes on from there', () => {
    jest.useFakeTimers({now: new Date(2027, 5, 1, 8, 0)});
    const clock = createClock('2027-01-05T23:59:55');

    expect(clock.now()).toEqual(new Date(2027, 0, 5, 23, 59, 55));
    jest.advanceTimersByTime(6_000);
    expect(clock.now()).toEqual(new Date(2027, 0, 6, 0, 0, 1));
  });
});
