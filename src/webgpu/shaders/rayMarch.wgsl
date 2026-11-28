struct Uniforms {
  resolution: vec2f,
  time: f32,
  _pad0: f32,
  camPos: vec3f,
  _pad1: f32,
  camFwd: vec3f,
  _pad2: f32,
  saucerPos: vec3f,
  saucerYaw: f32,
  saucerRoll: f32,
  crosshairX: f32,
  crosshairY: f32,
  _pad4: f32,
};

@group(0) @binding(0) var<uniform> u: Uniforms;

struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vs(@builtin(vertex_index) id: u32) -> VsOut {
  var out: VsOut;
  let x = f32(i32(id & 1u)) * 4.0 - 1.0;
  let y = f32(i32(id >> 1u)) * 4.0 - 1.0;
  out.pos = vec4f(x, y, 0.0, 1.0);
  out.uv = vec2f(x, -y) * 0.5 + 0.5;
  return out;
}

// ─── Helpers ───────────────────────────────────────────────

fn rot2(a: f32) -> mat2x2f {
  let c = cos(a);
  let s = sin(a);
  return mat2x2f(c, s, -s, c);
}

// ─── SDF Primitives ────────────────────────────────────────

fn sdPlane(p: vec3f) -> f32 {
  return p.y;
}

fn sdEllipsoid(p: vec3f, r: vec3f) -> f32 {
  let k0 = length(p / r);
  let k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / k1;
}

fn sdSphere(p: vec3f, r: f32) -> f32 {
  return length(p) - r;
}

fn sdTorus(p: vec3f, major: f32, minor: f32) -> f32 {
  let q = vec2f(length(p.xz) - major, p.y);
  return length(q) - minor;
}

// ─── Scene ─────────────────────────────────────────────────

fn map(p: vec3f) -> vec2f {
  // Ground plane
  var d = sdPlane(p);
  var mat = 0.0;

  // Flying saucer at uniform-driven position
  var sp = p - u.saucerPos;

  // Rotate into saucer local space (yaw)
  let yawRot = rot2(-u.saucerYaw);
  let spxz = yawRot * vec2f(sp.x, sp.z);
  sp = vec3f(spxz.x, sp.y, spxz.y);

  // Bank/roll around local forward (Z)
  let bankRot = rot2(u.saucerRoll);
  let spxy = bankRot * vec2f(sp.x, sp.y);
  sp = vec3f(spxy.x, spxy.y, sp.z);

  // Body — flat ellipsoid
  let body = sdEllipsoid(sp, vec3f(3.0, 0.6, 3.0));
  if (body < d) { d = body; mat = 1.0; }

  // Dome on top
  let dome = sdSphere(sp - vec3f(0.0, 0.3, 0.0), 1.2);
  if (dome < d) { d = dome; mat = 2.0; }

  // Ring around equator
  let ring = sdTorus(sp, 2.2, 0.15);
  if (ring < d) { d = ring; mat = 3.0; }

  // Nose dot — yellow, on the front edge (dev mode)
  let nose = sdSphere(sp - vec3f(0.0, 0.15, 2.8), 0.3);
  if (nose < d) { d = nose; mat = 4.0; }

  return vec2f(d, mat);
}

fn mapD(p: vec3f) -> f32 {
  return map(p).x;
}

fn calcNormal(p: vec3f) -> vec3f {
  let e = vec2f(0.001, -0.001);
  return normalize(
    e.xyy * mapD(p + e.xyy) +
    e.yyx * mapD(p + e.yyx) +
    e.yxy * mapD(p + e.yxy) +
    e.xxx * mapD(p + e.xxx)
  );
}

fn calcAO(p: vec3f, n: vec3f) -> f32 {
  var ao = 0.0;
  var w = 1.0;
  for (var i = 1; i <= 5; i++) {
    let dist = f32(i) * 0.08;
    ao += w * (dist - mapD(p + n * dist));
    w *= 0.5;
  }
  return clamp(1.0 - ao * 4.0, 0.0, 1.0);
}

fn checker(p: vec2f) -> f32 {
  let f = floor(p);
  return ((f.x + f.y) % 2.0 + 2.0) % 2.0;
}

// ─── Constants ─────────────────────────────────────────────

const BG: vec3f = vec3f(0.02, 0.012, 0.059);
const MAX_STEPS: i32 = 64;
const MAX_DIST: f32 = 100.0;
const SURF_DIST: f32 = 0.001;

// ─── Fragment shader ───────────────────────────────────────

@fragment
fn fs(@location(0) uv: vec2f) -> @location(0) vec4f {
  let aspect = u.resolution.x / u.resolution.y;
  let screen = vec2f(
    (uv.x - 0.5) * 2.0 * aspect,
    -(uv.y - 0.5) * 2.0
  );

  let ro = u.camPos;

  // Look-at from forward vector
  let fwd = normalize(u.camFwd);
  let right = -normalize(cross(fwd, vec3f(0.0, 1.0, 0.0)));
  let up = cross(fwd, right);
  let rd = normalize(fwd * 2.0 + right * screen.x + up * screen.y);

  // Ray march
  var t = 0.0;
  var hit = false;
  var matId = 0.0;
  for (var i = 0; i < MAX_STEPS; i++) {
    let p = ro + rd * t;
    let res = map(p);
    if (res.x < SURF_DIST) {
      hit = true;
      matId = res.y;
      break;
    }
    if (t > MAX_DIST) { break; }
    t += res.x;
  }

  if (!hit) {
    return vec4f(BG, 1.0);
  }

  let p = ro + rd * t;
  let n = calcNormal(p);

  let lightDir = normalize(vec3f(0.5, 0.8, 0.3));
  let ndotl = max(dot(n, lightDir), 0.0);
  let toon = floor(ndotl * 3.0) / 3.0;

  var baseColor = vec3f(0.0);
  if (matId < 0.5) {
    let c = checker(p.xz * 0.5);
    baseColor = mix(vec3f(0.08, 0.06, 0.14), vec3f(0.15, 0.12, 0.25), c);
  } else if (matId < 1.5) {
    baseColor = vec3f(0.35, 0.18, 0.55);
  } else if (matId < 2.5) {
    baseColor = vec3f(0.2, 0.8, 0.9);
  } else if (matId < 3.5) {
    baseColor = vec3f(0.5, 0.9, 1.0);
  } else {
    // Nose dot — yellow
    baseColor = vec3f(1.0, 0.9, 0.1);
  }

  var col = baseColor * (toon * 0.7 + 0.3);
  col *= calcAO(p, n);

  if (matId > 0.5) {
    let rim = pow(1.0 - max(dot(n, -rd), 0.0), 4.0);
    col += vec3f(0.3, 0.5, 1.0) * rim * 0.4;
  }

  if (matId > 1.5 && matId < 2.5) {
    let pulse = sin(u.time * 2.0) * 0.5 + 0.5;
    col += baseColor * pulse * 0.4;
  }

  if (matId > 2.5) {
    col += baseColor * 0.5;
  }

  col = mix(BG, col, exp(-t * 0.03));

  // ─── Crosshair (drawn in screen space) ─────────────────
  // Crosshair center in UV space
  let chCenter = vec2f(0.5 + u.crosshairX * 0.3, 0.5 + u.crosshairY * 0.3);
  let pixelSize = 1.0 / u.resolution.y;
  let chPos = uv - chCenter;

  // Gap and arm lengths in UV
  let gap = pixelSize * 4.0;
  let arm = pixelSize * 12.0;
  let thickness = pixelSize * 1.5;

  let ax = abs(chPos.x);
  let ay = abs(chPos.y);

  // Horizontal arms
  let hHit = ay < thickness && ax > gap && ax < gap + arm;
  // Vertical arms
  let vHit = ax < thickness && ay > gap && ay < gap + arm;
  // Center dot
  let dotHit = length(chPos) < pixelSize * 2.0;

  if (hHit || vHit) {
    col = mix(col, vec3f(1.0), 0.6);
  }
  if (dotHit) {
    col = mix(col, vec3f(1.0), 0.4);
  }

  return vec4f(col, 1.0);
}
