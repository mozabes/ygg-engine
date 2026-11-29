// Keep a canvas' backing store matched to its CSS size × capped devicePixelRatio.

export interface FitOptions {
  /** Upper bound on devicePixelRatio. Default 1.5: full DPR raymarching is rarely worth it. */
  maxDpr?: number;
  /** Extra canvases (2D HUD overlays) kept at the same backing size. */
  also?: HTMLCanvasElement[];
}

/** Returns a resize function; call it once per frame (cheap when nothing changed). */
export function fitCanvas(canvas: HTMLCanvasElement, opts: FitOptions = {}): () => boolean {
  const maxDpr = opts.maxDpr ?? 1.5;
  const also = opts.also ?? [];
  return () => {
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width === w && canvas.height === h) return false;
    canvas.width = w; canvas.height = h;
    for (const c of also) { c.width = w; c.height = h; }
    return true;
  };
}
