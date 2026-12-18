import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

// One version for the whole panel: package.json. The header and the footer read it
// from here, so it cannot drift the way V0.51 did on a v0.7 branch.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  define: {
    __PANEL_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [react()],
  server: { port: 5173 },
  build: { outDir: 'dist', target: 'es2020', sourcemap: true },
});
