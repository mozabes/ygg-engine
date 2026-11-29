// Asset-free synthesized audio: an AudioContext created on first user gesture,
// named gain buses into a compressor, a shared white-noise buffer, rate-gated
// SFX, and two voice primitives (pitch-swept tone, filter-swept noise).
// Games build their own SFX banks and sequencers on top. Rust: `Synth`.

export interface SynthOptions {
  /** Bus name → initial gain. Default { sfx: 1 }. */
  buses?: Record<string, number>;
  /** Called once when the context is created (build effects, start sequencers). */
  onUnlock?: (ctx: AudioContext) => void;
}

export interface NoiseOptions {
  filter?: BiquadFilterType;
  /** Filter frequency at the start, and at the end (exponential sweep). f1 defaults to f0. */
  f0: number;
  f1?: number;
  dur: number;
  gain: number;
  loop?: boolean;
  /** Playback rate; pass e.g. 0.6 + Math.random() * 0.8 for variety. Default 1. */
  rate?: number;
  /** Start time (ctx seconds). Default now. */
  at?: number;
}

export interface Synth {
  readonly context: AudioContext | null;
  /** Gate every gated sound (UI mute toggle). */
  muted: boolean;
  /** Create (first call) or resume the context. Call from a user gesture. */
  unlock(): void;
  suspend(): void;
  resume(): void;
  /** Gain node for a bus. Only valid after unlock(). */
  bus(name: string): GainNode;
  setBusGain(name: string, gain: number): void;
  /** True at most once per `minGap` seconds per name, and never while muted or locked. */
  gate(name: string, minGap: number): boolean;
  /** Oscillator with an exponential pitch sweep f0 → f1 and gain decay. */
  tone(bus: string, type: OscillatorType, f0: number, f1: number, dur: number, gain: number, at?: number): void;
  /** Filtered white noise with an exponential gain decay. */
  noise(bus: string, o: NoiseOptions): void;
}

export function createSynth(opts: SynthOptions = {}): Synth {
  const gains = { ...(opts.buses ?? { sfx: 1 }) };
  let ctx: AudioContext | null = null;
  const buses = new Map<string, GainNode>();
  let noiseBuf: AudioBuffer | null = null;
  const last = new Map<string, number>();

  const synth: Synth = {
    get context() { return ctx; },
    muted: false,

    unlock() {
      if (ctx) { void ctx.resume(); return; }
      try {
        const c = new AudioContext();
        const comp = c.createDynamicsCompressor();
        comp.connect(c.destination);
        for (const [name, g] of Object.entries(gains)) {
          const node = c.createGain();
          node.gain.value = g;
          node.connect(comp);
          buses.set(name, node);
        }
        noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        ctx = c;
        opts.onUnlock?.(c);
      } catch { ctx = null; }
    },
    suspend() { void ctx?.suspend(); },
    resume() { void ctx?.resume(); },

    bus(name) {
      const b = buses.get(name);
      if (!b) throw new Error(`synth: no bus "${name}" (or not unlocked)`);
      return b;
    },
    setBusGain(name, gain) {
      gains[name] = gain;
      const b = buses.get(name);
      if (b) b.gain.value = gain;
    },

    gate(name, minGap) {
      if (!ctx || synth.muted) return false;
      const t = ctx.currentTime;
      if (t - (last.get(name) ?? -1) < minGap) return false;
      last.set(name, t);
      return true;
    },

    tone(bus, type, f0, f1, dur, gain, at) {
      if (!ctx) return;
      const t = at ?? ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(synth.bus(bus));
      o.start(t);
      o.stop(t + dur + 0.02);
    },

    noise(bus, n) {
      if (!ctx || !noiseBuf) return;
      const t = n.at ?? ctx.currentTime;
      const s = ctx.createBufferSource();
      s.buffer = noiseBuf;
      s.loop = n.loop ?? false;
      if (n.rate !== undefined) s.playbackRate.value = n.rate;
      const f = ctx.createBiquadFilter();
      f.type = n.filter ?? 'lowpass';
      f.frequency.setValueAtTime(n.f0, t);
      if (n.f1 !== undefined && n.f1 !== n.f0) f.frequency.exponentialRampToValueAtTime(n.f1, t + n.dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(n.gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);
      s.connect(f).connect(g).connect(synth.bus(bus));
      s.start(t, Math.random() * 0.5);
      s.stop(t + n.dur + 0.02);
    },
  };
  return synth;
}
