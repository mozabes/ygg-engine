// Bloom: threshold + 4-tap downsample chain, then 3x3 tent upsample added back up.
// Prepended with gpu/shaders/fullscreen.wgsl (vs, VO).
struct PP {
  texel: vec2f,
  mode: f32,      // 1 on the first downsample: apply the threshold
  strength: f32,  // upsample gain
  threshold: f32, // brightness where bloom starts
  ceiling: f32,   // clamp before thresholding so single hot pixels don't flare
  _pad: vec2f,
};

@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var<uniform> P: PP;

fn tap(uv: vec2f) -> vec3f { return textureSampleLevel(src, samp, uv, 0.0).rgb; }

@fragment fn fs_down(in: VO) -> @location(0) vec4f {
  let t = P.texel;
  var c = (tap(in.uv + vec2f(-t.x, -t.y)) + tap(in.uv + vec2f(t.x, -t.y)) +
           tap(in.uv + vec2f(-t.x, t.y)) + tap(in.uv + t)) * 0.25;
  if (P.mode > 0.5) {
    c = min(c, vec3f(P.ceiling));
    let br = max(c.r, max(c.g, c.b));
    c *= max(br - P.threshold, 0.0) / max(br, 1e-4);
  }
  return vec4f(c, 1.0);
}

@fragment fn fs_up(in: VO) -> @location(0) vec4f {
  let t = P.texel;
  var c = tap(in.uv) * 4.0;
  c += (tap(in.uv + vec2f(t.x, 0.0)) + tap(in.uv - vec2f(t.x, 0.0)) +
        tap(in.uv + vec2f(0.0, t.y)) + tap(in.uv - vec2f(0.0, t.y))) * 2.0;
  c += tap(in.uv + t) + tap(in.uv - t) + tap(in.uv + vec2f(t.x, -t.y)) + tap(in.uv + vec2f(-t.x, t.y));
  return vec4f(c / 16.0 * P.strength, 1.0);
}
