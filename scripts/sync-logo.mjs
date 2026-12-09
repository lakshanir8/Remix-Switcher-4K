// Rebuilds window and installer icons from the one logo file. Needs ImageMagick (magick) on PATH.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const svg = 'src/renderer/brand/logo.svg';
mkdirSync('build', { recursive: true });
try {
  execFileSync('magick', ['-background', 'none', '-density', '512', svg, '-resize', '512x512', 'build/icon.png']);
  execFileSync('magick', ['-background', 'none', '-density', '512', svg, '-define', 'icon:auto-resize=256,128,64,48,32,16', 'build/icon.ico']);
  console.log('build/icon.png and build/icon.ico rebuilt from', svg);
} catch (e) { console.error('Needs ImageMagick (magick) on PATH:', e.message); process.exit(1); }
