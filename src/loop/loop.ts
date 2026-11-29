export type TickCallback = (dt: number, elapsed: number) => void;

export interface Loop {
  start(): void;
  stop(): void;
  tick: {
    add(callback: TickCallback): () => void;
  };
}

export function createLoop(): Loop {
  const callbacks: Set<TickCallback> = new Set();
  let rafId = 0;
  let running = false;
  let lastTime = 0;
  let elapsed = 0;

  function frame(now: number) {
    if (!running) return;
    const nowSec = now / 1000;
    const dt = lastTime === 0 ? 1 / 60 : Math.min(nowSec - lastTime, 0.1);
    lastTime = nowSec;
    elapsed += dt;

    for (const cb of callbacks) {
      cb(dt, elapsed);
    }

    rafId = requestAnimationFrame(frame);
  }

  return {
    start() {
      if (running) return;
      running = true;
      lastTime = 0;
      rafId = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(rafId);
    },
    tick: {
      add(callback: TickCallback) {
        callbacks.add(callback);
        return () => callbacks.delete(callback);
      },
    },
  };
}
