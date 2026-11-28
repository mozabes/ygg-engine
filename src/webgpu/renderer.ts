import type { GPU } from './device.js';
import shaderSource from './shaders/rayMarch.wgsl?raw';

export interface FrameState {
  camPosX: number;
  camPosY: number;
  camPosZ: number;
  camFwdX: number;
  camFwdY: number;
  camFwdZ: number;
  saucerX: number;
  saucerY: number;
  saucerZ: number;
  saucerYaw: number;
  saucerRoll: number;
  crosshairX: number;
  crosshairY: number;
}

export interface Renderer {
  render(elapsed: number, frame: FrameState): void;
  destroy(): void;
}

export function createRenderer(gpu: GPU): Renderer {
  const { device, context, format, canvas } = gpu;

  const shaderModule = device.createShaderModule({ code: shaderSource });

  // 80 bytes = 20 floats
  // resolution(2) + time(1) + pad(1)
  // camPos(3) + pad(1)
  // camFwd(3) + pad(1)
  // saucerPos(3) + saucerYaw(1)
  // saucerRoll(1) + pad(3)
  const uniformBuffer = device.createBuffer({
    size: 80,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  const uniformData = new Float32Array(20);

  const bindGroupLayout = device.createBindGroupLayout({
    entries: [{
      binding: 0,
      visibility: GPUShaderStage.FRAGMENT,
      buffer: { type: 'uniform' },
    }],
  });

  const bindGroup = device.createBindGroup({
    layout: bindGroupLayout,
    entries: [{
      binding: 0,
      resource: { buffer: uniformBuffer },
    }],
  });

  const pipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({
      bindGroupLayouts: [bindGroupLayout],
    }),
    vertex: {
      module: shaderModule,
      entryPoint: 'vs',
    },
    fragment: {
      module: shaderModule,
      entryPoint: 'fs',
      targets: [{ format }],
    },
    primitive: {
      topology: 'triangle-list',
    },
  });

  let querySet: GPUQuerySet | null = null;
  let queryBuffer: GPUBuffer | null = null;

  if (device.features.has('timestamp-query')) {
    querySet = device.createQuerySet({ type: 'timestamp', count: 2 });
    queryBuffer = device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
    });
  }

  const clearColor: GPUColor = { r: 0.02, g: 0.012, b: 0.059, a: 1.0 };

  return {
    render(elapsed: number, frame: FrameState) {
      uniformData[0] = canvas.width;
      uniformData[1] = canvas.height;
      uniformData[2] = elapsed;
      uniformData[3] = 0;
      uniformData[4] = frame.camPosX;
      uniformData[5] = frame.camPosY;
      uniformData[6] = frame.camPosZ;
      uniformData[7] = 0;
      uniformData[8] = frame.camFwdX;
      uniformData[9] = frame.camFwdY;
      uniformData[10] = frame.camFwdZ;
      uniformData[11] = 0;
      uniformData[12] = frame.saucerX;
      uniformData[13] = frame.saucerY;
      uniformData[14] = frame.saucerZ;
      uniformData[15] = frame.saucerYaw;
      uniformData[16] = frame.saucerRoll;
      uniformData[17] = frame.crosshairX;
      uniformData[18] = frame.crosshairY;
      uniformData[19] = 0;
      device.queue.writeBuffer(uniformBuffer, 0, uniformData);

      const encoder = device.createCommandEncoder();

      const passDescriptor: GPURenderPassDescriptor = {
        colorAttachments: [{
          view: context.getCurrentTexture().createView(),
          clearValue: clearColor,
          loadOp: 'clear',
          storeOp: 'store',
        }],
      };

      if (querySet) {
        passDescriptor.timestampWrites = {
          querySet,
          beginningOfPassWriteIndex: 0,
          endOfPassWriteIndex: 1,
        };
      }

      const pass = encoder.beginRenderPass(passDescriptor);
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindGroup);
      pass.draw(3);
      pass.end();

      if (querySet && queryBuffer) {
        encoder.resolveQuerySet(querySet, 0, 2, queryBuffer, 0);
      }

      device.queue.submit([encoder.finish()]);
    },

    destroy() {
      uniformBuffer.destroy();
      queryBuffer?.destroy();
      querySet?.destroy();
    },
  };
}
