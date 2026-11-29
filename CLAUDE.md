# ygg-engine — Claude Code Context

Shared runtime for the ygg WebGPU games. Lives at `~/Yggdrasil/Projects/ygg-engine`.
Consumers depend on it by path and import the built `dist/`:

- `ygg-games/{geometry-wars,warhawk,galewing}` via `file:../../ygg-engine`
- `mandelbulb` via `file:../ygg-engine` (root imports only)

**After changing anything here, run `npm run build`** or the games keep using the old `dist/`.

## Layout

One package, one module per subsystem, each importable as `ygg-engine/<name>` (or everything
from the root). No module has import-time side effects and `sideEffects: false` is set, so a
game's bundle only contains what it imports.

| Module | What it is | Rust equivalent |
|---|---|---|
| `gpu` | `initWebGPU`, `watchDevice`, `createShader`/`compileShader` (compile diagnostics), `fitCanvas`, `fullscreenPass`, `createTarget`, blend/sampler presets, `readPixels`/`pixelsToDataURL`, WGSL snippets `FULLSCREEN_VS`, `TONEMAP`, `HASH` | `GpuContext` |
| `loop` | `createLoop` (rAF, dt capped at 0.1 s), `createFixedStep` (accumulator) | `Loop`, `FixedStep` |
| `events` | `createEventBus` | `EventBus` |
| `input` | `createInput`: keyboard/mouse/gamepad device layer: held/pressed/take, pad buttons + edges, sticks, triggers, menu `nav()` with auto-repeat, rumble, device tracking. `shapeStick` (radial deadzone + curve), `PAD` indices | `Input` |
| `post` | `createBloom`: threshold + downsample chain + tent upsample | `Bloom` |
| `resolution` | `createDynamicResolution` (frame-time driven render scale), `scaleFromQuery` | `DynamicResolution` |
| `settings` | `createSettings` (localStorage-backed object), `load/saveNumber`, `load/saveString` | `SettingsStore` |
| `audio` | `createSynth`: AudioContext on gesture, named buses, rate-gated SFX, `tone` and `noise` voices | `Synth` |
| `headless` | `isHeadless`, `exposeDebug` | — |

## Rules

- **Engine vs game.** Device plumbing, render-pass machinery and anything three games would
  each write goes here. Scene shaders, sims, control *mappings*, HUDs and menus stay in the
  game. Input is the model: the engine tracks devices, each game's `input.ts` maps them to
  its own `Controls`.
- **Extract, don't invent.** A subsystem earns its place by already existing in the games.
- **No import-time side effects.** Listeners, contexts and DOM access happen in `create*()`.
- **WGSL stays in `.wgsl` files**, imported with `?raw`. Snippets are concatenated in front of
  a game shader: `FULLSCREEN_VS + TONEMAP + src`. The same files serve the Rust port.
- **Names map 1:1 to Rust** (see the table). Pick names that survive snake_case.

## Commands

```bash
npm run build       # vite (one file per module, preserveModules) + tsc declarations
npm run typecheck
npm test            # vitest: input shaping, fixed step, dynamic res, settings, events
```

Unbuilt design notes for a Yggdrasil tree world live in `docs/yggdrasil-world-design.md`.
