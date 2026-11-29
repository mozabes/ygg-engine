// Narkowicz ACES fit: HDR linear → [0,1].
fn aces(x: vec3f) -> vec3f {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
}

// Gamma 2.2 encode for non-sRGB swapchain formats (bgra8unorm / rgba8unorm).
fn to_srgb(x: vec3f) -> vec3f {
  return pow(x, vec3f(1.0 / 2.2));
}
