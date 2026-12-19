import { defineConfig } from 'vite';
import { assetManifest } from './build/assetManifest';

export default defineConfig({
  // Relative base so the build works from any static host or sub-path.
  base: './',
  plugins: [assetManifest()],
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules/@babylonjs')) return 'babylon';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
  },
} as any);
