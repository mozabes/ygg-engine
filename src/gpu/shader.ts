// Shader module creation with readable compile diagnostics.

function report(tag: string, label: string, info: GPUCompilationInfo): GPUCompilationMessage[] {
  const errors: GPUCompilationMessage[] = [];
  for (const m of info.messages) {
    if (m.type === 'error') errors.push(m);
    const log = m.type === 'error' ? console.error : console.warn;
    log(`[${tag}] ${label}:${m.lineNum}:${m.linePos} ${m.message}`);
  }
  return errors;
}

/** Create a module and log its compile messages in the background. */
export function createShader(device: GPUDevice, code: string, label: string, tag = 'ygg'): GPUShaderModule {
  const module = device.createShaderModule({ code, label });
  void module.getCompilationInfo().then((info) => report(tag, label, info));
  return module;
}

/** Create a module and throw if it fails to compile, so callers can surface the error. */
export async function compileShader(device: GPUDevice, code: string, label: string, tag = 'ygg'): Promise<GPUShaderModule> {
  const module = device.createShaderModule({ code, label });
  const errors = report(tag, label, await module.getCompilationInfo());
  if (errors.length) {
    throw new Error(`${label} failed to compile:\n` + errors.map((e) => `  ${e.lineNum}:${e.linePos} ${e.message}`).join('\n'));
  }
  return module;
}
