import { beforeEach, describe, expect, it } from 'vitest';
import { shapeStick } from '../src/input/input.js';
import { createFixedStep } from '../src/loop/fixed.js';
import { createDynamicResolution } from '../src/resolution/resolution.js';
import { createSettings, loadNumber, saveNumber } from '../src/settings/settings.js';
import { createEventBus } from '../src/events/events.js';

describe('shapeStick', () => {
  it('zeroes inside the deadzone', () => {
    expect(shapeStick(0.1, 0.05, { dead: 0.14 })).toEqual([0, 0]);
  });
  it('reaches full deflection at the outer radius and keeps direction', () => {
    const [x, y] = shapeStick(0.85 * Math.SQRT1_2, 0.85 * Math.SQRT1_2, { dead: 0.2, outer: 0.85 });
    expect(Math.hypot(x, y)).toBeCloseTo(1, 6);
    expect(x).toBeCloseTo(y, 6);
  });
  it('applies the response curve', () => {
    const [x] = shapeStick(0.57, 0, { dead: 0.14, curve: 2 });
    expect(x).toBeCloseTo(0.25, 2);
  });
});

describe('createFixedStep', () => {
  it('runs whole steps and keeps the remainder', () => {
    const f = createFixedStep(1 / 60);
    let n = 0;
    expect(f.advance(0.04, () => n++)).toBe(2);
    expect(n).toBe(2);
    expect(f.remainder).toBeCloseTo(0.04 - 2 / 60, 9);
  });
  it('caps catch-up after a stall', () => {
    const f = createFixedStep(1 / 60, 5);
    expect(f.advance(3, () => {})).toBe(5);
  });
});

describe('createDynamicResolution', () => {
  it('shrinks multiplicatively on slow frames, clamped', () => {
    const r = createDynamicResolution({ scale: 0.6, min: 0.3, max: 0.85 });
    for (let i = 0; i < 300; i++) r.update(1 / 30);
    expect(r.scale).toBe(0.3);
  });
  it('grows additively on fast frames, clamped', () => {
    const r = createDynamicResolution({ scale: 0.5, min: 0.4, max: 1, additive: true, fastFrame: 1 / 63 });
    for (let i = 0; i < 2000; i++) r.update(1 / 120);
    expect(r.scale).toBe(1);
  });
  it('holds still when pinned', () => {
    const r = createDynamicResolution({ scale: 0.6, min: 0.3, max: 1 });
    r.pin(0.5);
    for (let i = 0; i < 300; i++) r.update(1 / 20);
    expect(r.scale).toBe(0.5);
    expect(r.fps).toBeLessThan(25);
  });
});

describe('settings', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
      clear: () => m.clear(),
      key: () => null,
      length: 0,
    } as Storage;
  });
  it('merges saved values over defaults and round-trips', () => {
    localStorage.setItem('k', JSON.stringify({ a: 5 }));
    const s = createSettings('k', { a: 1, b: true });
    expect(s.value).toEqual({ a: 5, b: true });
    s.value.b = false;
    s.save();
    expect(createSettings('k', { a: 1, b: true }).value).toEqual({ a: 5, b: false });
    s.reset();
    expect(createSettings('k', { a: 1, b: true }).value).toEqual({ a: 1, b: true });
  });
  it('survives corrupt storage', () => {
    localStorage.setItem('k', '{nope');
    expect(createSettings('k', { a: 1 }).value).toEqual({ a: 1 });
  });
  it('stores numbers', () => {
    saveNumber('best', 42);
    expect(loadNumber('best')).toBe(42);
    expect(loadNumber('missing', 7)).toBe(7);
  });
});

describe('events', () => {
  it('delivers and unsubscribes', () => {
    const bus = createEventBus();
    const got: number[] = [];
    const off = bus.on<number>('x', (v) => got.push(v));
    bus.emit('x', 1);
    off();
    bus.emit('x', 2);
    expect(got).toEqual([1]);
  });
});
