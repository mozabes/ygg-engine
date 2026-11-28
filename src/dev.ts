import { initWebGPU } from './webgpu/device.js';
import { createRenderer } from './webgpu/renderer.js';
import { createLoop } from './core/loop.js';
import { createChaseCamera } from './core/camera.js';

async function main() {
  const canvas = document.getElementById('canvas') as HTMLCanvasElement;

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  const gpu = await initWebGPU(canvas);
  const renderer = createRenderer(gpu);
  const loop = createLoop();
  const camera = createChaseCamera();

  // ─── Saucer state ─────────────────────────────────────
  const saucer = { x: 0, y: 5, z: 0, roll: 0, speed: 0 };
  const maxSpeed = 18;
  const accel = 14;
  const drag = 4;
  const maxBank = 0.6;

  // ─── Input ─────────────────────────────────────────────
  const keys = new Set<string>();
  window.addEventListener('keydown', (e) => keys.add(e.code));
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  canvas.addEventListener('click', () => canvas.requestPointerLock());

  window.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return;
    camera.handleMouseMove(e.movementX, e.movementY);
  });

  // ─── Game loop ─────────────────────────────────────────
  loop.tick.add((dt, elapsed) => {
    // Bank from crosshair X offset
    const targetBank = -camera.crosshairX * maxBank;
    saucer.roll += (targetBank - saucer.roll) * Math.min(10 * dt, 1);

    // Throttle
    if (keys.has('KeyW')) saucer.speed = Math.min(saucer.speed + accel * dt, maxSpeed);
    else if (keys.has('KeyS')) saucer.speed = Math.max(saucer.speed - accel * dt, -maxSpeed * 0.4);
    else saucer.speed *= (1 - drag * dt);

    // Move saucer along heading
    const yaw = camera.yaw;
    const pitch = camera.pitch;
    const cp = Math.cos(pitch);
    const fwdX = Math.sin(yaw) * cp;
    const fwdY = -Math.sin(pitch);
    const fwdZ = Math.cos(yaw) * cp;
    saucer.x += fwdX * saucer.speed * dt;
    saucer.y += fwdY * saucer.speed * dt;
    saucer.z += fwdZ * saucer.speed * dt;
    saucer.y = Math.max(saucer.y, 2);

    // Update camera
    camera.update(dt, saucer.x, saucer.y, saucer.z);
    const cam = camera.output;

    renderer.render(elapsed, {
      camPosX: cam.posX,
      camPosY: cam.posY,
      camPosZ: cam.posZ,
      camFwdX: cam.fwdX,
      camFwdY: cam.fwdY,
      camFwdZ: cam.fwdZ,
      saucerX: saucer.x,
      saucerY: saucer.y,
      saucerZ: saucer.z,
      saucerYaw: yaw,
      saucerRoll: saucer.roll,
      crosshairX: camera.crosshairX,
      crosshairY: camera.crosshairY,
    });
  });

  loop.start();
}

main().catch((err) => {
  document.body.style.color = '#ccc';
  document.body.style.fontFamily = 'monospace';
  document.body.style.padding = '2rem';
  document.body.textContent = `Engine init failed: ${err.message}`;
  console.error(err);
});
