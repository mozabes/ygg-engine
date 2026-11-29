// WebGPU device + canvas context. Rust equivalent: `GpuContext` over `wgpu::Device` / `Surface`.

export interface GPU {
  device: GPUDevice;
  context: GPUCanvasContext;
  format: GPUTextureFormat;
  canvas: HTMLCanvasElement;
}

export async function initWebGPU(canvas: HTMLCanvasElement): Promise<GPU> {
  if (!navigator.gpu) {
    throw new Error('WebGPU is not supported in this browser.');
  }

  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) {
    throw new Error('Failed to obtain WebGPU adapter.');
  }

  const hasTimestamp = adapter.features.has('timestamp-query');
  const device = await adapter.requestDevice({
    requiredFeatures: hasTimestamp ? ['timestamp-query'] : [],
  });

  const context = canvas.getContext('webgpu');
  if (!context) {
    throw new Error('Failed to obtain WebGPU canvas context.');
  }

  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: 'opaque' });

  return { device, context, format, canvas };
}

/**
 * Log device loss and uncaptured validation errors under a `[tag]` prefix.
 * `onLost` runs after logging (e.g. to show an error screen).
 */
export function watchDevice(gpu: GPU, tag: string, onLost?: (info: GPUDeviceLostInfo) => void): void {
  gpu.device.lost.then((info) => {
    console.error(`[${tag}] device lost:`, info.reason, info.message);
    onLost?.(info);
  });
  gpu.device.addEventListener('uncapturederror', (e) => {
    console.error(`[${tag}] gpu error:`, (e as GPUUncapturedErrorEvent).error.message);
  });
}
