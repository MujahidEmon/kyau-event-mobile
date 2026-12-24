import { useEffect, useState } from 'react';

/**
 * Returns the current timestamp, refreshed on an interval. Seeds the value on
 * first render so screens don't needlessly render twice when they mount.
 */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    // Also runs when a paused tab reopens, where the last value can be old.
    const catchUp = setTimeout(
      () => setNow((current) => (Date.now() - current > 1000 ? Date.now() : current)),
      0,
    );
    const interval = setInterval(() => setNow(Date.now()), intervalMs);
    return () => {
      clearTimeout(catchUp);
      clearInterval(interval);
    };
  }, [intervalMs]);

  return now;
}
