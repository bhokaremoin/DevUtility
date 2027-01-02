import type {Clock} from './core/types';

/** `e2eNow` is the local time an E2E run starts at, such as `2027-01-05T11:20:00`; time goes on from there. */
export function createClock(e2eNow?: string): Clock {
  const offset = e2eNow === undefined ? 0 : new Date(e2eNow).getTime() - Date.now();
  return {now: () => new Date(Date.now() + offset)};
}
