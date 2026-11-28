export interface CameraOutput {
  posX: number;
  posY: number;
  posZ: number;
  fwdX: number;
  fwdY: number;
  fwdZ: number;
}

export interface ChaseCamera {
  /** Feed raw mouse deltas. Moves the crosshair. */
  handleMouseMove(movementX: number, movementY: number): void;

  /** Per-frame update. Ship heading follows crosshair, camera stays behind. */
  update(dt: number, targetX: number, targetY: number, targetZ: number): void;

  readonly output: CameraOutput;

  /** Ship heading yaw (radians) */
  readonly yaw: number;

  /** Ship heading pitch (radians) */
  readonly pitch: number;

  /** Crosshair offset from center, normalized -1 to 1 */
  readonly crosshairX: number;
  readonly crosshairY: number;
}

export function createChaseCamera(): ChaseCamera {
  const armLength = 24;
  const heightOffset = 6;
  const lookAbove = 4;
  const lagHalflife = 0.4;
  const maxLag = 0.17; // ~10° max angular offset from behind

  // Camera tracks its own yaw/pitch that chase the heading
  let camYaw = 0;
  let camPitch = 0;

  // Crosshair position: normalized -1 to 1, (0,0) = center
  let cursorX = 0;
  let cursorY = 0;
  const cursorRange = 0.3;   // max offset from center (fraction of screen half)
  const cursorSens = 0.0015; // mouse pixels → cursor units

  // Ship heading
  let headingYaw = 0;
  let headingPitch = 0;

  // How fast heading follows cursor (radians per second at full deflection)
  const yawRate = 2.0;
  const pitchRate = 1.2;
  const pitchMax = 1.0;

  const out: CameraOutput = {
    posX: 0, posY: 0, posZ: 0,
    fwdX: 0, fwdY: 0, fwdZ: 1,
  };

  return {
    handleMouseMove(movementX: number, movementY: number) {
      cursorX += movementX * cursorSens;
      cursorY += movementY * cursorSens;

      // Clamp to range
      cursorX = Math.max(-cursorRange, Math.min(cursorRange, cursorX));
      cursorY = Math.max(-cursorRange, Math.min(cursorRange, cursorY));
    },

    update(dt: number, targetX: number, targetY: number, targetZ: number) {
      // Ship heading steers toward crosshair offset
      // Cursor offset normalized to -1..1 within the range
      const nx = cursorX / cursorRange;
      const ny = cursorY / cursorRange;

      headingYaw += nx * yawRate * dt;
      headingPitch += ny * pitchRate * dt;
      headingPitch = Math.max(-pitchMax, Math.min(pitchMax, headingPitch));

      // Camera yaw/pitch chase the heading with smoothing, clamped to maxLag
      let yawDelta = headingYaw - camYaw;
      while (yawDelta > Math.PI) yawDelta -= 2 * Math.PI;
      while (yawDelta < -Math.PI) yawDelta += 2 * Math.PI;

      let pitchDelta = headingPitch - camPitch;

      const alpha = 1 - Math.pow(2, -dt / lagHalflife);
      camYaw += yawDelta * alpha;
      camPitch += pitchDelta * alpha;

      // Hard clamp: camera NEVER more than maxLag from heading
      let yawOff = headingYaw - camYaw;
      while (yawOff > Math.PI) yawOff -= 2 * Math.PI;
      while (yawOff < -Math.PI) yawOff += 2 * Math.PI;
      if (Math.abs(yawOff) > maxLag) {
        camYaw = headingYaw - Math.sign(yawOff) * maxLag;
      }

      let pitchOff = headingPitch - camPitch;
      if (Math.abs(pitchOff) > maxLag) {
        camPitch = headingPitch - Math.sign(pitchOff) * maxLag;
      }

      // Position camera using the clamped camera angle
      const cp = Math.cos(camPitch);
      const camDirX = Math.sin(camYaw) * cp;
      const camDirY = -Math.sin(camPitch);
      const camDirZ = Math.cos(camYaw) * cp;

      out.posX = targetX - camDirX * armLength;
      out.posY = targetY - camDirY * armLength + heightOffset;
      out.posZ = targetZ - camDirZ * armLength;

      // Look at point above ship (pushes ship to lower screen)
      const lookX = targetX;
      const lookY = targetY + lookAbove;
      const lookZ = targetZ;

      const dx = lookX - out.posX;
      const dy = lookY - out.posY;
      const dz = lookZ - out.posZ;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);

      out.fwdX = dx / len;
      out.fwdY = dy / len;
      out.fwdZ = dz / len;
    },

    get output() { return out; },
    get yaw() { return headingYaw; },
    get pitch() { return headingPitch; },
    get crosshairX() { return cursorX / cursorRange; },
    get crosshairY() { return cursorY / cursorRange; },
  };
}
