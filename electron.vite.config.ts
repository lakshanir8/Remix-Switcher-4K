import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import pxtorem from 'postcss-pxtorem';
import tailwind from 'tailwindcss';
import autoprefixer from 'autoprefixer';
export default defineConfig({
  main: { build: { rollupOptions: { input: 'src/main/index.ts' } } },
  preload: { build: { rollupOptions: { input: 'src/main/preload.ts' } } },
  renderer: { root: 'src/renderer', plugins: [react()], css: { postcss: { plugins: [tailwind({ content: ['src/renderer/**/*.{tsx,html}'], corePlugins: {} } as any), autoprefixer(), pxtorem({ rootValue: 16, propList: ['*'], minPixelValue: 0 })] } }, build: { rollupOptions: { input: 'src/renderer/index.html' } } },
});
