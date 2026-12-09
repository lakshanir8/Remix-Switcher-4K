import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { ALL, codeFor } from '../src/renderer/errors';
describe('error codes', () => {
  it('are unique and documented', () => { const md = readFileSync('docs/ERROR-CODES.md', 'utf8'); const codes = ALL.map(e => e.code); expect(new Set(codes).size).toBe(codes.length); for (const c of codes) expect(md).toContain(c); });
  it('match labels', () => { expect(codeFor('Free disk space')?.code).toBe('RMX-DSK-001'); expect(codeFor('Starting OBS and connecting to WebSocket')?.code).toBe('RMX-WS-001'); });
});
