import {describe, expect, it} from '@jest/globals';
import {
  formatDuration,
  freeGaps,
  layOutBlocks,
  minuteAt,
  TimedBlock,
} from '../../src/tools/todo/core/calendarLayout';

/** `at(9, 30)` is 9:30 in minutes after midnight. */
const at = (hour: number, minute = 0) => hour * 60 + minute;

const block = (id: string, startMinute: number, endMinute: number): TimedBlock => ({id, startMinute, endMinute});

const columns = (blocks: TimedBlock[]) =>
  layOutBlocks(blocks).map(({id, column, columnCount}) => [id, column, columnCount]);

describe('todo calendar columns', () => {
  it('puts overlapping blocks side by side', () => {
    expect(columns([block('a', at(9), at(10)), block('b', at(9, 30), at(10, 30))])).toEqual([
      ['a', 0, 2],
      ['b', 1, 2],
    ]);
  });

  it('gives blocks that only touch the full width each', () => {
    expect(columns([block('a', at(9), at(10)), block('b', at(10), at(11))])).toEqual([
      ['a', 0, 1],
      ['b', 0, 1],
    ]);
  });

  it('starts a new group with a block that only touches the one before', () => {
    const blocks = [block('a', at(9), at(10)), block('b', at(9), at(10)), block('c', at(10), at(11))];

    expect(columns(blocks)).toEqual([
      ['a', 0, 2],
      ['b', 1, 2],
      ['c', 0, 1],
    ]);
  });

  it('shares one column count across a chain of overlaps, reusing a freed column', () => {
    const chain = [block('a', at(9), at(10)), block('b', at(9, 30), at(11)), block('c', at(10, 30), at(12))];

    expect(columns(chain)).toEqual([
      ['a', 0, 2],
      ['b', 1, 2],
      ['c', 0, 2],
    ]);
  });

  it('counts the columns of each group on its own', () => {
    const blocks = [block('a', at(9), at(10)), block('b', at(9), at(10)), block('c', at(14), at(15))];

    expect(columns(blocks)).toEqual([
      ['a', 0, 2],
      ['b', 1, 2],
      ['c', 0, 1],
    ]);
  });

  it('returns blocks by start, then longer first, then id', () => {
    const blocks = [
      block('a later', at(11), at(12)),
      block('b short', at(9), at(9, 30)),
      block('d long', at(9), at(10)),
      block('c long', at(9), at(10)),
    ];

    expect(layOutBlocks(blocks).map(each => each.id)).toEqual(['c long', 'd long', 'b short', 'a later']);
  });

  it('ends a block that runs past midnight at midnight', () => {
    const [late] = layOutBlocks([block('late', at(23, 30), at(25, 30))]);

    expect(late.endMinute).toBe(1440);
  });

  it.each([
    ['no length', at(9)],
    ['a reversed length', at(8)],
  ])('draws a block with %s as 15 minutes long', (_, endMinute) => {
    const blocks = [block('broken', at(9), endMinute), block('overlapping', at(9, 10), at(10))];

    expect(layOutBlocks(blocks)).toEqual([
      {id: 'broken', startMinute: at(9), endMinute: at(9, 15), column: 0, columnCount: 2},
      {id: 'overlapping', startMinute: at(9, 10), endMinute: at(10), column: 1, columnCount: 2},
    ]);
  });

  it('leaves the blocks it was given as they were', () => {
    const blocks = [block('late', at(23, 30), at(25, 30)), block('early', at(9), at(9))];

    layOutBlocks(blocks);

    expect(blocks).toEqual([block('late', at(23, 30), at(25, 30)), block('early', at(9), at(9))]);
  });
});

describe('todo free time', () => {
  const gaps = (blocks: TimedBlock[], from: number, to: number) =>
    freeGaps(blocks, from, to).map(({startMinute, endMinute}) => [startMinute, endMinute]);

  it('finds only the gaps long enough to use', () => {
    const blocks = [
      block('a', at(9, 30), at(9, 45)),
      block('b', at(11, 30), at(12, 15)),
      block('c', at(12, 30), at(13, 30)),
    ];

    expect(gaps(blocks, at(11, 20), at(18))).toEqual([[at(13, 30), at(18)]]);
  });

  it('counts a gap of 45 minutes but not one of 44', () => {
    const blocks = [block('a', at(10), at(11)), block('b', at(11, 45), at(12)), block('c', at(12, 44), at(14))];

    expect(gaps(blocks, at(10), at(14))).toEqual([[at(11), at(11, 45)]]);
  });

  it('merges overlapping and enclosed blocks, in whatever order they come', () => {
    const blocks = [
      block('overlapping', at(11), at(13)),
      block('outer', at(10), at(12)),
      block('enclosed', at(10, 15), at(10, 30)),
    ];

    expect(gaps(blocks, at(9), at(15))).toEqual([
      [at(9), at(10)],
      [at(13), at(15)],
    ]);
  });

  it('keeps gaps within the hours asked for', () => {
    const blocks = [block('before', at(7), at(8)), block('after', at(19), at(20)), block('night', at(21), at(22))];

    expect(gaps(blocks, at(9), at(18))).toEqual([[at(9), at(18)]]);
  });

  it('counts a block with no length as 15 minutes', () => {
    expect(gaps([block('a', at(10), at(10))], at(9), at(12))).toEqual([
      [at(9), at(10)],
      [at(10, 15), at(12)],
    ]);
  });

  it.each([
    ['equal to', at(18)],
    ['before', at(9)],
  ])('finds nothing when the end is %s the start', (_, to) => {
    expect(freeGaps([block('a', at(12), at(13))], at(18), to)).toEqual([]);
  });
});

describe('todo durations', () => {
  it.each([
    [45, '45 min'],
    [60, '1 h'],
    [90, '1 h 30 min'],
    [120, '2 h'],
  ])('writes %i minutes as %s', (minutes, text) => {
    expect(formatDuration(minutes)).toBe(text);
  });
});

describe('todo time under the pointer', () => {
  const HOUR_HEIGHT = 48;

  it.each([
    [0, 0],
    [9 * HOUR_HEIGHT, at(9)],
    [9 * HOUR_HEIGHT + 5, at(9)],
    [9 * HOUR_HEIGHT + 7, at(9, 15)],
  ])('snaps %i points to the nearest quarter hour', (offsetY, minute) => {
    expect(minuteAt(offsetY, HOUR_HEIGHT)).toBe(minute);
  });

  it('stays within the day', () => {
    expect(minuteAt(-100, HOUR_HEIGHT)).toBe(0);
    expect(minuteAt(24 * HOUR_HEIGHT + 100, HOUR_HEIGHT)).toBe(at(23, 45));
  });
});
