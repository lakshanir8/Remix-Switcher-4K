import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { appendLineDurable, writeFileAtomic, readJson, ensureDir, nowIso } from './util.js';

export class JournalError extends Error {
  constructor(message) {
    super(message);
    this.code = 'JOURNAL_WRITE_FAILED';
  }
}

export class Journal extends EventEmitter {
  constructor({ dir }) {
    super();
    this.dir = ensureDir(dir);
    this.file = path.join(this.dir, 'journal.jsonl');
    this.seq = 0;
    this.writable = true;
    this.commandResults = new Map();
    this.maxCommandResults = 5000;
  }

  load() {
    if (!fs.existsSync(this.file)) {
      fs.writeFileSync(this.file, '');
      return { entries: 0, truncatedLines: 0 };
    }
    const raw = fs.readFileSync(this.file, 'utf8');
    const lines = raw.split('\n');
    let truncated = 0;
    const clean = [];
    for (const line of lines) {
      if (!line.trim()) continue;
      let e;
      try {
        e = JSON.parse(line);
      } catch {
        truncated += 1;
        continue;
      }
      clean.push(line);
      if (typeof e.seq === 'number' && e.seq > this.seq) this.seq = e.seq;
      if (e.type === 'result' && e.commandId) this.remember(e);
    }
    if (truncated) writeFileAtomic(this.file, clean.join('\n') + '\n');
    return { entries: clean.length, truncatedLines: truncated };
  }

  remember(entry) {
    this.commandResults.set(entry.commandId, entry);
    if (this.commandResults.size > this.maxCommandResults) {
      this.commandResults.delete(this.commandResults.keys().next().value);
    }
  }

  append(entry) {
    if (!this.writable) throw new JournalError('journal is not writable');
    const full = { seq: ++this.seq, at: nowIso(), ...entry };
    try {
      appendLineDurable(this.file, JSON.stringify(full));
    } catch (err) {
      this.writable = false;
      this.emit('unwritable', err);
      throw new JournalError('journal write failed: ' + err.message);
    }
    if (full.type === 'result' && full.commandId) this.remember(full);
    this.emit('entry', full);
    return full;
  }

  read({ since = 0, limit = 200 } = {}) {
    if (!fs.existsSync(this.file)) return [];
    const out = [];
    for (const line of fs.readFileSync(this.file, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      let e;
      try {
        e = JSON.parse(line);
      } catch {
        continue;
      }
      if (e.seq > since) out.push(e);
      if (out.length >= limit) break;
    }
    return out;
  }

  exportNdjson() {
    return fs.existsSync(this.file) ? fs.readFileSync(this.file, 'utf8') : '';
  }

  checkpoint(state) {
    const file = path.join(this.dir, 'checkpoint-' + String(this.seq).padStart(10, '0') + '.json');
    writeFileAtomic(file, JSON.stringify({ seq: this.seq, at: nowIso(), state }));
    const all = fs.readdirSync(this.dir).filter((f) => f.startsWith('checkpoint-')).sort();
    for (const old of all.slice(0, Math.max(0, all.length - 3))) {
      fs.unlinkSync(path.join(this.dir, old));
    }
    return file;
  }

  latestCheckpoint() {
    const all = fs.readdirSync(this.dir).filter((f) => f.startsWith('checkpoint-')).sort();
    if (!all.length) return null;
    return readJson(path.join(this.dir, all[all.length - 1]), null);
  }
}
