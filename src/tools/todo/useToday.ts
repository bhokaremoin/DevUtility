import {useCallback, useEffect, useRef} from 'react';
import {onSystemWake} from '../../shared/native/systemWake';
import {millisecondsUntilTomorrow} from './core/days';
import type {Clock} from './core/types';

/**
 * Calls `onCheck` whenever today may have become another day: at launch, at each local midnight and when
 * the Mac wakes. Returns the same check, for when the panel opens.
 */
export function useToday(clock: Clock, onCheck: () => void): () => void {
  const midnightTimer = useRef<ReturnType<typeof setTimeout>>();

  const checkToday = useCallback(() => {
    // Counted anew on every check, because a timer stands still while the Mac sleeps.
    clearTimeout(midnightTimer.current);
    midnightTimer.current = setTimeout(checkToday, millisecondsUntilTomorrow(clock.now()));
    onCheck();
  }, [clock, onCheck]);

  useEffect(() => {
    checkToday();
    const stopListening = onSystemWake(checkToday);
    return () => {
      clearTimeout(midnightTimer.current);
      stopListening();
    };
  }, [checkToday]);

  return checkToday;
}
