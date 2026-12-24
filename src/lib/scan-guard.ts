/**
 * Stops one ticket being submitted repeatedly while it stays in front of the
 * camera. The code is accepted again once it has been out of view for `windowMs`.
 */
export function createScanGuard(windowMs = 2500) {
  let last: { value: string; at: number } | null = null;
  return {
    accept(value: string, now: number): boolean {
      const repeat = last !== null && last.value === value && now - last.at < windowMs;
      last = { value, at: now };
      return !repeat;
    },
    /** Restart the window when the camera resumes after a pause. */
    resume(now: number) {
      if (last) last.at = now;
    },
    /** Allow an immediate retry, e.g. after a connection failure. */
    reset() {
      last = null;
    },
  };
}
