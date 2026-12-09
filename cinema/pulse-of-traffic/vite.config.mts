import motionCanvasPackage from '@motion-canvas/vite-plugin';
import {defineConfig} from 'vite';

const motionCanvas = (motionCanvasPackage as unknown as {default?: typeof motionCanvasPackage}).default ?? motionCanvasPackage;

export default defineConfig({
  base: './',
  plugins: [motionCanvas({project: './src/project.ts'})],
  server: {
    host: '127.0.0.1',
    port: 9300,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1800,
  },
});
