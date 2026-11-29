// Device layer for keyboard, mouse and gamepad. It tracks raw state and edges;
// each game maps that onto its own semantic controls. Nothing is attached until
// createInput() is called. Rust equivalent: `Input` (winit + gilrs).
//
// Frame contract: call update(dt) once per frame before reading anything.
// Keyboard/mouse presses accumulate until taken (take*/clearPresses); gamepad
// edges are recomputed by every update().

export type InputDevice = 'keyboard' | 'gamepad';
export type Stick = 'left' | 'right';
export type NavDir = 'up' | 'down' | 'left' | 'right';

/** Standard-mapping gamepad button indices. */
export const PAD = {
  A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7,
  Back: 8, Start: 9, LS: 10, RS: 11, Up: 12, Down: 13, Left: 14, Right: 15,
} as const;

export interface InputOptions {
  /** Element that receives mouse buttons and pointer lock (usually the game canvas). Default: window. */
  target?: HTMLElement;
  /** Key codes whose default browser action is suppressed. Default: Space and arrows. */
  preventKeys?: string[];
  /** Menu auto-repeat: first repeat after `navDelay` s, then every `navRate` s. */
  navDelay?: number;
  navRate?: number;
  /** Stick deflection that counts as a menu direction. */
  navThreshold?: number;
  /** Include held arrow keys and WASD in nav(). Default true. */
  navKeys?: boolean;
  /** Analog value above which a pad button counts as held (triggers). Default 0.3. */
  buttonThreshold?: number;
}

export interface Input {
  readonly device: InputDevice;
  readonly gamepadConnected: boolean;
  readonly gamepadName: string;
  /** True while the target element holds pointer lock. */
  readonly locked: boolean;
  /** Rumble master switch (a user setting). */
  vibration: boolean;

  update(dt: number): void;

  // keyboard (KeyboardEvent.code values)
  held(...codes: string[]): boolean;
  /** Pressed since the last take/clear; does not consume. */
  pressed(...codes: string[]): boolean;
  /** Pressed since the last take/clear; consumes the matching presses. */
  take(...codes: string[]): boolean;
  /** Drop pending keyboard presses and mouse clicks. */
  clearPresses(): void;
  /** clearPresses() plus this frame's pad edges and nav repeat: nothing pending leaks through (e.g. after a menu closes). */
  flush(): void;

  // mouse
  readonly mouseX: number;
  readonly mouseY: number;
  mouseHeld(button?: number): boolean;
  takeClick(button?: number): boolean;
  /** Pointer-locked movement since the last call, then reset. */
  takeMouseDelta(): [number, number];

  // gamepad
  button(i: number): boolean;
  buttonPressed(i: number): boolean;
  /** Raw stick, up = +y, no deadzone. Shape it with `shapeStick`. */
  stick(s: Stick): [number, number];
  /** Trigger 0..1 with a small deadzone. */
  trigger(s: Stick): number;

  /** Menu direction edge with auto-repeat (D-pad, left stick, optional arrows/WASD). */
  nav(): NavDir | null;
  /** True once after a blur (tab switch) until taken. */
  takeBlur(): boolean;

  rumble(strong: number, weak: number, ms: number): void;
  onDeviceChange(fn: (d: InputDevice) => void): void;
  onGamepad(fn: (connected: boolean, name: string) => void): void;
  onKey(code: string, fn: () => void): void;
  dispose(): void;
}

export interface ShapeOptions { dead?: number; outer?: number; curve?: number }

/**
 * Radial deadzone + response curve. Keeps diagonals round and small motions precise.
 * `outer` reaches full deflection before the rim (worn sticks rarely hit 1.0).
 */
export function shapeStick(x: number, y: number, opts: ShapeOptions = {}): [number, number] {
  const dead = opts.dead ?? 0.14, outer = opts.outer ?? 1, curve = opts.curve ?? 1;
  const m = Math.hypot(x, y);
  if (m < dead) return [0, 0];
  const n = Math.min(1, (m - dead) / (outer - dead));
  const s = Math.pow(n, curve) / m;
  return [x * s, y * s];
}

const TRIGGER_DEAD = 0.06;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function createInput(opts: InputOptions = {}): Input {
  const target: HTMLElement | Window = opts.target ?? window;
  const prevent = new Set(opts.preventKeys ?? ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  const navDelay = opts.navDelay ?? 0.4, navRate = opts.navRate ?? 0.12;
  const navThreshold = opts.navThreshold ?? 0.6, navKeys = opts.navKeys ?? true;
  const btnThreshold = opts.buttonThreshold ?? 0.3;

  const keys = new Set<string>();
  const presses = new Set<string>();
  const keyHandlers = new Map<string, () => void>();
  const deviceHandlers: ((d: InputDevice) => void)[] = [];
  const padHandlers: ((c: boolean, n: string) => void)[] = [];
  const mouseButtons = new Set<number>();
  const clicks = new Set<number>();
  let mouseX = 0, mouseY = 0, mdx = 0, mdy = 0;
  let blurred = false;
  let device: InputDevice = 'keyboard';

  let pad: Gamepad | null = null;
  let padIndex = -1;
  let down: boolean[] = [];
  let edges: boolean[] = [];
  let axes = [0, 0, 0, 0];
  let navHeld: NavDir | null = null;
  let navTimer = 0;
  let navEdge: NavDir | null = null;

  const setDevice = (d: InputDevice) => {
    if (device === d) return;
    device = d;
    for (const fn of deviceHandlers) fn(d);
  };
  const locked = () => opts.target !== undefined && document.pointerLockElement === opts.target;

  const listeners: [EventTarget, string, EventListener][] = [];
  const on = <E extends Event>(t: EventTarget, type: string, fn: (e: E) => void) => {
    t.addEventListener(type, fn as EventListener);
    listeners.push([t, type, fn as EventListener]);
  };

  on<KeyboardEvent>(window, 'keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (prevent.has(e.code)) e.preventDefault();
    setDevice('keyboard');
    if (e.repeat) return;
    keys.add(e.code);
    presses.add(e.code);
    keyHandlers.get(e.code)?.();
  });
  on<KeyboardEvent>(window, 'keyup', (e) => keys.delete(e.code));
  on(window, 'blur', () => { keys.clear(); mouseButtons.clear(); blurred = true; });
  on<MouseEvent>(window, 'mousemove', (e) => {
    mouseX = e.clientX; mouseY = e.clientY;
    if (locked()) {
      mdx += e.movementX; mdy += e.movementY;
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) setDevice('keyboard');
    }
  });
  on<PointerEvent>(target, 'pointerdown', (e) => {
    mouseButtons.add(e.button);
    clicks.add(e.button);
    setDevice('keyboard');
  });
  on<PointerEvent>(window, 'pointerup', (e) => mouseButtons.delete(e.button));
  on<MouseEvent>(target, 'contextmenu', (e) => e.preventDefault());
  on<GamepadEvent>(window, 'gamepadconnected', (e) => {
    if (padIndex < 0) padIndex = e.gamepad.index;
    for (const fn of padHandlers) fn(true, e.gamepad.id);
  });
  on<GamepadEvent>(window, 'gamepaddisconnected', (e) => {
    if (e.gamepad.index === padIndex) { padIndex = -1; pad = null; setDevice('keyboard'); }
    for (const fn of padHandlers) fn(false, e.gamepad.id);
  });

  const anyKey = (set: Set<string>, codes: string[]) => codes.some((c) => set.has(c));

  const input: Input = {
    vibration: true,
    get device() { return device; },
    get gamepadConnected() { return !!pad; },
    get gamepadName() { return pad?.id ?? ''; },
    get locked() { return locked(); },
    get mouseX() { return mouseX; },
    get mouseY() { return mouseY; },

    update(dt) {
      const pads = navigator.getGamepads?.() ?? [];
      pad = null;
      if (padIndex >= 0 && pads[padIndex]?.connected) pad = pads[padIndex];
      else {
        // Prefer the pad someone is pressing; otherwise any connected one.
        for (const g of pads) {
          if (!g || !g.connected) continue;
          if (!pad) pad = g;
          if (g.buttons.some((b) => b.pressed)) { pad = g; break; }
        }
        if (pad) padIndex = pad.index;
      }
      const prev = down;
      down = [];
      axes = [0, 0, 0, 0];
      if (pad) {
        let active = false;
        for (let i = 0; i < pad.buttons.length; i++) {
          const b = pad.buttons[i];
          down[i] = b.pressed || b.value > btnThreshold;
          if (down[i]) active = true;
        }
        axes = [pad.axes[0] ?? 0, pad.axes[1] ?? 0, pad.axes[2] ?? 0, pad.axes[3] ?? 0];
        if (axes.some((a) => Math.abs(a) > 0.35)) active = true;
        if (active) setDevice('gamepad');
      }
      edges = down.map((v, i) => v && !prev[i]);

      let dir: NavDir | null = null;
      const ly = -axes[1], lx = axes[0];
      const k = (...c: string[]) => navKeys && anyKey(keys, c);
      if (down[PAD.Up] || ly > navThreshold || k('ArrowUp', 'KeyW')) dir = 'up';
      else if (down[PAD.Down] || ly < -navThreshold || k('ArrowDown', 'KeyS')) dir = 'down';
      else if (down[PAD.Left] || lx < -navThreshold || k('ArrowLeft', 'KeyA')) dir = 'left';
      else if (down[PAD.Right] || lx > navThreshold || k('ArrowRight', 'KeyD')) dir = 'right';
      navEdge = null;
      if (dir !== navHeld) { navHeld = dir; navTimer = navDelay; navEdge = dir; }
      else if (dir) { navTimer -= dt; if (navTimer <= 0) { navTimer = navRate; navEdge = dir; } }
    },

    held: (...codes) => anyKey(keys, codes),
    pressed: (...codes) => anyKey(presses, codes),
    take(...codes) {
      let any = false;
      for (const c of codes) if (presses.delete(c)) any = true;
      return any;
    },
    clearPresses() { presses.clear(); clicks.clear(); },
    flush() { presses.clear(); clicks.clear(); edges = []; navEdge = null; },

    mouseHeld: (b = 0) => mouseButtons.has(b),
    takeClick: (b = 0) => clicks.delete(b),
    takeMouseDelta() { const d: [number, number] = [mdx, mdy]; mdx = 0; mdy = 0; return d; },

    button: (i) => !!down[i],
    buttonPressed: (i) => !!edges[i],
    stick: (s) => (s === 'left' ? [axes[0], -axes[1]] : [axes[2], -axes[3]]),
    trigger(s) {
      const v = pad?.buttons[s === 'left' ? PAD.LT : PAD.RT]?.value ?? 0;
      return Math.max(0, (v - TRIGGER_DEAD) / (1 - TRIGGER_DEAD));
    },

    nav() { const d = navEdge; navEdge = null; return d; },
    takeBlur() { const b = blurred; blurred = false; return b; },

    rumble(strong, weak, ms) {
      if (!input.vibration || !pad) return;
      const act = (pad as Gamepad & { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } }).vibrationActuator;
      act?.playEffect?.('dual-rumble', {
        startDelay: 0, duration: ms, strongMagnitude: clamp01(strong), weakMagnitude: clamp01(weak),
      })?.catch(() => {});
    },
    onDeviceChange(fn) { deviceHandlers.push(fn); },
    onGamepad(fn) { padHandlers.push(fn); },
    onKey(code, fn) { keyHandlers.set(code, fn); },
    dispose() { for (const [t, type, fn] of listeners) t.removeEventListener(type, fn); listeners.length = 0; },
  };
  return input;
}
