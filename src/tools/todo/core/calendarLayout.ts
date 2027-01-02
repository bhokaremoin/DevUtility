// The arithmetic of the hour calendar. Times are minutes after midnight.

const MINUTES_PER_DAY = 24 * 60;
const SNAP_MINUTES = 15;
const SHORTEST_FREE_GAP_MINUTES = 45;

interface TimeRange {
  startMinute: number;
  endMinute: number;
}

export interface TimedBlock extends TimeRange {
  id: string;
}

type PlacedBlock = TimedBlock & {column: number; columnCount: number};

// A block with no length or a reversed one is still drawn, and one that runs past midnight stops there.
function withinDay(block: TimedBlock): TimedBlock {
  const endMinute = block.endMinute > block.startMinute ? block.endMinute : block.startMinute + SNAP_MINUTES;
  return {...block, endMinute: Math.min(endMinute, MINUTES_PER_DAY)};
}

/**
 * Places overlapping blocks side by side. Blocks connected by overlaps share one `columnCount`, so that
 * they are all drawn equally wide. Returned by start, then longer first, then id.
 */
export function layOutBlocks(blocks: TimedBlock[]): PlacedBlock[] {
  const sorted = blocks
    .map(withinDay)
    .sort(
      (one, other) =>
        one.startMinute - other.startMinute || other.endMinute - one.endMinute || one.id.localeCompare(other.id),
    );

  const placed: PlacedBlock[] = [];
  let group: PlacedBlock[] = [];
  let columnEnds: number[] = [];
  const closeGroup = () => {
    placed.push(...group.map(block => ({...block, columnCount: columnEnds.length})));
    group = [];
    columnEnds = [];
  };

  for (const block of sorted) {
    if (columnEnds.every(end => end <= block.startMinute)) {
      closeGroup();
    }
    const freeColumn = columnEnds.findIndex(end => end <= block.startMinute);
    const column = freeColumn === -1 ? columnEnds.length : freeColumn;
    columnEnds[column] = block.endMinute;
    group.push({...block, column, columnCount: 0});
  }
  closeGroup();

  return placed;
}

/** The stretches of at least 45 minutes between `from` and `to` that no block takes up. */
export function freeGaps(blocks: TimedBlock[], from: number, to: number): TimeRange[] {
  const gaps: TimeRange[] = [];
  let freeFrom = from;
  const addGapUntil = (endMinute: number) => {
    if (endMinute - freeFrom >= SHORTEST_FREE_GAP_MINUTES) {
      gaps.push({startMinute: freeFrom, endMinute});
    }
  };

  const byStart = blocks.map(withinDay).sort((one, other) => one.startMinute - other.startMinute);
  for (const block of byStart) {
    addGapUntil(Math.min(block.startMinute, to));
    freeFrom = Math.max(freeFrom, block.endMinute);
  }
  addGapUntil(to);

  return gaps;
}

/** "45 min", "2 h" or "1 h 30 min". */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const minutesLeft = minutes % 60;
  if (hours === 0) {
    return `${minutesLeft} min`;
  }
  return minutesLeft === 0 ? `${hours} h` : `${hours} h ${minutesLeft} min`;
}

/** The time at `offsetY` points below midnight, to the nearest quarter hour of the same day. */
export function minuteAt(offsetY: number, hourHeight: number): number {
  const minute = Math.round(((offsetY / hourHeight) * 60) / SNAP_MINUTES) * SNAP_MINUTES;
  return Math.min(Math.max(minute, 0), MINUTES_PER_DAY - SNAP_MINUTES);
}
