// Fixed-timestep accumulator: run a deterministic sim at `step` seconds per tick
// regardless of the display rate. Rust equivalent: `FixedStep`.

export interface FixedStep {
  readonly step: number;
  /** Leftover time in [0, step), e.g. for render interpolation. */
  readonly remainder: number;
  /** Accumulate `dt` and call `tick` once per whole step. Returns how many ticks ran. */
  advance(dt: number, tick: () => void): number;
  reset(): void;
}

/** `maxSteps` caps catch-up after a stall (a backgrounded tab shouldn't run seconds of sim at once). */
export function createFixedStep(step: number, maxSteps = 5): FixedStep {
  let acc = 0;
  return {
    step,
    get remainder() { return acc; },
    advance(dt, tick) {
      acc = Math.min(acc + dt, step * maxSteps);
      let n = 0;
      while (acc >= step) { tick(); acc -= step; n++; }
      return n;
    },
    reset() { acc = 0; },
  };
}
