import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import pxtorem from 'postcss-pxtorem';
export default defineConfig({
  main: { build: { rollupOptions: { input: 'src/main/index.ts' } } },
  preload: { build: { rollupOptions: { input: 'src/main/preload.ts' } } },
  renderer: { root: 'src/renderer', plugins: [react()], css: { postcss: { plugins: [pxtorem({ rootValue: 16, propList: ['*'], minPixelValue: 0 })] } }, build: { rollupOptions: { input: 'src/renderer/index.html' } } },
});
