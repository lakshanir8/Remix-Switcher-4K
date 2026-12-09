import { describe, it, expect, beforeEach } from 'vitest';
const store: Record<string, string> = {};
(globalThis as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } };
(globalThis as any).window = globalThis; (globalThis as any).addEventListener = () => {}; (globalThis as any).dispatchEvent = () => true;
(globalThis as any).CustomEvent = class { constructor(public type: string) {} };
const R = await import('../src/renderer/shortcuts/registry');
import { readFileSync } from 'node:fs';
describe('shortcut registry', () => {
  beforeEach(() => { for (const k of Object.keys(store)) delete store[k]; });
  it('has no duplicate default keys or ids', () => {
    const keys = R.ACTIONS.map(a => a.key), ids = R.ACTIONS.map(a => a.id);
    expect(new Set(keys).size).toBe(keys.length); expect(new Set(ids).size).toBe(ids.length);
  });
  it('names key presses', () => {
    expect(R.comboOf({ code: 'KeyR', ctrlKey: true, altKey: true, metaKey: false, shiftKey: false })).toBe('Ctrl+Alt+R');
    expect(R.comboOf({ code: 'Digit3', ctrlKey: false, altKey: false, metaKey: false, shiftKey: true })).toBe('Shift+3');
    expect(R.comboOf({ code: 'ShiftLeft', ctrlKey: false, altKey: false, metaKey: false, shiftKey: true })).toBeNull();
    expect(R.comboOf({ code: 'Slash', ctrlKey: false, altKey: false, metaKey: false, shiftKey: true })).toBe('Shift+/');
  });
  it('rebinds, refuses conflicts, resets', () => {
    expect(R.bind('gfx1', 'Alt+G').ok).toBe(true);
    expect(R.keymap().get('Alt+G')?.id).toBe('gfx1'); expect(R.keymap().get('G')).toBeUndefined();
    const c = R.bind('gfx2', 'Alt+G'); expect(c.ok).toBe(false); expect(c.why).toMatch(/GFX1/);
    expect(R.bind('nope', 'X').ok).toBe(false);
    R.reset(); expect(R.keymap().get('G')?.id).toBe('gfx1');
  });
  it('stream needs a confirm and help keys stay on', () => {
    expect(R.ACTIONS.find(a => a.id === 'stream')?.confirm).toBe(true);
    for (const id of ['help', 'help2', 'toggle']) expect(R.ALWAYS_ON.has(id)).toBe(true);
  });
  it('generated docs list every action with its key', () => {
    const md = readFileSync('docs/shortcuts/SHORTCUTS.md', 'utf8'), html = readFileSync('docs-site/shortcuts.html', 'utf8');
    for (const a of R.ACTIONS) { expect(md).toContain(`| ${a.id} |`); expect(html).toContain(`<code>${a.id}</code>`); expect(md).toContain(a.label); }
  });
});
