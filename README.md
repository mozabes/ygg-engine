# ygg-engine

Shared runtime for the ygg WebGPU games (geometry-wars/Lattice, warhawk, galewing) and
mandelbulb. Chrome/Edge only (WebGPU).

Lives at `~/Yggdrasil/Projects/ygg-engine`. Games depend on it by path
(`"ygg-engine": "file:../../ygg-engine"`) and use its built `dist/`, so clone it next to them
and build it first.

```bash
npm install
npm run build
npm test
```

## Modules

Import from the root or per subsystem; unused subsystems tree-shake out.

```ts
import { initWebGPU, fitCanvas, watchDevice, FULLSCREEN_VS, TONEMAP } from 'ygg-engine/gpu';
import { createLoop, createFixedStep } from 'ygg-engine/loop';
import { createInput, shapeStick, PAD } from 'ygg-engine/input';
import { createBloom } from 'ygg-engine/post';
import { createDynamicResolution } from 'ygg-engine/resolution';
import { createSettings } from 'ygg-engine/settings';
import { createSynth } from 'ygg-engine/audio';
import { createEventBus } from 'ygg-engine/events';
import { isHeadless, exposeDebug } from 'ygg-engine/headless';
```

| Module | Provides |
|---|---|
| `gpu` | Device/context setup, device-loss logging, shader compile diagnostics, canvas DPR sizing, fullscreen passes, render targets, pixel readback, WGSL snippets (fullscreen triangle, ACES + sRGB, hash/noise) |
| `loop` | rAF loop and a fixed-timestep accumulator |
| `input` | Keyboard, mouse (incl. pointer lock) and gamepad state with edges, stick shaping, menu navigation with auto-repeat, rumble |
| `post` | HDR bloom mip chain |
| `resolution` | Dynamic resolution from smoothed frame time |
| `settings` | localStorage-backed settings that survive missing storage |
| `audio` | Asset-free synth: buses, gated SFX, tone and filtered-noise voices |
| `events` | Event bus |
| `headless` | Automation detection and debug handles |

See `CLAUDE.md` for the rules on what belongs here versus in a game.
