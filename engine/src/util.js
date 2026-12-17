import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const nowIso = () => new Date().toISOString();

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function newId(prefix = '') {
  const t = Date.now().toString(32).toUpperCase().padStart(9, '0');
  let r = '';
  for (const x of crypto.randomBytes(8)) r += ALPHABET[x % 32];
  return `${prefix}${t}${r}`;
}

export function sessionId() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
  return `sess-${stamp}-${crypto.randomBytes(3).toString('hex')}`;
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function writeFileAtomic(file, data) {
  ensureDir(path.dirname(file));
  const tmp = `${file}.tmp-${process.pid}`;
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeSync(fd, data);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
  try {
    const dfd = fs.openSync(path.dirname(file), 'r');
    fs.fsyncSync(dfd);
    fs.closeSync(dfd);
  } catch {
    /* directory fsync is best effort on some filesystems */
  }
}

export function appendLineDurable(file, line) {
  const fd = fs.openSync(file, 'a');
  try {
    fs.writeSync(fd, line.endsWith('\n') ? line : `${line}\n`);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

export function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

export function diff(prev, next, base = '') {
  const out = [];
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  if (isObj(prev) && isObj(next)) {
    const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
    for (const k of keys) {
      const p = base ? `${base}.${k}` : k;
      if (!(k in next)) out.push({ path: p, value: null, removed: true });
      else if (!(k in prev)) out.push({ path: p, value: next[k] });
      else out.push(...diff(prev[k], next[k], p));
    }
    return out;
  }
  if (JSON.stringify(prev) !== JSON.stringify(next)) out.push({ path: base, value: next });
  return out;
}

export function diskFreeBytes(dir) {
  try {
    const s = fs.statfsSync(dir);
    return Number(s.bavail) * Number(s.bsize);
  } catch {
    return null;
  }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function log(level, msg, extra) {
  process.stdout.write(`${JSON.stringify({ at: nowIso(), level, msg, ...(extra || {}) })}\n`);
}
