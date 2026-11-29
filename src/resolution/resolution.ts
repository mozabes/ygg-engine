// Dynamic resolution: watch smoothed frame time and nudge a render-scale factor
// to hold the frame rate. The caller applies `scale` to its offscreen targets.
// Rust equivalent: `DynamicResolution`.

export interface DynamicResolutionOptions {
  scale: number;
  min: number;
  max: number;
  /** Frames slower than this (s) shrink the scale. Default 1/50. */
  slowFrame?: number;
  /** Frames faster than this (s) grow it. Default 1/58. */
  fastFrame?: number;
  /** Seconds between adjustments. Default 0.5. */
  interval?: number;
  /** Shrink/grow amounts: factors (×) by default, or deltas (+/−) when `additive`. */
  down?: number;
  up?: number;
  additive?: boolean;
}

export interface DynamicResolution {
  scale: number;
  /** When false the scale only changes when set directly. */
  auto: boolean;
  /** Exponentially smoothed frame time in seconds (always tracked). */
  readonly frameTime: number;
  readonly fps: number;
  /** Feed the raw frame dt. Returns true when the scale changed. */
  update(dt: number): boolean;
  /** Fix the scale (manual override) and turn auto off. */
  pin(scale: number): void;
}

export function createDynamicResolution(o: DynamicResolutionOptions): DynamicResolution {
  const slow = o.slowFrame ?? 1 / 50, fast = o.fastFrame ?? 1 / 58, interval = o.interval ?? 0.5;
  const additive = o.additive ?? false;
  const down = o.down ?? (additive ? 0.08 : 0.9), up = o.up ?? (additive ? 0.04 : 1.04);
  const clamp = (v: number) => Math.max(o.min, Math.min(o.max, v));
  let frameTime = 1 / 60, timer = 0;

  const res: DynamicResolution = {
    scale: o.scale,
    auto: true,
    get frameTime() { return frameTime; },
    get fps() { return 1 / frameTime; },
    update(dt) {
      frameTime += (dt - frameTime) * 0.05;
      timer += dt;
      if (!res.auto || timer < interval) return false;
      timer = 0;
      const before = res.scale;
      if (frameTime > slow && res.scale > o.min) res.scale = clamp(additive ? res.scale - down : res.scale * down);
      else if (frameTime < fast && res.scale < o.max) res.scale = clamp(additive ? res.scale + up : res.scale * up);
      return res.scale !== before;
    },
    pin(scale) { res.auto = false; res.scale = scale; },
  };
  return res;
}

/** `?scale=0.5` in the page URL, clamped, or null when absent. */
export function scaleFromQuery(min = 0.05, max = 1, fallback = 0.5): number | null {
  const q = new URLSearchParams(location.search).get('scale');
  if (q === null) return null;
  return Math.max(min, Math.min(max, Number(q) || fallback));
}
