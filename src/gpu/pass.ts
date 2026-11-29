// Small render-pass helpers shared by every fullscreen pipeline.

export const LINEAR_CLAMP: GPUSamplerDescriptor = {
  magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge',
};

export const BLEND_ADDITIVE: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
  alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
};

export const BLEND_PREMULTIPLIED: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
  alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
};

/** One pass drawing the 3-vertex fullscreen triangle (see `FULLSCREEN_VS`). */
export function fullscreenPass(
  enc: GPUCommandEncoder,
  view: GPUTextureView,
  pipeline: GPURenderPipeline,
  bindGroup: GPUBindGroup,
  loadOp: GPULoadOp = 'clear',
  clearValue: GPUColor = { r: 0, g: 0, b: 0, a: 1 },
): void {
  const pass = enc.beginRenderPass({ colorAttachments: [{ view, loadOp, storeOp: 'store', clearValue }] });
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, bindGroup);
  pass.draw(3);
  pass.end();
}

/** A sampled, renderable 2D texture (also copyable, for readback). */
export function createTarget(device: GPUDevice, width: number, height: number, format: GPUTextureFormat = 'rgba16float', label?: string): GPUTexture {
  return device.createTexture({
    label,
    size: [width, height],
    format,
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
  });
}
