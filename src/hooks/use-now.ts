import { useEffect, useState } from 'react';

/**
 * Returns the current timestamp, refreshed on an interval. Starts at 0 until
 * the first timer tick so renders stay pure (no Date.now() in render body).
 */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(0);

  useEffect(() => {
    const update = () => setNow(Date.now());
    const kickoff = setTimeout(update, 0);
    const interval = setInterval(update, intervalMs);
    return () => {
      clearTimeout(kickoff);
      clearInterval(interval);
    };
  }, [intervalMs]);

  return now;
}
