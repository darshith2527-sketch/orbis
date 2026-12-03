/**
 * Injectable clock and id source.
 *
 * The engine never reads the wall clock directly, so tests are deterministic
 * and log timestamps are monotonic even on a machine whose clock steps back.
 */
export interface Clock {
  now(): number;
}

export const systemClock: Clock = { now: () => Date.now() };

/** A clock that advances by a fixed step on every read. For tests. */
export function fakeClock(start = 1_000_000, step = 1000): Clock {
  let t = start - step;
  return {
    now() {
      t += step;
      return t;
    },
  };
}
