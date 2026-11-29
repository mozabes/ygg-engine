// HDR bloom as a mip chain: threshold-downsample the scene into ~6 half-size
// levels, then tent-upsample each level additively into the one above.
// `output` (half resolution) is what a composite pass adds back. Rust: `Bloom`.

import bloomSrc from './shaders/bloom.wgsl?raw';
import { FULLSCREEN_VS } from '../gpu/wgsl.js';
import { BLEND_ADDITIVE, LINEAR_CLAMP, createTarget, fullscreenPass } from '../gpu/pass.js';

export interface BloomOptions {
  /** Max downsample levels (stops early at 4 px). Default 6. */
  levels?: number;
  /** Brightness where bloom starts. Default 0.6. */
  threshold?: number;
  /** Clamp before the threshold. Default 30. */
  ceiling?: number;
  /** Gain for each upsample step below the top. Default 0.85. */
  falloff?: number;
  format?: GPUTextureFormat;
}

export interface BloomLevel { texture: GPUTexture; view: GPUTextureView; width: number; height: number }

export interface Bloom {
  /** Half-resolution bloom result. Valid after resize(). */
  readonly output: GPUTextureView;
  readonly levels: readonly BloomLevel[];
  /** (Re)build the chain for a source of this size. No-op when unchanged. */
  resize(source: GPUTextureView, width: number, height: number): void;
  encode(enc: GPUCommandEncoder): void;
  destroy(): void;
}

export function createBloom(device: GPUDevice, opts: BloomOptions = {}): Bloom {
  const maxLevels = opts.levels ?? 6;
  const threshold = opts.threshold ?? 0.6;
  const ceiling = opts.ceiling ?? 30;
  const falloff = opts.falloff ?? 0.85;
  const format = opts.format ?? 'rgba16float';

  const module = device.createShaderModule({ label: 'bloom', code: FULLSCREEN_VS + bloomSrc });
  const downPipe = device.createRenderPipeline({
    label: 'bloom-down', layout: 'auto',
    vertex: { module, entryPoint: 'vs' },
    fragment: { module, entryPoint: 'fs_down', targets: [{ format }] },
  });
  const upPipe = device.createRenderPipeline({
    label: 'bloom-up', layout: 'auto',
    vertex: { module, entryPoint: 'vs' },
    fragment: { module, entryPoint: 'fs_up', targets: [{ format, blend: BLEND_ADDITIVE }] },
  });
  const sampler = device.createSampler(LINEAR_CLAMP);

  let srcView: GPUTextureView | null = null;
  let w = 0, h = 0;
  let levels: BloomLevel[] = [];
  let downBGs: GPUBindGroup[] = [];
  let upBGs: GPUBindGroup[] = [];
  let uniforms: GPUBuffer[] = [];

  const params = (texelX: number, texelY: number, mode: number, strength: number) => {
    const b = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(b, 0, new Float32Array([texelX, texelY, mode, strength, threshold, ceiling, 0, 0]));
    uniforms.push(b);
    return b;
  };

  const release = () => {
    for (const l of levels) l.texture.destroy();
    for (const b of uniforms) b.destroy();
    levels = []; uniforms = []; downBGs = []; upBGs = [];
  };

  return {
    get output() { return levels[0].view; },
    get levels() { return levels; },

    resize(source, width, height) {
      if (source === srcView && width === w && height === h && levels.length) return;
      release();
      srcView = source; w = width; h = height;
      let mw = w, mh = h;
      for (let i = 0; i < maxLevels; i++) {
        mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1);
        const texture = createTarget(device, mw, mh, format, `bloom-${i}`);
        levels.push({ texture, view: texture.createView(), width: mw, height: mh });
        if (mw <= 4 || mh <= 4) break;
      }
      downBGs = levels.map((_, i) => {
        const sw = i === 0 ? w : levels[i - 1].width;
        const sh = i === 0 ? h : levels[i - 1].height;
        return device.createBindGroup({
          layout: downPipe.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: sampler },
            { binding: 1, resource: i === 0 ? source : levels[i - 1].view },
            { binding: 2, resource: { buffer: params(1 / sw, 1 / sh, i === 0 ? 1 : 0, 1) } },
          ],
        });
      });
      // upBGs[i] reads level i and adds into level i-1.
      upBGs = levels.map((l, i) => device.createBindGroup({
        layout: upPipe.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: sampler },
          { binding: 1, resource: l.view },
          { binding: 2, resource: { buffer: params(1 / l.width, 1 / l.height, 0, i === 0 ? 1 : falloff) } },
        ],
      }));
    },

    encode(enc) {
      for (let i = 0; i < levels.length; i++) fullscreenPass(enc, levels[i].view, downPipe, downBGs[i], 'clear');
      for (let i = levels.length - 1; i >= 1; i--) fullscreenPass(enc, levels[i - 1].view, upPipe, upBGs[i], 'load');
    },

    destroy: release,
  };
}
