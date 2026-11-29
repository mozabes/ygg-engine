# Yggdrasil world: design notes (unbuilt)

Moved here from the original ygg-engine CLAUDE.md on 2026-11-29. This was the plan for a
flyable recursive-SDF tree world. None of it is implemented; the engine became the shared
runtime for the ygg games instead. Kept as design reference for a future game.

## What This Is

YGG is a WebGPU sandbox built around Yggdrasil — a mathematically recursive SDF branching tree
in a dark void. The player flies around it or lands and walks its surfaces. No gameplay, no
combat. Technical and aesthetic exercise.

Full design docs are in `/docs`. Read them when working on the relevant system.

---

## Tech Stack

| Concern | Choice |
|---------|--------|
| Language | TypeScript (strict) |
| Build | Vite + `vite-plugin-wgsl` |
| UI | React 18 + CSS Modules |
| GPU | WebGPU + WGSL |
| FX | Vanilla Canvas 2D (custom runtime) |
| Input | Vanilla Gamepad API + KeyboardEvent |
| Testing | Vitest |
| Target | Chrome / Edge only (WebGPU baseline) |

No Three.js. No Babylon. No physics engine. No Lottie. No Vue/Svelte.

---

## Repo Structure

```
/engine
  /core      ← RAF loop, event bus, state machine primitives
  /webgpu    ← device, ray marcher, post pipeline (WGSL)
  /fx        ← Canvas2D compositor + keyframe runtime
  /ui        ← React base components, token system
  /input     ← raw keyboard/gamepad capture

/game
  /world     ← Yggdrasil SDF (branch math, trunk, roots)
  /physics   ← flight model, surface locomotion
  /ui        ← screens, HUD wired to game state
  /fx        ← effect definitions (ModeTransition, ZoneShift, LandingImpact)
  /input     ← bindings map (raw keys → semantic actions)

/docs
  ENGINE_PRD.md
  WORLD_DESIGN.md
  /patterns  ← reference implementations
```

---

## Core Rules — Read These Every Session

### 1. Engine / Game split
If a module references a game concept (Yggdrasil, branch, zone, flight, surface) → `/game`.
If it could work in any real-time app → `/engine`.
The engine has zero knowledge of YGG specifically.

### 2. Communication channels
```
Event bus        → discrete state changes, things that *happened*
                   emit once, any subscriber reacts
                   e.g. zone:changed, mode:changed, landing:complete

Shared GameState → continuous per-frame values
+ direct ref       mutate directly in the RAF loop, never emit
writes             e.g. speed, altitude, playerPos, heat
```
If you find yourself emitting an event every frame → wrong channel.
If you find yourself polling an event for a value  → wrong channel.

### 3. React owns structure, refs own values
React renders HUD elements once (or on discrete mode changes).
The RAF tick loop writes per-frame values directly to DOM via refs — never via React state.

```typescript
// Correct — ref write in RAF, zero reconciler cost
engine.tick.add((_dt, state) => {
  ref.current?.style.setProperty('--speed', String(state.speed));
});

// Wrong — triggers reconciler at 60fps
setSpeed(newSpeed);
```

React state is only for structural changes: mode switches, screen routing, component mount/unmount.

### 4. SDF scene boundary
The WGSL evaluator `map(p)` lives in `/engine/webgpu`.
The Yggdrasil SDF function lives in `/game/world`.
Game pushes a scene description to the engine — the engine renders it without knowing what it is.

### 5. No recursion in WGSL
WGSL does not support recursive function calls.
All recursive SDF structures (branches, roots) are unrolled iteratively with an explicit stack.
See `WORLD_DESIGN.md §2.2` for the branch stack implementation.

---

## World — Key Facts

- **Center:** trunk at world origin, radius 8 units, height ±12 units
- **Limbs:** grow upward, fork angle ~22°, radius decay 0.65 per level, 6 levels
- **Roots:** grow downward, fork angle ~30°, radius decay 0.60 per level, 6 levels, slight twist
- **Color:** hue by depth + slow time drift. Limbs violet→cyan→white. Roots amber→red→magenta
- **Shading:** Lambert → toon (3 bands) → rim glow → cheap AO (5 samples) → emissive → fog
- **Background:** `#05030f` — not pure black
- **No skybox, no terrain, no ground plane**

Zones by player Y position (normalized to trunk height):
```
 > 0.6   canopy       cyan/white
 > 0.1   mid          violet/blue
 > -0.1  trunk        deep violet
 > -0.6  upper-roots  amber
 ≤ -0.6  deep-roots   red/magenta
```

---

## Player Modes

**Flight** — free movement, arcade physics, no gravity, behind-craft camera.
**Surface** — attached to branch surface, local up = SDF gradient, 3rd person camera rotates with surface normal.

Mode switch fires `engine.events.emit('mode:changed', { from, to })` → FX bus plays `ModeTransition`.

Surface locomotion: project movement onto tangent plane, move, re-attach to SDF surface each frame.

---

## Shading Pipeline (WGSL)

```
ray march → hit
  → normal (tetrahedron, 4 map() calls)
  → Lambert NdotL
  → toon quantize (floor(NdotL * 3) / 3)
  → rim glow (1 - dot(normal, -rayDir), boosted near 1.0)
  → AO (5 samples along normal)
  → emissive add (intensity ramps quadratically with branch depth)
  → fog (exp decay → #05030f)
  → [post] bloom
```

---

## Performance Budget

```
Max march steps:        64
Render resolution:      1080p (drop to 75% if needed)
Branch levels:          6 (profile before pushing to 7)
Bounding sphere:        ALWAYS early-out per branch fork before full eval
Post passes:            bloom (required), chromatic aberration (Phase 6)
```

Timestamp queries must be in place from Phase 1. Never optimize blind.

---

## Design Tokens

Defined in `/engine/ui/tokens.ts`. Compiled to:
- CSS custom properties (consumed by React components and CSS Modules)
- JS constants (consumed by Canvas FX runtime)
- WGSL uniforms (consumed by ray marcher — palette, bloom intensity, time)

Touch the token file when adding new colors or motion values. Never hardcode.

---

## What We Are Not Building (yet)

- Combat, weapons, enemies, objectives
- Multiplayer
- Mesh-based rendering
- Physics simulation
- Mobile support
- WebGL fallback
