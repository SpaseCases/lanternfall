import { defineConfig } from 'vite';
import { socketSink } from './tools/vite/socketSink.ts';

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  // 7b: the socket viewer's save address (dev server only).
  plugins: [socketSink()],
});
