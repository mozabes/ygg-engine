/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const SUBSYSTEMS = ['gpu', 'loop', 'events', 'input', 'post', 'resolution', 'settings', 'audio', 'headless'];

export default defineConfig({
  build: {
    lib: {
      entry: Object.fromEntries([
        ['index', path.resolve(root, 'src/index.ts')],
        ...SUBSYSTEMS.map((s) => [`${s}/index`, path.resolve(root, `src/${s}/index.ts`)]),
      ]),
      formats: ['es'],
    },
    // One output file per source module keeps tree-shaking exact for consumers.
    rollupOptions: { output: { preserveModules: true, preserveModulesRoot: 'src', entryFileNames: '[name].js' } },
    target: 'es2022',
    sourcemap: true,
    minify: false,
  },
  test: { environment: 'node' },
});
