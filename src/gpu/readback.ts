// Read a rendered 8-bit texture back to the CPU (headless screenshots, tests).

export interface Pixels { width: number; height: number; rgba: Uint8ClampedArray<ArrayBuffer> }

/** Copy an rgba8/bgra8 texture (needs COPY_SRC) into tightly packed RGBA. Alpha is forced to 255. */
export async function readPixels(device: GPUDevice, texture: GPUTexture): Promise<Pixels> {
  const { width, height, format } = texture;
  const bpr = Math.ceil((width * 4) / 256) * 256;
  const buf = device.createBuffer({ size: bpr * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const enc = device.createCommandEncoder();
  enc.copyTextureToBuffer({ texture }, { buffer: buf, bytesPerRow: bpr }, [width, height]);
  device.queue.submit([enc.finish()]);
  await buf.mapAsync(GPUMapMode.READ);
  const src = new Uint8Array(buf.getMappedRange());
  const rgba = new Uint8ClampedArray(width * height * 4);
  const bgra = format.startsWith('bgra');
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * bpr + x * 4, o = (y * width + x) * 4;
      rgba[o] = src[i + (bgra ? 2 : 0)];
      rgba[o + 1] = src[i + 1];
      rgba[o + 2] = src[i + (bgra ? 0 : 2)];
      rgba[o + 3] = 255;
    }
  }
  buf.unmap();
  buf.destroy();
  return { width, height, rgba };
}

/** Pixels → PNG data URL, optionally with 2D overlays (HUD canvases) drawn on top. */
export function pixelsToDataURL(p: Pixels, overlays: CanvasImageSource[] = []): string {
  const c = document.createElement('canvas');
  c.width = p.width; c.height = p.height;
  const g = c.getContext('2d')!;
  g.putImageData(new ImageData(p.rgba, p.width, p.height), 0, 0);
  for (const o of overlays) g.drawImage(o, 0, 0);
  return c.toDataURL('image/png');
}
