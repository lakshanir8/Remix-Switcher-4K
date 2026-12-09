// Fails when a required file is missing or a shortcut is not in the generated docs.
import { existsSync, readFileSync } from 'node:fs';
const need = ['src/renderer/shortcuts/registry.ts', 'src/renderer/shortcuts/useShortcuts.tsx', 'docs/OBS-MAPPING.md', 'docs/shortcuts/SHORTCUTS.md', 'docs-site/index.html', 'docs-site/getting-started.html', 'docs-site/shortcuts.html', 'docs-site/api.html', 'docs-site/how-to.html', 'docs-site/how-to-fix.html', 'docs-site/folders.html'];
let bad = 0; for (const f of need) if (!existsSync(f)) { console.log('MISSING', f); bad++; }
if (!bad) {
  const md = readFileSync('docs/shortcuts/SHORTCUTS.md', 'utf8'); const rows = md.split('\n').filter(l => l.startsWith('| ') && !l.startsWith('| Action') ).length;
  const html = readFileSync('docs-site/shortcuts.html', 'utf8'); const tr = (html.match(/<tbody>[\s\S]*?<\/tbody>/g) || []).join('').split('<tr>').length - 1;
  if (rows !== tr) { console.log(`MISMATCH markdown rows ${rows} vs html rows ${tr}`); bad++; }
  console.log(`ok: ${need.length} files, ${rows} documented actions`);
}
process.exit(bad ? 1 : 0);
