// Reusable WGSL, concatenated in front of a game's shader source:
//   device.createShaderModule({ code: FULLSCREEN_VS + TONEMAP + mySrc })
// Kept as plain WGSL text so the Rust port can include the same snippets.

import fullscreen from './shaders/fullscreen.wgsl?raw';
import tonemap from './shaders/tonemap.wgsl?raw';
import hash from './shaders/hash.wgsl?raw';

/** `struct VO { pos, uv }` and `@vertex fn vs` drawing one fullscreen triangle (uv origin top-left). */
export const FULLSCREEN_VS: string = fullscreen;
/** `aces(x)` filmic tonemap and `to_srgb(x)` gamma-2.2 encode. */
export const TONEMAP: string = tonemap;
/** `hash21(p)` cheap 2D → 1D hash, `vnoise(p)` value noise on it. */
export const HASH: string = hash;
